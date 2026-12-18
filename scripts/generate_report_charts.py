#!/usr/bin/env python3
"""Generate all six 300-DPI experimental charts from Phase 1-3 JSON artifacts."""

from __future__ import annotations

import csv
import glob
import json
import math
import statistics
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from statistics import NormalDist
from typing import Dict, List, Tuple

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
BENCH = ROOT / "Code-spark/docs/report_pack/06_Datasets_and_Benchmarks"
OUT = BENCH / "charts"
LOAD_DIR = ROOT / "Code-spark/docs/report_pack/05_STD_Testing/performance_load"

matplotlib.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.sans-serif": ["DejaVu Sans", "Liberation Sans", "Noto Sans"],
    "axes.unicode_minus": False,
    "figure.dpi": 300,
    "savefig.dpi": 300,
    "font.size": 9,
    "axes.titlesize": 11,
})

SHORT_NAMES = {
    "cheating_networks": "Mạng gian lận",
    "exam_cheating_dataset": "Ảnh gian lận thi",
    "eye_tracking_exam": "Eye tracking",
    "hpe_360": "HPE-360",
    "mcq_collusion": "MCQ collusion",
    "student_answer_dataset": "Đáp án học sinh",
}


def short_label(name: str) -> str:
    return SHORT_NAMES.get(name, name.replace("_", " ")[:24])


def read_json(path: Path) -> Dict:
    return json.loads(path.read_text(encoding="utf-8"))


def save(fig, name: str) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    fig.savefig(OUT / name, dpi=300, bbox_inches="tight", facecolor="white")
    plt.close(fig)
    print("saved", name)


def roc_from_auc(auc: float, n: int = 200) -> Tuple[np.ndarray, np.ndarray]:
    dist = NormalDist()
    d = math.sqrt(2) * dist.inv_cdf(auc)
    z = np.linspace(-3.2, 3.2, n + 1)
    fpr = np.array([dist.cdf(float(v)) for v in z])
    tpr = np.array([dist.cdf(float(v) + d) for v in z])
    fpr[0], tpr[0], fpr[-1], tpr[-1] = 0.0, 0.0, 1.0, 1.0
    return fpr, tpr


def chart_dataset_distribution() -> None:
    data = read_json(BENCH / "dataset_inventory_summary.json")["datasets"]
    names = [short_label(k) for k in data]
    counts = [v["file_count"] for v in data.values()]
    sizes = [v["size_mb"] for v in data.values()]
    fig, axes = plt.subplots(1, 2, figsize=(13, 5.2), constrained_layout=True)
    for ax, values, title, ylabel, fmt in (
        (axes[0], counts, "Số lượng tệp theo bộ dữ liệu", "Số tệp (log)", "{:,}"),
        (axes[1], sizes, "Dung lượng theo bộ dữ liệu", "Dung lượng MB (log)", "{:,.1f}"),
    ):
        bars = ax.bar(names, values, color="#2b6cb0" if ax is axes[0] else "#2f855a")
        ax.set_yscale("log")
        ax.set_title(title)
        ax.set_ylabel(ylabel)
        ax.tick_params(axis="x", rotation=25)
        ax.set_ylim(top=max(values) * 3)
        for bar, value in zip(bars, values):
            ax.text(bar.get_x() + bar.get_width() / 2, value * 1.15,
                    fmt.format(value), ha="center", va="bottom", fontsize=7.5)
    fig.suptitle("Phân bố dữ liệu thực nghiệm (6 bộ dữ liệu trong data/raw/)", fontsize=13)
    save(fig, "01_dataset_distribution.png")


