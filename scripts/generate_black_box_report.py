#!/usr/bin/env python3
"""Build BLACK_BOX_RESULTS.md from Playwright E2E case results and JWT checks."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List

ROOT = Path(__file__).resolve().parents[1]
E2E_CASES = ROOT / "web-frontend/playwright-black-box-cases.json"
JWT_RESULTS = ROOT / "Code-spark/docs/report_pack/05_STD_Testing/security_jwt_devsecops/jwt_security_results.json"
OUT = ROOT / "Code-spark/docs/report_pack/05_STD_Testing/black_box/BLACK_BOX_RESULTS.md"


def main() -> None:
    cases: List[Dict] = json.loads(E2E_CASES.read_text(encoding="utf-8")) if E2E_CASES.exists() else []
    jwt = json.loads(JWT_RESULTS.read_text(encoding="utf-8")) if JWT_RESULTS.exists() else {"results": []}
    for item in jwt["results"]:
        cases.append({
            "id": item["id"],
            "actor": "Hệ thống/API",
            "input": item["name"],
            "expected": str(item["expected"]),
            "actual": str(item["actual"]),
            "status": item["status"],
            "screenshot": "",
        })

    lines = [
        "# Kết quả Kiểm thử Black-box (E2E + API)",
        "",
        f"- Thời gian: `{datetime.now(timezone.utc).isoformat()}`",
        "- Trình duyệt: Chromium headless, viewport **1440×900**, chạy tuần tự `workers: 1`.",
        f"- Tổng test case: **{len(cases)}** — PASS: **{sum(1 for c in cases if c['status'] == 'PASS')}**, "
        f"FAIL: **{sum(1 for c in cases if c['status'] == 'FAIL')}**",
        "",
        "| ID | Actor | Input | Expected | Actual | Status | Screenshot |",
        "|---|---|---|---|---|---|---|",
    ]
    for case in cases:
        shot = case.get("screenshot", "")
        if shot:
            name = Path(shot).name
            category = Path(shot).parent.name
            link = f"[📷 {name}](../../07_Screenshots/{category}/{name})"
        else:
            link = "[Báo cáo JWT](../../05_STD_Testing/security_jwt_devsecops/JWT_SECURITY_REPORT.md)"
        def cell(value):
            return str(value).replace("|", "\\|").replace("\n", " ")[:180]
        lines.append(
            f"| {case['id']} | {cell(case['actor'])} | {cell(case['input'])} | {cell(case['expected'])} | "
            f"{cell(case['actual'])} | {case['status']} | {link} |"
        )
    lines += ["", "## Ghi chú", "",
              "- Các case `BB-*` là luồng E2E thật trên UI; case `J*` là kiểm tra bảo mật API trực tiếp.",
              "- Ảnh gốc nằm tại `Code-spark/docs/report_pack/07_Screenshots/` (PNG, 1440×900).",
              "- Kết quả Playwright raw: `web-frontend/playwright-black-box-cases.json` (20 case E2E).", ""]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote {OUT}: {len(cases)} cases")


if __name__ == "__main__":
    main()
