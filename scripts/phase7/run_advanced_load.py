#!/usr/bin/env python3
"""Phase 7 advanced load test: Step -> Spike -> Soak, strictly sequential.

Each virtual user reuses one requests.Session. Only one scenario runs at a time.
"""

from __future__ import annotations

import argparse
import csv
import os
import json
import queue
import statistics
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

import requests

G = "http://localhost:8080"
ONLINE = "http://localhost:9004"
OUT = Path(os.getenv("PHASE7_OUT_DIR", Path(__file__).resolve().parents[2] / "Code-spark/docs/report_pack/05_STD_Testing/performance_load"))
EXAM_ID = "bbbbbbbb-0000-4000-8000-000000000007"
QUESTION_ID = "bbbbbbbb-0000-4000-8000-000000000001"
SESSION_ID = "f9f3b9c4-da3b-4254-966f-916f0286e5bc"
FILE_PREFIX = os.getenv("PHASE7_FILE_PREFIX", "phase7")
SUBMISSION_IDS: queue.Queue = queue.Queue()
TINY_JPEG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwcJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPDIzNP/AABEIAAEAAQMBIgACEQEDEQH/xAAfAAABBQEBAQEBAQAAAAAAAAAAAQIDBAUGBwgJCgv/xAC1EAACAQMDAgQDBQUEBAAAAX0BAgMABBEFEiExQQYTUWEHInEUMoGRoQgjQrHBFVLR8CQzYnKCCQoWFxgZGiUmJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/aAAwDAQACEQMRAD8A/v4ooooA/9k="


def psql(sql: str) -> str:
    return subprocess.run(
        ["docker", "exec", "postgres-db", "psql", "-U", "postgres", "-d", "exam_db", "-tAc", sql],
        capture_output=True, text=True, timeout=20,
    ).stdout.strip()


def login(email: str, password: str) -> str:
    r = requests.post(f"{G}/identity/api/v1/auth/login", json={
        "usernameOrEmail": email, "password": password}, timeout=10)
    r.raise_for_status()
    return r.json()["data"]["accessToken"]


def seed() -> None:
    psql(f"DELETE FROM exam_blockchain_records WHERE submission_id IN (SELECT id FROM quiz_submissions WHERE quiz_id='{EXAM_ID}');"
         f"DELETE FROM exam_session_shuffles WHERE submission_id IN (SELECT id FROM quiz_submissions WHERE quiz_id='{EXAM_ID}');"
         f"DELETE FROM answers WHERE submission_id IN (SELECT id FROM quiz_submissions WHERE quiz_id='{EXAM_ID}');"
         f"DELETE FROM quiz_rankings WHERE submission_id IN (SELECT id FROM quiz_submissions WHERE quiz_id='{EXAM_ID}');"
         f"DELETE FROM exam_sessions WHERE submission_id IN (SELECT id FROM quiz_submissions WHERE quiz_id='{EXAM_ID}');"
         f"DELETE FROM exam_results WHERE submission_id IN (SELECT id FROM quiz_submissions WHERE quiz_id='{EXAM_ID}');"
         f"DELETE FROM user_exam_stats WHERE exam_id='{EXAM_ID}';"
         f"DELETE FROM quiz_submissions WHERE quiz_id='{EXAM_ID}';"
         f"DELETE FROM exam_sessions WHERE exam_id='{EXAM_ID}';"
         f"DELETE FROM exam_questions WHERE exam_id='{EXAM_ID}';"
         f"DELETE FROM exams WHERE id='{EXAM_ID}';"
         f"DELETE FROM questions WHERE id='{QUESTION_ID}';")
    psql(f"INSERT INTO questions (id, content, explanation, difficulty, type, text, score, created_at, updated_at, cognitive_level) "
         f"VALUES ('{QUESTION_ID}', '{{\"question\":\"PH7 load test\",\"options\":[\"A\",\"B\",\"C\",\"D\"],\"correctAnswer\":\"B\"}}'::jsonb, "
         f"'phase7', 5, 'MULTIPLE_CHOICE', 'PH7 load test', 100, now(), now(), 'APPLY'); "
         f"INSERT INTO exams (id, title, description, status, max_attempts, duration_minutes, pass_score, total_questions, "
         f"created_at, updated_at, partial_scoring_enabled, randomize_option_order, randomize_question_order, show_correct_answers) "
         f"VALUES ('{EXAM_ID}','PH7 Load Test','phase7 temporary','OPEN',100000,30,50,1,now(),now(),false,false,false,false); "
         f"INSERT INTO exam_questions (id, exam_id, question_id, display_order, score, created_at) "
         f"VALUES ('bbbbbbbb-0000-4000-8000-000000000020','{EXAM_ID}','{QUESTION_ID}',1,100,now());")
    print("seed OK", flush=True)


