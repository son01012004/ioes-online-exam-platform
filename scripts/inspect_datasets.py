#!/usr/bin/env python3
"""Streaming inventory for data/raw datasets.

Never loads a dataset into memory: walks with os.scandir, reads only CSV
headers and streams line counts. Writes data/raw/dataset_inventory.json.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

RAW_DIR = Path(__file__).resolve().parents[1] / "data" / "raw"
OUTPUT = RAW_DIR / "dataset_inventory.json"

DATASETS = {
    "cheating_networks": "Mạng gian lận học thuật / AI detection (CSV)",
    "yolo_exam_cheating": "Phát hiện gian lận thi bằng YOLO (ảnh + nhãn class)",
    "exam_cheating_dataset": "Phát hiện hành vi gian lận thi (ảnh phân lớp)",
    "hpe_360": "Head Pose Estimation fisheye 360 (ảnh + nhãn yaw/roll/pitch/rho/theta)",
    "eye_tracking_exam": "Eye tracking theo tình trạng gian lận (CSV)",
    "mcq_collusion": "MCQ collusion: responses / answer key / cheat pairs (CSV)",
}


def count_lines(path: Path) -> int:
    with path.open("rb") as handle:
        return sum(1 for _ in handle)


def csv_header(path: Path) -> tuple[list[str], int]:
    with path.open("r", encoding="utf-8", errors="replace", newline="") as handle:
        row = next(csv.reader(handle), [])
    return row, count_lines(path) - 1


def label_sample(path: Path) -> list[str]:
    sample: list[str] = []
    with path.open("r", encoding="utf-8", errors="replace") as handle:
        for line in handle:
            line = line.strip()
            if line:
                sample.append(line)
            if len(sample) >= 2:
                break
    return sample


def scan_dataset(root: Path) -> dict:
    formats: Counter[str] = Counter()
    columns: dict[str, list[str]] = {}
    row_counts: dict[str, int] = {}
    label_files: dict[str, list[str]] = {}
    class_dirs: list[str] = []
    file_count = 0
    total_bytes = 0

    for dirpath, dirnames, filenames in os.walk(root, topdown=True):
        dirnames.sort()
        current = Path(dirpath)
        for name in filenames:
            path = current / name
            try:
                stat = path.stat()
            except OSError:
                continue
            file_count += 1
            total_bytes += stat.st_size
            ext = path.suffix.lower() or "(no extension)"
            formats[ext] += 1

            if ext == ".csv":
                header, rows = csv_header(path)
                columns[path.name] = header
                row_counts[path.name] = rows
            elif ext == ".txt" and path.name.startswith("label_"):
                label_files[path.name] = label_sample(path)

        rel = current.relative_to(root)
        if rel != Path(".") and len(rel.parts) == 1:
            class_dirs.append(rel.parts[0])
        elif len(rel.parts) == 3 and rel.parts[1] == "images":
            class_dirs.append(rel.parts[0])

    return {
        "description": DATASETS.get(root.name, ""),
        "file_count": file_count,
        "size_mb": round(total_bytes / (1024 * 1024), 2),
        "formats": dict(sorted(formats.items())),
        "classes_or_groups": sorted(set(class_dirs)),
        "csv_columns": columns,
        "csv_row_counts": row_counts,
        "label_samples": label_files,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--datasets",
        nargs="*",
        help="Only inspect these dataset folder names (default: all)",
    )
    args = parser.parse_args()

    names = args.datasets or sorted(DATASETS)
    datasets: dict[str, dict] = {}
    for name in names:
        root = RAW_DIR / name
        if not root.is_dir():
            raise SystemExit(f"Missing dataset directory: {root}")
        print(f"Scanning {name} ...", flush=True)
        datasets[name] = scan_dataset(root)

    inventory = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source": str(RAW_DIR),
        "method": "os.scandir/os.walk + CSV header only + streaming line count (O(1) memory)",
        "datasets": datasets,
        "totals": {
            "file_count": sum(d["file_count"] for d in datasets.values()),
            "size_mb": round(sum(d["size_mb"] for d in datasets.values()), 2),
        },
    }
    OUTPUT.write_text(json.dumps(inventory, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT}")


if __name__ == "__main__":
    main()
