#!/usr/bin/env python3
"""Prepare a leakage-free YOLOv8 dataset from the raw exam-cheating folders.

Raw layout has class folders with images/{train,val} and label/{train,val}.
Labels mostly contain a single class id but folder names are authoritative.
We deduplicate by image MD5, rewrite class ids from the folder, and re-split
stratified 80/20 with seed=42.
"""

from __future__ import annotations

import hashlib
import json
import random
import shutil
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT.parent / "data/raw/yolo_exam_cheating"
OUT = ROOT / "data/processed/phase5/yolo"
REPORT = ROOT / "docs/report_pack/06_Datasets_and_Benchmarks/yolo_dataset_stats.json"
CLASSES = ["leaning to copy", "looking around", "sharing answers", "using mobile"]
SEED = 42


def md5(path: Path) -> str:
    h = hashlib.md5()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    random.seed(SEED)
    stats = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "raw_dir": str(RAW.relative_to(ROOT.parent)),
        "seed": SEED,
        "classes": CLASSES,
        "raw_images": 0,
        "raw_labels": 0,
        "raw_box_class_counts": {},
        "missing_labels": [],
        "orphan_labels": [],
        "corrupt_images": [],
        "duplicate_images_removed": 0,
        "clean_images": 0,
        "split_counts": {},
        "label_class_counts": {},
    }

    # Scan raw images + labels, regroup by class folder (ignore raw split).
    by_class: dict[int, list[tuple[Path, Path]]] = {i: [] for i in range(len(CLASSES))}
    seen_md5: set[str] = set()
    raw_box_counts: Counter[int] = Counter()
    for class_id, class_name in enumerate(CLASSES):
        image_dirs = sorted((RAW / class_name / "images").glob("*"))
        label_dirs = sorted((RAW / class_name / "label").glob("*"))
        all_images = [p for d in image_dirs if d.is_dir() for p in d.iterdir()
                      if p.suffix.lower() in {".jpg", ".jpeg", ".png"}]
        all_labels = [p for d in label_dirs if d.is_dir() for p in d.iterdir()
                      if p.suffix.lower() == ".txt"]
        stats["raw_images"] += len(all_images)
        stats["raw_labels"] += len(all_labels)
        labels_by_stem = {p.stem: p for p in all_labels}
        for p in all_labels:
            for line in p.read_text(encoding="utf-8", errors="replace").splitlines():
                parts = line.split()
                if parts and parts[0].isdigit():
                    raw_box_counts[int(parts[0])] += 1
        for image in all_images:
            label = labels_by_stem.get(image.stem)
            if label is None:
                stats["missing_labels"].append(str(image.relative_to(ROOT.parent)))
                continue
            digest = md5(image)
            if digest in seen_md5:
                stats["duplicate_images_removed"] += 1
                continue
            seen_md5.add(digest)
            try:
                with Image.open(image) as im:
                    im.verify()
            except Exception as exc:
                stats["corrupt_images"].append(f"{image.relative_to(ROOT.parent)}: {exc}")
                continue
            by_class[class_id].append((image, label))
        label_stems = {p.stem for p in all_images}
        for p in all_labels:
            if p.stem not in label_stems:
                stats["orphan_labels"].append(str(p.relative_to(ROOT.parent)))
    stats["raw_box_class_counts"] = {str(k): v for k, v in sorted(raw_box_counts.items())}

    # Stratified split after dedup.
    split: dict[str, list[tuple[int, Path, Path]]] = {"train": [], "val": []}
    for class_id, pairs in by_class.items():
        pairs = sorted(pairs, key=lambda pair: pair[0].name)
        random.shuffle(pairs)
        n_val = max(1, round(len(pairs) * 0.2)) if len(pairs) >= 5 else 0
        for pair in pairs[:n_val]:
            split["val"].append((class_id, *pair))
        for pair in pairs[n_val:]:
            split["train"].append((class_id, *pair))

    if OUT.exists():
        shutil.rmtree(OUT)
    for part in ("train", "val"):
        (OUT / "images" / part).mkdir(parents=True, exist_ok=True)
        (OUT / "labels" / part).mkdir(parents=True, exist_ok=True)
        class_counter: Counter[str] = Counter()
        for class_id, image, label in split[part]:
            name = f"{class_id}_{image.stem.replace(' ', '_').replace('(', '').replace(')', '')}.jpg"
            shutil.copy2(image, OUT / "images" / part / name)
            lines = []
            for line in label.read_text(encoding="utf-8", errors="replace").splitlines():
                parts = line.split()
                if len(parts) >= 5:
                    lines.append(" ".join([str(class_id), *parts[1:5]]))
            (OUT / "labels" / part / name.replace(".jpg", ".txt")).write_text(
                "\n".join(lines) + "\n", encoding="utf-8")
            class_counter[CLASSES[class_id]] += 1
        stats["split_counts"][part] = dict(class_counter)
        stats["label_class_counts"][part] = {
            str(i): sum(1 for c, _, _ in split[part] if c == i) for i in range(4)}
        stats["clean_images"] += len(split[part])

    (OUT / "data.yaml").write_text(
        f"path: {OUT}\ntrain: images/train\nval: images/val\nnc: 4\nnames:\n"
        + "\n".join(f"  {i}: {name}" for i, name in enumerate(CLASSES)) + "\n",
        encoding="utf-8")
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(stats, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(stats, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