def cleanup() -> None:
    psql(f"DELETE FROM exam_blockchain_records WHERE submission_id IN (SELECT id FROM quiz_submissions WHERE quiz_id='{EXAM_ID}');"
         f"DELETE FROM exam_session_shuffles WHERE submission_id IN (SELECT id FROM quiz_submissions WHERE quiz_id='{EXAM_ID}');"
         f"DELETE FROM answers WHERE submission_id IN (SELECT id FROM quiz_submissions WHERE quiz_id='{EXAM_ID}');"
         f"DELETE FROM quiz_rankings WHERE submission_id IN (SELECT id FROM quiz_submissions WHERE quiz_id='{EXAM_ID}');"
         f"DELETE FROM exam_sessions WHERE submission_id IN (SELECT id FROM quiz_submissions WHERE quiz_id='{EXAM_ID}');"
         f"DELETE FROM exam_results WHERE submission_id IN (SELECT id FROM quiz_submissions WHERE quiz_id='{EXAM_ID}');"
         f"DELETE FROM user_exam_stats WHERE exam_id='{EXAM_ID}';"
         f"DELETE FROM quiz_submissions WHERE quiz_id='{EXAM_ID}';"
         f"DELETE FROM exam_sessions WHERE exam_id='{EXAM_ID}';"
         f"DELETE FROM exam_questions WHERE exam_id='{EXAM_ID}';"
         f"DELETE FROM exams WHERE id='{EXAM_ID}';"
         f"DELETE FROM questions WHERE id='{QUESTION_ID}';")
    print("cleanup OK", flush=True)


