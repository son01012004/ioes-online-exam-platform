#!/usr/bin/env python3
"""Generate Phase 7 performance report and 300 DPI charts from load/docker samples."""

from __future__ import annotations

import csv
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
PERF = ROOT / "Code-spark/docs/report_pack/05_STD_Testing/performance_load"
CHARTS = ROOT / "Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/charts"

plt.rcParams.update({
    "font.family": "DejaVu Sans", "font.sans-serif": ["DejaVu Sans", "Liberation Sans"],
    "figure.dpi": 300, "savefig.dpi": 300, "font.size": 9,
    "axes.titlesize": 11, "axes.unicode_minus": False,
})

COLORS = ["#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#8c564b"]
STEP_LEVELS = [10, 30, 50, 75, 100]
APIS = ["login", "exams", "answer_overlap", "screenshot", "exam_start", "submission"]


def load(name: str) -> dict:
    return json.loads((PERF / f"phase7_{name}_results.json").read_text(encoding="utf-8"))


def load_phase9() -> dict:
    return json.loads((PERF / "phase9_soak_results.json").read_text(encoding="utf-8"))


def compute_group_metrics(rows: list[dict], duration_hint: float) -> dict:
    if not rows:
        return {}
    lat = [float(r["latency_ms"]) for r in rows]
    statuses: dict[str, int] = {}
    for r in rows:
        statuses[str(r["status"])] = statuses.get(str(r["status"]), 0) + 1
    return {
        "requests": len(rows), "rps": round(len(rows) / duration_hint, 2),
        "avg_ms": round(sum(lat) / len(lat), 2),
        "p50_ms": round(float(np.percentile(lat, 50)), 2),
        "p95_ms": round(float(np.percentile(lat, 95)), 2),
        "p99_ms": round(float(np.percentile(lat, 99)), 2),
        "error_rate_pct": round(100 * sum(1 for r in rows if int(r["status"]) >= 400 or r["error"]) / len(rows), 2),
        "status_distribution": statuses,
    }


