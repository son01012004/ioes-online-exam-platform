#!/usr/bin/env python3
"""Prepare leakage-free stratified classifier split from labeled train folder.

The raw `test/` folder has no class labels, so supervised evaluation uses the
5 labeled train classes only; raw test count is recorded for transparency.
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
RAW = ROOT.parent / "data/raw/exam_cheating_dataset"
OUT = ROOT / "data/processed/phase5/classifier"
REPORT = ROOT / "docs/report_pack/06_Datasets_and_Benchmarks/classifier_dataset_stats.json"
CLASSES = ["cheating", "giving code", "giving object", "looking friend", "normal act"]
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
        "seed": SEED,
        "raw_labeled_images": 0,
        "raw_unlabeled_test_images": 0,
        "classes": CLASSES,
        "before_split_counts": {},
        "duplicate_md5_removed": 0,
        "corrupt_images": [],
        "after_split_counts": {},
        "notes": "test/ has no class labels; supervised split uses labeled train/ only",
    }
    seen: set[str] = set()
    by_class: dict[str, list[Path]] = {name: [] for name in CLASSES}
    for name in CLASSES:
        images = [p for p in (RAW / "train" / name).iterdir()
                  if p.suffix.lower() in {".jpg", ".jpeg", ".png"}]
        stats["before_split_counts"][name] = len(images)
        stats["raw_labeled_images"] += len(images)
        for p in images:
            digest = md5(p)
            if digest in seen:
                stats["duplicate_md5_removed"] += 1
                continue
            seen.add(digest)
            try:
                with Image.open(p) as im:
                    im.verify()
            except Exception as exc:
                stats["corrupt_images"].append(f"{p.name}: {exc}")
                continue
            by_class[name].append(p)
    stats["raw_unlabeled_test_images"] = len(
        [p for p in (RAW / "test/images").iterdir() if p.is_file()])

    if OUT.exists():
        shutil.rmtree(OUT)
    split = {"train": [], "val": [], "test": []}
    for name, images in by_class.items():
        images = sorted(images, key=lambda p: p.name)
        random.shuffle(images)
        n = len(images)
        n_test = max(1, round(n * 0.15))
        n_val = max(1, round(n * 0.15))
        split["test"].extend((name, p) for p in images[:n_test])
        split["val"].extend((name, p) for p in images[n_test:n_test + n_val])
        split["train"].extend((name, p) for p in images[n_test + n_val:])
    for part, pairs in split.items():
        for name, source in pairs:
            dest_dir = OUT / part / name
            dest_dir.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, dest_dir / source.name)
        stats["after_split_counts"][part] = dict(Counter(name for name, _ in pairs))
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(stats, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(stats, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