def percentile(values: list[float], q: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    pos = (len(ordered) - 1) * q
    lo = int(pos)
    hi = min(lo + 1, len(ordered) - 1)
    return ordered[lo] + (ordered[hi] - ordered[lo]) * (pos - lo)


def make_endpoints(admin: str, user: str) -> dict:
    ah = {"Authorization": f"Bearer {admin}"}
    uh = {"Authorization": f"Bearer {user}"}
    return {
        "login": ("POST", f"{G}/identity/api/v1/auth/login", None,
                  {"usernameOrEmail": "user@codespark.com", "password": "User123!"}, None),
        "exams": ("GET", f"{G}/exam/api/v1/exams", ah, None, None),
        "answer_overlap": ("GET", f"{G}/analytics/answer-overlap?examId={EXAM_ID}&limit=20", ah, None, None),
        "screenshot": ("POST", f"{G}/api/proctoring/sessions/{SESSION_ID}/screenshots", ah,
                       {"imageData": TINY_JPEG, "label": "phase7"}, None),
        "exam_start": ("POST", f"{G}/api/exam/quizzes/{EXAM_ID}/start", uh, None, "start"),
        "submission": ("POST", None, uh,
                       {"answers": [{"questionId": QUESTION_ID, "selectedAnswer": f"{QUESTION_ID}-opt-1"}]}, "submit"),
    }


def call(session: requests.Session, ep, name: str) -> tuple[float, int, str]:
    method, url, headers, body, kind = ep
    if kind == "submit":
        try:
            sid = SUBMISSION_IDS.get_nowait()
        except queue.Empty:
            return time.monotonic(), 429, "submission pool exhausted"
        request_url = f"{G}/api/exam/submissions/{sid}/submit"
    elif kind == "start":
        # startQuiz chỉ cho phép một submission hoạt động/user+quiz. Đánh dấu các submission
        # trước đó là đã nộp để đo đúng latency của API start thay vì nhận 409 nghiệp vụ.
        psql(f"UPDATE quiz_submissions SET submitted_at=now(), is_final=true "
             f"WHERE quiz_id='{EXAM_ID}' AND submitted_at IS NULL;")
        request_url = url
    else:
        request_url = url
    t0 = time.monotonic()
    try:
        resp = session.request(method, request_url, headers=headers, json=body, timeout=15)
        return time.monotonic() - t0, resp.status_code, ""
    except Exception as e:
        return time.monotonic() - t0, 0, f"{type(e).__name__}: {str(e)[:100]}"


def drive(endpoints, name, vus, duration, samples, phase="main"):
    def worker(vu: int):
        s = requests.Session()
        deadline = time.monotonic() + duration
        while time.monotonic() < deadline:
            ep_name = name
            ep = endpoints[ep_name]
            latency, status, error = call(s, ep, ep_name)
            samples.append({
                "ts": datetime.now(timezone.utc).isoformat(), "phase": phase, "vus": vus,
                "endpoint": ep_name, "vu": vu, "latency_ms": round(latency * 1000, 2),
                "status": status, "error": error,
            })
        s.close()

    with ThreadPoolExecutor(max_workers=vus) as pool:
        list(pool.map(worker, range(vus)))


def metrics(samples: list[dict], by: str) -> dict:
    groups: dict[str, list] = {}
    for s in samples:
        groups.setdefault(s.get(by, "all"), []).append(s)
    out = {}
    for key, rows in groups.items():
        lat = [r["latency_ms"] for r in rows]
        statuses: dict[str, int] = {}
        for r in rows:
            statuses[str(r["status"])] = statuses.get(str(r["status"]), 0) + 1
        elapsed = max(1.0, (len(rows) / max(1, len({r["vu"] for r in rows}))))
        out[key] = {
            "requests": len(rows), "rps": round(len(rows) / elapsed, 2),
            "avg_ms": round(statistics.fmean(lat), 2), "p50_ms": round(percentile(lat, 0.5), 2),
            "p95_ms": round(percentile(lat, 0.95), 2), "p99_ms": round(percentile(lat, 0.99), 2),
            "error_rate_pct": round(100 * sum(1 for r in rows if r["status"] >= 400 or r["error"]) / len(rows), 2),
            "status_distribution": statuses,
        }
    return out


def save(name: str, samples: list[dict], group_by: str, meta: dict) -> dict:
    OUT.mkdir(parents=True, exist_ok=True)
    csv_path = OUT / f"{FILE_PREFIX}_{name}_samples.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["ts", "phase", "vus", "endpoint", "vu", "latency_ms", "status", "error"])
        w.writeheader()
        w.writerows(samples)
    result = {"scenario": name, "generated_at": datetime.now(timezone.utc).isoformat(),
              **meta, "samples": len(samples),
              "metrics": metrics(samples, group_by)}
    (OUT / f"{FILE_PREFIX}_{name}_results.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{name}: {len(samples)} samples -> {csv_path.name}", flush=True)
    return result


def prepare_submission_pool(n: int) -> None:
    me = requests.get(f"{G}/identity/api/v1/users/me",
                      headers={"Authorization": f"Bearer {login('user@codespark.com', 'User123!')}"},
                      timeout=10).json()["data"]["id"]
    psql(f"INSERT INTO quiz_submissions (id, is_final, quiz_id, student_id, started_at, total_questions) "
         f"SELECT gen_random_uuid(), false, '{EXAM_ID}', '{me}', now(), 1 FROM generate_series(1,{n});")
    rows = psql(f"SELECT id FROM quiz_submissions WHERE quiz_id='{EXAM_ID}' AND submitted_at IS NULL;")
    for sid in rows.splitlines():
        SUBMISSION_IDS.put(sid.strip())
    print(f"submission pool: {SUBMISSION_IDS.qsize()}", flush=True)


def step(endpoints) -> dict:
    samples = []
    prepare_submission_pool(30000)
    for vus in (10, 30, 50, 75, 100):
        for name in endpoints:
            print(f"step VUs={vus} API={name}", flush=True)
            drive(endpoints, name, vus, 10, samples, phase=f"step-{vus}")
    return save("step", samples, "vus", {"duration_per_api_sec": 10, "levels": [10, 30, 50, 75, 100]})


def spike(endpoints) -> dict:
    samples = []
    drive(endpoints, "login", 5, 3, samples, phase="before")
    drive(endpoints, "login", 80, 15, samples, phase="spike")
    drive(endpoints, "login", 5, 8, samples, phase="after")
    drive(endpoints, "exam_start", 80, 15, samples, phase="spike-start")
    return save("spike", samples, "phase", {"ramp_seconds": 5, "peak_vus": 80, "hold_sec": 15,
                                             "recovery_vus": 5, "recovery_sec": 10})


def drive_mixed(endpoints, names, vus, duration, samples, phase="soak"):
    def worker(vu: int):
        session = requests.Session()
        deadline = time.monotonic() + duration
        i = 0
        while time.monotonic() < deadline:
            name = names[(vu + i) % len(names)]
            latency, status, error = call(session, endpoints[name], name)
            samples.append({
                "ts": datetime.now(timezone.utc).isoformat(), "phase": phase, "vus": vus,
                "endpoint": name, "vu": vu, "latency_ms": round(latency * 1000, 2),
                "status": status, "error": error,
            })
            i += 1
        session.close()

    with ThreadPoolExecutor(max_workers=vus) as pool:
        list(pool.map(worker, range(vus)))


def soak(endpoints) -> dict:
    samples = []
    drive_mixed(endpoints, ["login", "exams", "answer_overlap"], 30, 300, samples)
    return save("soak", samples, "endpoint", {"vus": 30, "duration_sec": 300})


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--scenario", choices=["step", "spike", "soak", "all"], default="all")
    args = ap.parse_args()
    admin = login("admin@codespark.com", "Admin123!")
    user = login("user@codespark.com", "User123!")
    endpoints = make_endpoints(admin, user)
    seed()
    try:
        if args.scenario in ("step", "all"):
            step(endpoints)
            if args.scenario == "all":
                print("nghỉ 15s sau Step", flush=True)
                time.sleep(15)
        if args.scenario in ("spike", "all"):
            spike(endpoints)
            if args.scenario == "all":
                print("nghỉ 15s sau Spike", flush=True)
                time.sleep(15)
        if args.scenario in ("soak", "all"):
            soak(endpoints)
    finally:
        cleanup()


if __name__ == "__main__":
    main()
