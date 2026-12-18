#!/usr/bin/env python3
"""Extract the live exam_db schema into a reproducible JSON artifact."""

from __future__ import annotations

import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/exam_db_schema.json"
CORE_TABLES = {
    "exams", "questions", "question_options", "exam_questions", "exam_blueprints",
    "exam_blueprint_items", "quiz_submissions", "answers", "exam_sessions",
    "exam_session_shuffles", "proctoring_events", "media_captures",
    "exam_blockchain_records", "exam_results", "exam_tags", "question_tags",
}


def psql(sql: str) -> List[str]:
    result = subprocess.run(
        ["docker", "exec", "postgres-db", "psql", "-U", "postgres", "-d", "exam_db", "-tAc", sql],
        capture_output=True, text=True, check=True, timeout=30,
    )
    return [line for line in result.stdout.splitlines() if line.strip()]


def extract() -> Dict:
    columns: Dict[str, List[Dict]] = {}
    for line in psql(
        "select c.relname, a.attname, format_type(a.atttypid,a.atttypmod), "
        "case when a.attnum = any(p.conkey) then true else false end "
        "from pg_class c join pg_namespace n on n.oid=c.relnamespace "
        "join pg_attribute a on a.attrelid=c.oid "
        "left join pg_constraint p on p.conrelid=c.oid and p.contype='p' "
        "where n.nspname='public' and c.relkind='r' and a.attnum>0 and not a.attisdropped "
        "order by c.relname,a.attnum"
    ):
        table, name, dtype, is_pk = line.split("|", 3)
        columns.setdefault(table, []).append({
            "name": name, "type": dtype, "pk": is_pk == "t",
        })

    fks: Dict[str, List[Dict]] = {}
    for line in psql(
        "select conrelid::regclass::text, conname, pg_get_constraintdef(oid) "
        "from pg_constraint where contype='f' order by 1"
    ):
        table, name, definition = line.split("|", 2)
        table = table.strip('"')
        fks.setdefault(table, []).append({"name": name, "definition": definition})

    tables = []
    for name, cols in columns.items():
        tables.append({
            "name": name,
            "columns": cols,
            "primary_key": [c["name"] for c in cols if c["pk"]],
            "foreign_keys": fks.get(name, []),
            "core": name in CORE_TABLES,
        })
    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "database": "exam_db",
        "table_count": len(tables),
        "tables": sorted(tables, key=lambda t: t["name"]),
    }


def main() -> None:
    data = extract()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {OUT}: {data['table_count']} tables")


if __name__ == "__main__":
    main()