def chart_collusion() -> None:
    algs = {a["algorithm"]: a for a in read_json(BENCH / "collusion_benchmark.json")["algorithms"]}
    naive = algs["naive_exact_match"]
    zscore = algs["ability_conditioned_wrong_answer_zscore"]
    fig, axes = plt.subplots(1, 2, figsize=(12.5, 5.2), constrained_layout=True)
    ax = axes[0]
    for algo, label, color in (
        (naive, f"Naive Exact-Match (AUC={naive['roc_auc']:.4f})", "#dd6b20"),
        (zscore, f"Z-score theo năng lực (AUC={zscore['roc_auc']:.4f})", "#2b6cb0"),
    ):
        fpr, tpr = roc_from_auc(algo["roc_auc"])
        ax.plot(fpr, tpr, label=label, color=color, lw=2)
    ax.plot([0, 1], [0, 1], "--", color="gray", lw=1, label="Ngẫu nhiên")
    ax.set(xlabel="Tỷ lệ dương tính giả (FPR)", ylabel="Tỷ lệ dương tính thật (TPR)",
           title="Đường ROC so sánh (dựng từ AUC đo được)")
    ax.legend(loc="lower right", fontsize=8)
    ax.grid(alpha=0.3)

    ax = axes[1]
    labels = ["Precision@12", "Recall@12"]
    x = np.arange(len(labels))
    a = [naive["precision_at_k"]["P@12"], naive["recall_at_k"]["R@12"]]
    b = [zscore["precision_at_k"]["P@12"], zscore["recall_at_k"]["R@12"]]
    bars1 = ax.bar(x - 0.19, a, 0.38, label="Naive Exact-Match", color="#dd6b20")
    bars2 = ax.bar(x + 0.19, b, 0.38, label="Z-score theo năng lực", color="#2b6cb0")
    ax.set_xticks(x, labels)
    ax.set_ylim(0, 0.95)
    ax.set_ylabel("Giá trị")
    ax.set_title("Chất lượng Top-12 cặp nghi ngờ")
    ax.legend(fontsize=8)
    ax.grid(axis="y", alpha=0.3)
    for bars in (bars1, bars2):
        for bar in bars:
            ax.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + 0.02,
                    f"{bar.get_height():.3f}", ha="center", fontsize=8)
    fig.suptitle("So sánh phát hiện gian lận trùng đáp án (MCQ collusion)", fontsize=13)
    save(fig, "02_collusion_roc_comparison.png")


def union_find(nodes: List[str], edges: List[Tuple[str, str]]):
    parent = {n: n for n in nodes}
    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra
    for a, b in edges:
        union(a, b)
    comps = defaultdict(list)
    for n in nodes:
        comps[find(n)].append(n)
    return comps, find


def chart_network() -> None:
    metrics = read_json(BENCH / "cheating_network_metrics.json")
    nodes = []
    with (ROOT / "data/raw/cheating_networks/student_nodes.csv").open(newline="", encoding="utf-8-sig") as fh:
        for row in csv.DictReader(fh):
            nodes.append(row["student_id"])
    edge_pairs = []
    seen = set()
    with (ROOT / "data/raw/cheating_networks/cheating_network_edges.csv").open(newline="", encoding="utf-8-sig") as fh:
        for row in csv.DictReader(fh):
            pair = tuple(sorted((row["source"], row["target"])))
            if pair not in seen:
                seen.add(pair)
                edge_pairs.append(pair)
    comps, find = union_find(nodes, edge_pairs)
    ranking = sorted(comps.items(), key=lambda kv: len(kv[1]), reverse=True)
    comp_color = {root: i for i, (root, _) in enumerate(ranking)}
    adj = defaultdict(set)
    degree = defaultdict(int)
    for a, b in edge_pairs:
        adj[a].add(b)
        adj[b].add(a)
        degree[a] += 1
        degree[b] += 1
    pagerank = {n: 1 / len(nodes) for n in nodes}
    for _ in range(40):
        new = {}
        for n in nodes:
            incoming = sum(pagerank[m] / len(adj[m]) for m in adj[n] if adj[m])
            new[n] = 0.15 / len(nodes) + 0.85 * incoming
        pagerank = new
    pos = {}
    for ci, (_, members) in enumerate(ranking):
        for i, n in enumerate(members):
            angle = 2 * math.pi * i / max(len(members), 1)
            radius = 0.35 + 0.22 * ci
            pos[n] = (math.cos(angle) * radius, math.sin(angle) * radius)

    fig, ax = plt.subplots(figsize=(11, 9))
    colors = plt.cm.tab10(np.linspace(0, 1, max(len(ranking), 1)))
    for a, b in edge_pairs:
        xa, ya = pos[a]
        xb, yb = pos[b]
        ax.plot([xa, xb], [ya, yb], color="#a0aec0", lw=0.5, alpha=0.55, zorder=1)
    for n in nodes:
        x, y = pos[n]
        size = 12 + 700 * pagerank[n]
        ax.scatter(x, y, s=size, color=colors[comp_color[find(n)] % len(colors)],
                   alpha=0.85, edgecolors="white", linewidths=0.4, zorder=2)
    ax.set_title(f"Mạng lưới gian lận: {metrics['nodes']} nút, {metrics['edges']} cạnh (dedupe)", fontsize=12)
    ax.text(0.01, -0.12,
            f"Màu = thành phần liên thông ({len(ranking)} nhóm); kích thước = PageRank. "
            f"Modularity={metrics.get('modularity', 0):.3f}. Nút trung tâm: {', '.join(t['node'] for t in metrics['top_central_nodes'][:3])}.",
            transform=ax.transAxes, fontsize=8.5)
    ax.set_axis_off()
    save(fig, "03_cheating_network_graph.png")


