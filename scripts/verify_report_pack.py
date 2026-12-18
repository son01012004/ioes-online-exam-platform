#!/usr/bin/env python3
"""Verify report_pack relative links, image DPI, and zero-byte files."""

from __future__ import annotations

import re
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PACK = ROOT / "Code-spark/docs/report_pack"
LINK = re.compile(r"!?\[[^\]]*\]\(([^)]+)\)")


def main() -> int:
    broken: list[str] = []
    zero: list[str] = []
    bad_dpi: list[str] = []
    checked = 0
    for md in PACK.rglob("*.md"):
        for target in LINK.findall(md.read_text(encoding="utf-8")):
            target = target.split(" ", 1)[0].strip("<>")
            if not target or target.startswith(("http://", "https://", "#", "mailto:")):
                continue
            checked += 1
            resolved = (md.parent / target).resolve()
            if not resolved.exists():
                broken.append(f"{md.relative_to(ROOT)} -> {target}")
    for path in PACK.rglob("*"):
        if path.is_file() and path.stat().st_size == 0:
            zero.append(str(path.relative_to(ROOT)))
    charts = sorted((PACK / "06_Datasets_and_Benchmarks/charts").glob("*.png"))
    diagrams = sorted((PACK / "03_SDD_Design/diagrams").glob("*.png"))
    images = charts + diagrams
    for image in images:
        with Image.open(image) as im:
            dpi = im.info.get("dpi", (0, 0))
            if not (290 <= dpi[0] <= 310 and 290 <= dpi[1] <= 310):
                bad_dpi.append(f"{image.relative_to(ROOT)} dpi={dpi}")
    print(f"Markdown links checked: {checked}")
    print(f"Charts checked: {len(charts)}/15")
    print(f"Diagrams checked: {len(diagrams)}/7")
    print(f"PNG files checked: {len(images)}")
    print(f"Broken links: {len(broken)}")
    for line in broken:
        print("  BROKEN", line)
    print(f"Zero-byte files: {len(zero)}")
    for line in zero:
        print("  ZERO", line)
    print(f"Wrong-DPI PNG: {len(bad_dpi)}")
    for line in bad_dpi:
        print("  DPI", line)
    count_errors = []
    if len(charts) != 15:
        count_errors.append(f"charts={len(charts)} expected 15")
    if len(diagrams) != 7:
        count_errors.append(f"diagrams={len(diagrams)} expected 7")
    for line in count_errors:
        print("  COUNT", line)
    return 1 if broken or zero or bad_dpi or count_errors else 0


if __name__ == "__main__":
    sys.exit(main())
