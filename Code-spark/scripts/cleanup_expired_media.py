#!/usr/bin/env python3
"""Dọn bản ghi và tệp ảnh giám sát cũ trong media_captures.

Mặc định chỉ chạy ở chế độ --dry-run. Dùng --apply để thực sự xoá.
Biến môi trường DB_* / PG_* và RETENTION_DAYS được đọc từ Code-spark/.env khi có.
"""

import argparse
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

try:
    import psycopg2
except ImportError as exc:  # pragma: no cover - chỉ xảy ra khi thiếu dependency
    raise SystemExit("Cần cài psycopg2-binary: pip install psycopg2-binary") from exc

try:
    from dotenv import load_dotenv
except ImportError:  # chạy được ngay cả khi không cài python-dotenv
    def load_dotenv(*_args, **_kwargs):
        return False


ROOT = Path(__file__).resolve().parents[1]
MEDIA_ROOT = ROOT / "services" / "proctoring-service" / "uploads" / "screenshots"
ENV_PATH = ROOT / ".env"


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="Chỉ liệt kê, không xoá (mặc định)")
    parser.add_argument("--apply", action="store_true", help="Thực sự xoá bản ghi và tệp")
    parser.add_argument("--retention-days", type=int, default=None,
                        help="Ghi đè RETENTION_DAYS (mặc định 30)")
    parser.add_argument("--limit", type=int, default=0,
                        help="Giới hạn số bản ghi xử lý; 0 = không giới hạn")
    args = parser.parse_args()
    if args.apply and args.dry_run:
        parser.error("Chọn một trong hai: --dry-run hoặc --apply")
    return args


def connect():
    load_dotenv(ENV_PATH)
    params = {
        "host": os.getenv("DB_HOST") or os.getenv("PG_HOST") or "localhost",
        "port": int(os.getenv("DB_PORT") or os.getenv("PG_PORT") or "5433"),
        "user": os.getenv("DB_USER") or os.getenv("PG_USER") or "postgres",
        "password": os.getenv("DB_PASSWORD") or os.getenv("PG_PASSWORD") or "",
        "dbname": os.getenv("DB_NAME") or os.getenv("PG_DATABASE") or "exam_db",
    }
    return psycopg2.connect(**params)


def safe_media_path(url):
    """Chỉ trả về tệp nằm trong uploads/screenshots để tránh xoá ngoài thư mục cho phép."""
    if not url:
        return None
    candidate = Path(url)
    if not candidate.is_absolute():
        candidate = ROOT / candidate.removeprefix("/api/proctoring").lstrip("/")
    candidate = candidate.resolve()
    try:
        candidate.relative_to(MEDIA_ROOT.resolve())
    except ValueError:
        return None
    return candidate


def remove_media_files(row):
    removed = 0
    for url in (row["capture_url"], row["thumbnail_url"]):
        path = safe_media_path(url)
        if path and path.is_file():
            path.unlink()
            removed += 1
    return removed


def main():
    args = parse_args()
    dry_run = not args.apply
    retention_days = args.retention_days if args.retention_days is not None else int(os.getenv("RETENTION_DAYS", "30"))
    if retention_days < 0:
        raise SystemExit("RETENTION_DAYS phải không âm")
    cutoff = datetime.now(timezone.utc) - timedelta(days=retention_days)

    sql = """
        SELECT id, capture_url, thumbnail_url, created_at, "timestamp"
        FROM media_captures
        WHERE COALESCE(created_at, "timestamp") < %s
        ORDER BY COALESCE(created_at, "timestamp")
    """
    params = [cutoff]
    if args.limit > 0:
        sql += " LIMIT %s"
        params.append(args.limit)

    with connect() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params)
            rows = cur.fetchall()
            columns = [desc[0] for desc in cur.description]
            records = [dict(zip(columns, row)) for row in rows]
            mode = "DRY-RUN" if dry_run else "APPLY"
            print(f"{mode}:RETENTION_DAYS={retention_days}:CUTOFF={cutoff.isoformat()}:ROWS={len(records)}")
            for row in records:
                print(f"  {row['id']}  {row['capture_url']}")

            if dry_run:
                print("Không xoá gì. Chạy lại với --apply để thực hiện dọn dẹp.")
                return 0

            files_removed = sum(remove_media_files(row) for row in records)
            cur.executemany("DELETE FROM media_captures WHERE id = %s", [(row["id"],) for row in records])
            print(f"Đã xoá {len(records)} bản ghi và {files_removed} tệp.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