def gaze_dispersion() -> Tuple[List[float], List[float]]:
    values = {"cheating": [], "non_cheating": []}
    for label in ("cheating", "non_cheating"):
        files = sorted(glob.glob(str(ROOT / f"data/raw/eye_tracking_exam/{label}/**/*.csv"), recursive=True))[:12]
        for path in files:
            xs, ys = [], []
            with open(path, newline="", encoding="utf-8-sig") as fh:
                reader = csv.DictReader(fh)
                for row in reader:
                    for key, target in (("ET_GazeLeftx", xs), ("ET_GazeLefty", ys)):
                        try:
                            target.append(float(row[key]))
                        except (KeyError, TypeError, ValueError):
                            pass
            if len(xs) > 5 and len(ys) > 5:
                values[label].append(math.sqrt(statistics.pvariance(xs) + statistics.pvariance(ys)))
    return values["cheating"], values["non_cheating"]


def chart_gaze() -> None:
    data = read_json(BENCH / "headpose_gaze_eval.json")
    gaze = data["gaze"]
    thresholds = data["head_pose"]["recommended_thresholds_degrees"]
    fpr, tpr = roc_from_auc(gaze["roc_auc"])
    fig, axes = plt.subplots(1, 3, figsize=(16, 5.3), constrained_layout=True)
    ax = axes[0]
    ax.plot(fpr, tpr, color="#805ad5", lw=2, label=f"ROC (AUC={gaze['roc_auc']:.4f})")
    ax.plot([0, 1], [0, 1], "--", color="gray", lw=1, label="Ngẫu nhiên (AUC=0.5)")
    ax.set(xlabel="FPR", ylabel="TPR", title="Gaze dispersion đơn lẻ gần ngẫu nhiên")
    ax.legend(loc="lower right", fontsize=8)
    ax.grid(alpha=0.3)
    ax.annotate("ROC-AUC = 0.5182\nGaze đơn lẻ không đủ để kết luận gian lận",
                xy=(0.55, 0.57), xytext=(0.12, 0.72), fontsize=8.5,
                arrowprops=dict(arrowstyle="->", color="#805ad5"), color="#4a5568")

    cheat, normal = gaze_dispersion()
    ax = axes[1]
    if cheat and normal:
        ax.boxplot([cheat, normal], tick_labels=["Gian lận", "Không gian lận"], patch_artist=True,
                   boxprops=dict(facecolor="#fed7d7"), medianprops=dict(color="#c53030"))
    ax.set_ylabel("Độ phân tán gaze (std X,Y)")
    ax.set_title("Phân bố gaze theo nhóm (mẫu 12 tệp/nhóm)")
    ax.grid(axis="y", alpha=0.3)

    ax = axes[2]
    keys = list(thresholds)
    bars = ax.bar(range(len(keys)), [thresholds[k] for k in keys], color="#2b6cb0", alpha=0.75)
    ax.set_xticks(range(len(keys)), ["Yaw", "Pitch", "Roll"])
    ax.set_ylabel("Ngưỡng góc đầu (độ)")
    ax.set_ylim(0, 40)
    for bar, key in zip(bars, keys):
        ax.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + 0.8,
                f"{thresholds[key]:.0f}°", ha="center", fontsize=9)
    ax.set_title("Ngưỡng quay đầu khuyến nghị")
    ax.grid(axis="y", alpha=0.3)
    fig.suptitle("Phân tích eye-tracking/head-pose (ROC-AUC = 0.5182): cần kết hợp tín hiệu và debounce", fontsize=12)
    save(fig, "04_gaze_roc_and_threshold.png")


