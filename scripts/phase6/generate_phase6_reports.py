#!/usr/bin/env python3
"""Aggregate Phase 6 case-level JSON into Markdown reports and a summary table."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STD = ROOT / "Code-spark/docs/report_pack/05_STD_Testing"
E2E = ROOT / "web-frontend/playwright-phase6-e2e-cases.json"


def load(path: Path) -> list[dict]:
    return json.loads(path.read_text(encoding="utf-8"))


def write_table(out: Path, title: str, rows: list[dict]) -> None:
    lines = [f"# {title}", "",
             f"Tạo lúc: {datetime.now(timezone.utc).isoformat()}",
             f"Tổng: {len(rows)} case — PASS {sum(r['status'] == 'PASS' for r in rows)}, "
             f"FAIL {sum(r['status'] == 'FAIL' for r in rows)}, "
             f"SKIP {sum(r['status'] == 'SKIP' for r in rows)}", "",
             "| ID | Actor | Input | Expected | Actual | Status | Evidence |",
             "|---|---|---|---|---|---|---|"]
    for r in rows:
        def cell(k):
            return str(r.get(k, "")).replace("|", "\\|").replace("\n", " ")[:140]
        lines.append("| " + " | ".join(cell(k) for k in
                       ("id", "actor", "input", "expected", "actual", "status", "evidence")) + " |")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main():
    sources = {
        "white_box/WHITE_BOX_EXTENDED_RESULTS.md": [
            STD / "white_box/phase6_pytest_cases.json",
            STD / "white_box/phase6_vitest_cases.json",
            STD / "white_box/phase6_backend_cases.json",
        ],
        "black_box/E2E_EXPERIENCE_REPORT.md": [E2E],
        "black_box/API_MATRIX_RESULTS.md": [STD / "black_box/API_MATRIX_RESULTS.json"],
        "security_jwt_devsecops/SECURITY_EXTENDED_REPORT.md": [
            STD / "security_jwt_devsecops/SECURITY_EXTENDED_REPORT.json"],
    }
    all_rows = {}
    for name, paths in sources.items():
        rows = [row for p in paths for row in load(p)]
        all_rows[name] = rows
        write_table(STD / name, f"Phase 6 — {Path(name).stem.replace('_', ' ')}", rows)

    ids = [r["id"] for rows in all_rows.values() for r in rows]
    assert len(ids) == len(set(ids)), "Phase 6 case IDs phải là duy nhất"
    summary = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "baseline": "68759a3",
        "unique_case_ids": len(ids),
        "layers": {
            name: {
                "cases": len(rows),
                "pass": sum(r["status"] == "PASS" for r in rows),
                "fail": sum(r["status"] == "FAIL" for r in rows),
                "skip": sum(r["status"] == "SKIP" for r in rows),
            }
            for name, rows in all_rows.items()
        },
        "screenshots_phase6": sum(1 for _ in (ROOT / "Code-spark/docs/report_pack/07_Screenshots").glob("06_phase6_*/*.png")),
    }
    (STD / "PHASE6_SUMMARY.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
