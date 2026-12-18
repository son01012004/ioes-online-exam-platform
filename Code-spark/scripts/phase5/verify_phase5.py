#!/usr/bin/env python3
"""Verify Phase 5 artifacts: JSON validity, chart DPI, links, zero-byte files."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / "docs/report_pack"
SUMMARY = PACK / "06_Datasets_and_Benchmarks/PHASE5_TRAINING_SUMMARY.md"
REQUIRED_JSON = [
    "environment_info.json", "yolo_dataset_stats.json", "yolo_training_eval.json",
    "classifier_dataset_stats.json", "classifier_training_eval.json",
    "hpe360_real_mediapipe_eval.json", "eye_tracking_ml_eval.json",
    "collusion_extended_eval.json", "cheating_network_extended.json",
]
REQUIRED_CHARTS = [f"{i:02d}_" for i in range(7, 13)]
LINK = re.compile(r"!?\[[^\]]*\]\(([^)]+)\)")


def main() -> int:
    errors = []
    base = PACK / "06_Datasets_and_Benchmarks"
    for name in REQUIRED_JSON:
        path = base / name
        if not path.is_file() or path.stat().st_size == 0:
            errors.append(f"missing/empty JSON: {name}")
            continue
        try:
            json.loads(path.read_text(encoding="utf-8"))
        except Exception as exc:
            errors.append(f"invalid JSON {name}: {exc}")
    for prefix in REQUIRED_CHARTS:
        matches = list((base / "charts").glob(f"{prefix}*.png"))
        if not matches:
            errors.append(f"missing chart: {prefix}*.png")
            continue
        with Image.open(matches[0]) as im:
            dpi = im.info.get("dpi", (0, 0))
            if not (290 <= dpi[0] <= 310 and 290 <= dpi[1] <= 310):
                errors.append(f"chart DPI: {matches[0].name} {dpi}")
    for target in LINK.findall(SUMMARY.read_text(encoding="utf-8")):
        if target.startswith(("http://", "https://", "#")):
            continue
        resolved = (SUMMARY.parent / target.split(" ", 1)[0]).resolve()
        if not resolved.exists():
            errors.append(f"broken link: {target}")
    zero = [str(p.relative_to(ROOT)) for p in PACK.rglob("*")
            if p.is_file() and p.stat().st_size == 0]
    print(f"Phase 5 errors: {len(errors)}; zero-byte files: {len(zero)}")
    for err in errors:
        print("  ERROR", err)
    for path in zero:
        print("  ZERO", path)
    return 1 if errors or zero else 0


if __name__ == "__main__":
    sys.exit(main())