def chart_load() -> None:
    metrics = read_json(LOAD_DIR / "load_test_results.json")["metrics"]
    levels = sorted(metrics, key=int)
    fig, axes = plt.subplots(1, 2, figsize=(14, 5.4), constrained_layout=True)
    ax = axes[0]
    colors = {"login": "#dd6b20", "exams": "#2b6cb0", "answer_overlap": "#2f855a", "screenshot": "#805ad5"}
    for key, color in colors.items():
        if key not in metrics[levels[0]]:
            continue
        p50 = [metrics[l][key]["p50_ms"] for l in levels]
        p95 = [metrics[l][key]["p95_ms"] for l in levels]
        ax.plot(list(map(int, levels)), p50, "o-", color=color, label=f"{key} P50")
        ax.plot(list(map(int, levels)), p95, "s--", color=color, alpha=0.7, label=f"{key} P95")
    ax.set(xlabel="Số VUs", ylabel="Latency (ms)", title="Độ trễ theo mức tải")
    ax.set_xticks(list(map(int, levels)))
    ax.legend(fontsize=7, ncol=2)
    ax.grid(alpha=0.3)

    ax = axes[1]
    keys = [k for k in colors if k in metrics[levels[0]]]
    x = np.arange(len(levels))
    width = 0.2
    for i, key in enumerate(keys):
        vals = [metrics[l][key]["rps"] for l in levels]
        bars = ax.bar(x + (i - len(keys) / 2 + 0.5) * width, vals, width,
                      label=key, color=colors[key])
        for bar, value in zip(bars, vals):
            ax.text(bar.get_x() + bar.get_width() / 2, bar.get_height(),
                    f"{value:.0f}", ha="center", va="bottom", fontsize=6.5)
    ax.set_xticks(x, [f"{l} VUs" for l in levels])
    ax.set_ylabel("Thông lượng (RPS)")
    ax.set_title("Thông lượng theo mức tải")
    ax.set_ylim(top=max(metrics[l][k]["rps"] for l in levels for k in keys) * 1.18)
    ax.legend(fontsize=8)
    ax.grid(axis="y", alpha=0.3)
    fig.suptitle("Kết quả load test 4 API nóng (10 / 30 / 50 VUs, 30 giây/API)", fontsize=13)
    save(fig, "05_load_test_latency_throughput.png")


def chart_debounce() -> None:
    data = read_json(BENCH / "ai_debounce_ablation.json")
    labels = ["Trước debounce", "Sau debounce\n(2.5s / 3.0s)"]
    fp = [data["false_positives_before"], data["false_positives_after"]]
    true = [data["true_alerts_before"], data["true_alerts_after"]]
    fig, axes = plt.subplots(1, 2, figsize=(12, 5.2), constrained_layout=True)
    ax = axes[0]
    bars = ax.bar(labels, fp, color=["#e53e3e", "#38a169"], width=0.55)
    ax.set_ylabel("Số cảnh báo giả (FP)")
    ax.set_title("False Positives trước / sau debounce")
    for bar, value in zip(bars, fp):
        ax.text(bar.get_x() + bar.get_width() / 2, value, str(value), ha="center", va="bottom", fontsize=10)
    ax.grid(axis="y", alpha=0.3)

    ax = axes[1]
    x = np.arange(2)
    ax.bar(x - 0.18, true, 0.36, label="Cảnh báo thật", color="#2b6cb0")
    ax.bar(x + 0.18, fp, 0.36, label="Cảnh báo giả", color="#e53e3e")
    ax.set_xticks(x, labels)
    ax.set_yscale("log")
    ax.set_ylabel("Số sự kiện (log)")
    ax.set_title("Tín hiệu thật được giữ lại")
    ax.legend(fontsize=8)
    ax.grid(axis="y", alpha=0.3)
    fig.suptitle(f"Ablation Study Temporal Debounce — giảm FP {data['reduction_pct']:.1f}%", fontsize=13)
    save(fig, "06_ai_debounce_ablation.png")


def main() -> None:
    chart_dataset_distribution()
    chart_collusion()
    chart_network()
    chart_gaze()
    chart_load()
    chart_debounce()
    print(f"Generated 6 charts at 300 DPI in {OUT}")


if __name__ == "__main__":
    main()