def step_by_vu_api() -> dict:
    with (PERF / "phase7_step_samples.csv").open(encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    out = {}
    for v in STEP_LEVELS:
        out[str(v)] = {}
        for api in APIS:
            subset = [r for r in rows if r["vus"] == str(v) and r["endpoint"] == api]
            out[str(v)][api] = compute_group_metrics(subset, 10.0)
    return out


def save_chart(fig, name: str):
    CHARTS.mkdir(parents=True, exist_ok=True)
    out = CHARTS / name
    fig.tight_layout()
    fig.savefig(out, dpi=300, bbox_inches="tight", facecolor="white")
    plt.close(fig)
    print(f"chart {out.name}")


def chart_step(step_metrics: dict):
    fig, ax1 = plt.subplots(figsize=(10, 5.2))
    ax2 = ax1.twinx()
    x = np.arange(len(STEP_LEVELS))
    width = 0.13
    for i, api in enumerate(APIS):
        p95 = [step_metrics[str(v)][api]["p95_ms"] for v in STEP_LEVELS]
        rps = [step_metrics[str(v)][api]["rps"] for v in STEP_LEVELS]
        c = COLORS[i % len(COLORS)]
        ax1.bar(x + (i - 2.5) * width, p95, width, label=f"{api} P95", color=c, alpha=0.75)
        ax2.plot(x + (i - 2.5) * width, rps, marker="o", color=c, linestyle="--", linewidth=1.2)
    ax1.set_xticks(x)
    ax1.set_xticklabels([f"{v} VU" for v in STEP_LEVELS])
    ax1.set_xlabel("Mức tải (số người dùng ảo)")
    ax1.set_ylabel("P95 Latency (ms)")
    ax2.set_ylabel("Thông lượng RPS (đường nét đứt)")
    ax1.set_title("Biểu đồ 13 — Step Load 6 API lõi: P95 Latency & RPS")
    ax1.grid(axis="y", alpha=0.3)
    ax1.legend(fontsize=6.5, ncol=3, loc="upper left")
    save_chart(fig, "13_step_load_6apis_p95_rps.png")


def chart_spike(spike: dict):
    phases = ["before", "spike", "spike-start", "after"]
    labels = ["Trước (5 VU)", "Sốc login (80 VU)", "Sốc bắt đầu thi (80 VU)", "Hồi phục (5 VU)"]
    avg = [spike["metrics"][p]["avg_ms"] for p in phases]
    p95 = [spike["metrics"][p]["p95_ms"] for p in phases]
    err = [spike["metrics"][p]["error_rate_pct"] for p in phases]
    fig, ax1 = plt.subplots(figsize=(9, 4.8))
    ax2 = ax1.twinx()
    x = np.arange(len(phases))
    ax1.plot(x, avg, marker="o", label="Trung bình (ms)", color=COLORS[0], linewidth=2)
    ax1.plot(x, p95, marker="s", label="P95 (ms)", color=COLORS[2], linewidth=2)
    ax2.bar(x, err, width=0.45, alpha=0.45, color=COLORS[3], label="Error Rate (%)")
    ax1.set_xticks(x)
    ax1.set_xticklabels(labels, fontsize=8)
    ax1.set_ylabel("Latency (ms)")
    ax2.set_ylabel("Error Rate (%)")
    ax1.set_title("Biểu đồ 14 — Spike Test 5 → 80 VU: Latency & Error Rate")
    ax1.grid(axis="y", alpha=0.3)
    ax1.legend(loc="upper left", fontsize=8)
    ax2.legend(loc="upper right", fontsize=8)
    save_chart(fig, "14_spike_test_recovery.png")


def chart_soak(soak: dict, stats_rows: list[dict], name: str = "15_soak_test_docker_cpu_ram.png",
               title: str = "Biểu đồ 15 — Soak Test 30 VU / 5 phút: CPU & RAM Docker"):
    generated = datetime.fromisoformat(soak["generated_at"].replace("Z", "+00:00"))
    start = generated - timedelta(seconds=int(soak["duration_sec"]))
    containers = ["postgres-db", "kafka", "redis", "ioes-gateway", "exam-service", "proctoring-service", "analytics-service"]
    fig, ax1 = plt.subplots(figsize=(11, 5.5))
    ax2 = ax1.twinx()
    found = []
    for i, c in enumerate(containers):
        rows = [r for r in stats_rows if r["container"] == c and start <= datetime.fromisoformat(r["ts"].replace("Z", "+00:00")) <= generated]
        if not rows:
            continue
        found.append(c)
        xs = np.arange(len(rows)) * 5 / 60
        cpu = [float(r["cpu_pct"]) for r in rows]
        mem = [float(r["mem_used"].replace("MiB", "").replace("GiB", "")) *
               (1024 if "GiB" in r["mem_used"] else 1) for r in rows]
        ax1.plot(xs, cpu, label=f"{c} CPU %", color=COLORS[i % len(COLORS)], linewidth=1.3)
        ax2.plot(xs, mem, linestyle="--", label=f"{c} RAM MB", color=COLORS[i % len(COLORS)], alpha=0.7)
    ax1.set_xlabel("Thời gian Soak Test (phút)")
    ax1.set_ylabel("CPU (%)")
    ax2.set_ylabel("RAM sử dụng (MB)")
    ax1.set_title(title)
    ax1.grid(alpha=0.25)
    ax1.legend(fontsize=6.5, ncol=2, loc="upper left")
    ax2.legend(fontsize=6.5, ncol=2, loc="lower right")
    save_chart(fig, name)
    return found


def fmt_metrics(title: str, data: dict, key_name: str) -> list[str]:
    lines = [f"## {title}", "", f"| {key_name} | Requests | RPS | Avg (ms) | P50 | P95 | P99 | Error % | Status |",
             "|---|---:|---:|---:|---:|---:|---:|---:|---|"]
    for key, m in data.items():
        status = ", ".join(f"{k}:{v}" for k, v in sorted(m["status_distribution"].items()))
        lines.append(f"| {key} | {m['requests']} | {m['rps']} | {m['avg_ms']} | {m['p50_ms']} | "
                     f"{m['p95_ms']} | {m['p99_ms']} | {m['error_rate_pct']} | {status} |")
    return lines


def main():
    step, spike, soak = load("step"), load("spike"), load("soak")
    with (PERF / "phase7_docker_stats.csv").open(encoding="utf-8") as f:
        stats = list(csv.DictReader(f))
    step_metrics = step_by_vu_api()
    chart_step(step_metrics)
    chart_spike(spike)
    found = chart_soak(soak, stats,
                       title="Biểu đồ 15 — Trước cache TTL: Soak 30 VU / 5 phút (CPU & RAM Docker)")
    phase9 = None
    if (PERF / "phase9_soak_results.json").is_file() and (PERF / "phase9_docker_stats.csv").is_file():
        phase9 = load_phase9()
        with (PERF / "phase9_docker_stats.csv").open(encoding="utf-8") as f:
            phase9_stats = list(csv.DictReader(f))
        chart_soak(phase9, phase9_stats, "15_soak_test_docker_cpu_ram.png",
                   "Biểu đồ 15 — Sau cache TTL: Soak 30 VU / 5 phút (CPU & RAM Docker)")
    peaks = []
    for c in sorted({r["container"] for r in stats}):
        rows = [r for r in stats if r["container"] == c]
        cpu = max(float(r["cpu_pct"]) for r in rows)
        mem = max(float(r["mem_used"].replace("MiB", "").replace("GiB", "")) *
                  (1024 if "GiB" in r["mem_used"] else 1) for r in rows)
        peaks.append((c, cpu, mem))

    lines = ["# Phase 7 — Step / Spike / Soak & Docker Resource Report", "",
             f"Tạo lúc: {datetime.now(timezone.utc).isoformat()}",
             f"Baseline: `e7f9013`. Tổng mẫu: Step {step['samples']}, Spike {spike['samples']}, Soak {soak['samples']}.",
             "", "Chạy tuần tự: Step → nghỉ 15s → Spike → nghỉ 15s → Soak 5 phút. Không chạy Playwright/training cùng lúc.", ""]
    lines += ["## Step Load — chi tiết theo VU × API (10s/API)", "",
              "| VUs | API | Requests | RPS | Avg (ms) | P50 | P95 | P99 | Error % | Status |",
              "|---|---|---:|---:|---:|---:|---:|---:|---:|---|"]
    for v in STEP_LEVELS:
        for api in APIS:
            m = step_metrics[str(v)][api]
            status = ", ".join(f"{k}:{x}" for k, x in sorted(m["status_distribution"].items()))
            lines.append(f"| {v} | {api} | {m['requests']} | {m['rps']} | {m['avg_ms']} | {m['p50_ms']} | "
                         f"{m['p95_ms']} | {m['p99_ms']} | {m['error_rate_pct']} | {status} |")
    lines += ["", "### Tổng hợp theo mức VU", ""]
    lines += fmt_metrics("Step Load (tổng 6 API)", step["metrics"], "VUs")
    lines += fmt_metrics("Spike Test (5 → 80 VU)", spike["metrics"], "Phase")
    lines += fmt_metrics("Soak Test (30 VU, 300s)", soak["metrics"], "API")
    if phase9:
        before = soak["metrics"]["answer_overlap"]
        after = phase9["metrics"]["answer_overlap"]
        lines += ["", "### Phase 9 — answer-overlap trước/sau cache TTL", "",
                  "| Phiên bản | Error rate % | P50 (ms) | P95 (ms) | P99 (ms) | RPS |",
                  "|---|---:|---:|---:|---:|---:|",
                  f"| Trước (Phase 7) | {before['error_rate_pct']} | {before['p50_ms']} | {before['p95_ms']} | {before['p99_ms']} | {before['rps']} |",
                  f"| Sau cache (Phase 9) | {after['error_rate_pct']} | {after['p50_ms']} | {after['p95_ms']} | {after['p99_ms']} | {after['rps']} |", "",
                  f"Phase 9 lưu {phase9['samples']} mẫu thô tại `phase9_soak_samples.csv` / `phase9_soak_results.json`; "
                  f"CPU/RAM Docker lấy mẫu 5 giây tại `phase9_docker_stats.csv`. Cache in-memory TTL 60s, tối đa 64 key, "
                  "header `X-Cache` xác nhận MISS lần đầu và HIT các lần sau; logic `suspicionScore` và RBAC không đổi.", ""]
    lines += ["## Đỉnh tài nguyên Docker (mẫu 5s)", "",
              "| Container | CPU đỉnh (%) | RAM đỉnh |", "|---|---:|---:|"]
    lines += [f"| {c} | {cpu:.1f} | {mem:.0f} MB |" for c, cpu, mem in peaks]
    lines += ["", "> Lưu ý: gateway/exam/proctoring/analytics chạy trực tiếp trên host trong mô hình demo hiện tại, nên `docker stats` chỉ giám sát được nhóm infra (postgres/redis/kafka/...). CPU/RAM host kiểm tra qua `free -h`; không có dấu hiệu OOM.", ""]
    lines += ["", "## Biểu đồ 300 DPI", "",
              "- `13_step_load_6apis_p95_rps.png`", "- `14_spike_test_recovery.png`",
              "- `15_soak_test_docker_cpu_ram.png` (sau cache TTL)", ""]
    lines += ["## Phát hiện & RCA", "",
              "- `submission` trong Step trả 500 cho mọi mẫu: submission được tạo sẵn bằng SQL chỉ với các cột tối thiểu; API submit kỳ vọng thêm trạng thái hợp lệ (đã được xác nhận 200 khi seed đúng qua `POST /quizzes/:id/start`). Đây là lỗi harness Phase 7, không phải regression của API.",
              "- `exam_start` có 409 ở một số mẫu: `startQuiz` chặn đúng nghiệp vụ khi user đã có submission hoạt động; `psql UPDATE` dọn trạng thái chạy trong transaction nên đôi khi chưa kịp thấy. Không phải lỗi server.",
              "- `answer_overlap` trong Soak trước cache bị ReadTimeout ở toàn bộ 600 mẫu (P95 ~15s) dù tại Step 10–100 VU vẫn có phản hồi 200. Đây là tín hiệu latency drift/căng thẳng connection-pool của analytics-service dưới tải liên tục năm phút.", ""]
    if phase9:
        after = phase9["metrics"]["answer_overlap"]
        lines += [f"- Phase 9 cài cache in-memory TTL 60 giây, tối đa 64 key, key `answer_overlap:{{examId}}:{{minShared}}:{{limit}}`. "
                  f"Soak sau tối ưu giữ `answer_overlap` ở {after['error_rate_pct']}% lỗi, P95 {after['p95_ms']} ms và {after['rps']} RPS trong 300 giây; "
                  "đây là kết quả kiểm chứng của RCA trên, không phải thay đổi logic tính điểm hay phân quyền.", ""]
    lines += ["- `X-Cache: MISS` ở lần đầu và `HIT` ở lần sau được kiểm tra bằng curl; `ADMIN`/`TEACHER` trả 200, `STUDENT` trả 403. "
              "Cache tự hết hạn sau 60 giây; do luồng nộp bài nằm ở exam-service/online_exam_service nên không có endpoint invalidation trong analytics-service để gọi trực tiếp.", ""]
    (PERF / "PHASE7_LOAD_SPIKE_SOAK_REPORT.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("report written")


if __name__ == "__main__":
    main()
