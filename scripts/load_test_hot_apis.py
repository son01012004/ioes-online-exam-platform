#!/usr/bin/env python3
"""Lightweight sequential load test for four hot APIs (10/30/50 VUs).

Uses threads + requests (no k6 dependency). Each VU owns a requests.Session.
Writes raw samples (CSV), aggregated JSON and a Vietnamese Markdown report.
"""

from __future__ import annotations

import argparse
import csv
import json
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List

import requests

ROOT = Path(__file__).resolve().parents[1]
GATEWAY = "http://localhost:8080"
OUT_DIR = ROOT / "Code-spark/docs/report_pack/05_STD_Testing/performance_load"
EXAMPLE_EXAM_ID = "59c3703a-abe2-46f2-8725-c7f5622da783"
EXAMPLE_PROCTORING_SESSION = "f9f3b9c4-da3b-4254-966f-916f0286e5bc"
TINY_SCREENSHOT = (
    "data:image/jpeg;base64,"
    "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0a"
    "HBwcJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPDIzNP/AABEIAAEAAQMBIgACEQEDEQH/xAAfAAAB"
    "BQEBAQEBAQEBAQEBAQEBAP/EABQRAQAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJmAAAAAAA"
    "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/Z"
)


def percentile(values: List[float], q: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    pos = (len(ordered) - 1) * q
    lo, hi = int(pos), min(int(pos) + 1, len(ordered) - 1)
    return ordered[lo] + (ordered[hi] - ordered[lo]) * (pos - lo)


def summarize(samples: List[Dict], duration_sec: float) -> Dict:
    latencies = [s["latency_ms"] for s in samples]
    statuses: Dict[str, int] = {}
    for s in samples:
        key = str(s["status"])
        statuses[key] = statuses.get(key, 0) + 1
    errors = sum(1 for s in samples if s["status"] >= 400 or s.get("error"))
    return {
        "requests": len(samples),
        "rps": round(len(samples) / duration_sec, 2) if duration_sec else 0.0,
        "avg_ms": round(sum(latencies) / len(latencies), 2) if latencies else 0.0,
        "p50_ms": round(percentile(latencies, 0.50), 2),
        "p95_ms": round(percentile(latencies, 0.95), 2),
        "p99_ms": round(percentile(latencies, 0.99), 2),
        "error_rate_pct": round(errors / len(samples) * 100, 2) if samples else 0.0,
        "status_distribution": dict(sorted(statuses.items())),
    }


def login_token(email: str, password: str) -> str:
    r = requests.post(
        f"{GATEWAY}/identity/api/v1/auth/login",
        json={"usernameOrEmail": email, "password": password}, timeout=15,
    )
    r.raise_for_status()
    return r.json()["data"]["accessToken"]


def build_endpoints(admin_token: str) -> List[Dict]:
    return [
        {
            "key": "login",
            "name": "POST /identity/api/v1/auth/login",
            "method": "POST",
            "url": f"{GATEWAY}/identity/api/v1/auth/login",
            "json": {"usernameOrEmail": "user@codespark.com", "password": "User123!"},
        },
        {
            "key": "exams",
            "name": "GET /api/exam/quizzes",
            "method": "GET",
            "url": f"{GATEWAY}/api/exam/quizzes",
            "headers": {"Authorization": f"Bearer {admin_token}"},
        },
        {
            "key": "answer_overlap",
            "name": "GET /analytics/answer-overlap?examId=...",
            "method": "GET",
            "url": f"{GATEWAY}/analytics/answer-overlap?examId={EXAMPLE_EXAM_ID}",
            "headers": {"Authorization": f"Bearer {admin_token}"},
        },
        {
            "key": "screenshot",
            "name": "POST /api/proctoring/sessions/:id/screenshots",
            "method": "POST",
            "url": f"{GATEWAY}/api/proctoring/sessions/{EXAMPLE_PROCTORING_SESSION}/screenshots",
            "json": {"imageData": TINY_SCREENSHOT, "label": "load-test"},
            "headers": {"Authorization": f"Bearer {admin_token}"},
        },
    ]


def drive(endpoint: Dict, vus: int, duration: float, row_lock, rows: List[Dict]) -> None:
    deadline = time.monotonic() + duration

    def worker(vu: int) -> None:
        session = requests.Session()
        while time.monotonic() < deadline:
            started = time.perf_counter()
            status, error = 0, ""
            try:
                kwargs = {
                    "timeout": 15,
                    "json": endpoint.get("json"),
                    "headers": endpoint.get("headers", {}),
                }
                response = session.request(endpoint["method"], endpoint["url"], **kwargs)
                status = response.status_code
                if status >= 400:
                    error = response.text[:120]
            except Exception as exc:  # boundary: capture network errors as failed samples
                error = f"{type(exc).__name__}: {exc}"[:120]
            latency = (time.perf_counter() - started) * 1000
            with row_lock:
                rows.append({
                    "ts": datetime.now(timezone.utc).isoformat(),
                    "vus": vus,
                    "endpoint": endpoint["key"],
                    "vu": vu,
                    "latency_ms": round(latency, 2),
                    "status": status,
                    "error": error,
                })

    with ThreadPoolExecutor(max_workers=vus) as pool:
        list(pool.map(worker, range(vus)))


def write_report(all_metrics: Dict, sample_count: int) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    lines = [
        "# Báo cáo Load Test các API nóng",
        "",
        f"- Thời gian chạy: `{datetime.now(timezone.utc).isoformat()}`",
        f"- Công cụ: Python `requests` + `ThreadPoolExecutor` (k6 không cài đặt; nhẹ, không overload RAM).",
        f"- Mức tải: 10 / 30 / 50 VUs, mỗi mức **30 giây/API**, chạy **tuần tự** (không song song với Playwright).",
        f"- Tổng mẫu: {sample_count}",
        "",
        "| VUs | API | RPS | Avg (ms) | P50 | P95 | P99 | Error % | Status |",
        "|---:|---|---:|---:|---:|---:|---:|---:|---|",
    ]
    for level, eps in all_metrics.items():
        for key, m in eps.items():
            dist = ", ".join(f"{k}:{v}" for k, v in m["status_distribution"].items())
            lines.append(
                f"| {level} | {key} | {m['rps']} | {m['avg_ms']} | {m['p50_ms']} | "
                f"{m['p95_ms']} | {m['p99_ms']} | {m['error_rate_pct']} | {dist} |"
            )
    lines += [
        "",
        "## Ghi chú",
        "",
        "- `login` gọi đăng nhập thật; `exams`, `answer-overlap`, `screenshot` dùng token ADMIN hợp lệ.",
        "- Ảnh screenshot gửi lên là JPEG 1×1 để đo đúng luồng lưu ảnh mà không làm đầy đĩa.",
        "- Dữ liệu gốc: `load_test_samples.csv`, `load_test_results.json`.",
        "",
    ]
    (OUT_DIR / "LOAD_TEST_REPORT.md").write_text("\n".join(lines), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--levels", default="10,30,50")
    parser.add_argument("--duration", type=float, default=30.0)
    args = parser.parse_args()
    levels = [int(x) for x in args.levels.split(",")]
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    admin = login_token("admin@codespark.com", "Admin123!")
    endpoints = build_endpoints(admin)
    all_rows: List[Dict] = []
    metrics: Dict[str, Dict] = {}

    for level in levels:
        metrics[str(level)] = {}
        for endpoint in endpoints:
            rows: List[Dict] = []
            lock = threading.Lock()
            started = time.monotonic()
            drive(endpoint, level, args.duration, lock, rows)
            elapsed = time.monotonic() - started
            metrics[str(level)][endpoint["key"]] = summarize(rows, elapsed)
            all_rows.extend(rows)
            m = metrics[str(level)][endpoint["key"]]
            print(f"VUs={level:>2} {endpoint['key']:<15} RPS={m['rps']:>6} P95={m['p95_ms']:>8} err={m['error_rate_pct']}%", flush=True)

    (OUT_DIR / "load_test_samples.csv").write_text("", encoding="utf-8")
    with (OUT_DIR / "load_test_samples.csv").open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=["ts", "vus", "endpoint", "vu", "latency_ms", "status", "error"])
        writer.writeheader()
        writer.writerows(all_rows)
    (OUT_DIR / "load_test_results.json").write_text(
        json.dumps({
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "gateway": GATEWAY,
            "duration_per_endpoint_sec": args.duration,
            "levels": levels,
            "endpoints": [e["name"] for e in endpoints],
            "metrics": metrics,
        }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8",
    )
    write_report(metrics, len(all_rows))
    print(f"Wrote report with {len(all_rows)} samples")


if __name__ == "__main__":
    main()
