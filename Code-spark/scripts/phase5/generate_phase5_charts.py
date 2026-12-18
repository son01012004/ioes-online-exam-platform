#!/usr/bin/env python3
"""Render six 300-DPI Vietnamese Phase 5 charts from measured JSON artifacts."""

from __future__ import annotations

import csv
import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
B = ROOT / "docs/report_pack/06_Datasets_and_Benchmarks"
C = B / "charts"
plt.rcParams.update({"font.family": "DejaVu Sans", "axes.unicode_minus": False, "font.size": 9})


def load(name):
    return json.loads((B / name).read_text(encoding="utf-8"))


def save(fig, name):
    C.mkdir(parents=True, exist_ok=True)
    fig.savefig(C / name, dpi=300, bbox_inches="tight")
    plt.close(fig)
    print("saved", name)


def chart07():
    path = ROOT / "artifacts/phase5/yolo/yolov8n_exam/results.csv"
    rows = list(csv.DictReader(path.open()))
    epochs = [int(r["epoch"]) for r in rows]
    fig, axes = plt.subplots(1, 2, figsize=(14, 5))
    for key, label in [("train/box_loss", "Box loss"), ("train/cls_loss", "Cls loss"),
                       ("train/dfl_loss", "DFL loss")]:
        axes[0].plot(epochs, [float(r[key]) for r in rows], label=label)
    axes[0].set_title("Loss huấn luyện YOLOv8n (resume)")
    axes[0].set_xlabel("Epoch"); axes[0].set_ylabel("Loss"); axes[0].legend(); axes[0].grid(alpha=.3)
    for key, label in [("metrics/mAP50(B)", "mAP@50"), ("metrics/mAP50-95(B)", "mAP@50-95")]:
        axes[1].plot(epochs, [float(r[key]) for r in rows], label=label)
    axes[1].set_title("Độ chính xác theo epoch")
    axes[1].set_xlabel("Epoch"); axes[1].set_ylabel("Giá trị"); axes[1].legend(); axes[1].grid(alpha=.3)
    save(fig, "07_yolo_training_curves.png")


def chart08():
    d = load("yolo_training_eval.json")
    cm = np.array(d["confusion_matrix"])
    fig, axes = plt.subplots(1, 2, figsize=(14, 5.5))
    im = axes[0].imshow(cm, cmap="Blues")
    axes[0].set_title("Confusion Matrix (thật)")
    axes[0].set_xlabel("Dự đoán"); axes[0].set_ylabel("Thực tế")
    fig.colorbar(im, ax=axes[0], fraction=.046)
    for cls, vals in d["per_class"].items():
        axes[1].plot([vals["recall"], 1], [0, vals["precision"]], marker="o", label=cls)
    axes[1].set_title("PR curve theo class (điểm Precision/Recall cuối)")
    axes[1].set_xlabel("Recall"); axes[1].set_ylabel("Precision")
    axes[1].set_xlim(0, 1); axes[1].set_ylim(0, 1.02); axes[1].legend(fontsize=8); axes[1].grid(alpha=.3)
    save(fig, "08_yolo_confusion_matrix_pr.png")


def chart09():
    d = load("behavior_classifier_eval.json")
    names = [m["backbone"] for m in d["models"]]
    keys = [("test_accuracy", "Accuracy"), ("test_macro_f1", "Macro-F1"), ("test_weighted_f1", "Weighted-F1")]
    x = np.arange(len(names)); width = .25
    fig, axes = plt.subplots(1, 2, figsize=(14, 5.5))
    for i, (key, label) in enumerate(keys):
        axes[0].bar(x + (i - 1) * width, [m[key] for m in d["models"]], width, label=label)
    axes[0].set_xticks(x); axes[0].set_xticklabels(names, fontsize=8)
    axes[0].set_ylim(0, 1.05); axes[0].set_title("So sánh 2 backbone"); axes[0].legend(); axes[0].grid(axis="y", alpha=.3)
    best = max(d["models"], key=lambda m: m["test_macro_f1"])
    cm = np.array(best["confusion_matrix"])
    im = axes[1].imshow(cm, cmap="Greens")
    axes[1].set_title(f"Confusion Matrix — {best['backbone']}")
    axes[1].set_xlabel("Dự đoán"); axes[1].set_ylabel("Thực tế")
    axes[1].set_xticks(range(len(d["classes"]))); axes[1].set_xticklabels(d["classes"], rotation=45, ha="right", fontsize=7)
    axes[1].set_yticks(range(len(d["classes"]))); axes[1].set_yticklabels(d["classes"], fontsize=7)
    fig.colorbar(im, ax=axes[1], fraction=.046)
    save(fig, "09_classifier_backbone_comparison.png")


def chart10():
    d = load("hpe360_real_mediapipe_eval.json")
    bins = list(d["bins"])
    x = np.arange(len(bins)); width = .25
    fig, axes = plt.subplots(1, 2, figsize=(14, 5))
    for i, key in enumerate(["yaw", "pitch", "roll"]):
        axes[0].bar(x + (i - 1) * width, [d["bins"][b]["mae_deg"][key] for b in bins], width, label=f"MAE {key}")
    axes[0].set_xticks(x); axes[0].set_xticklabels(bins)
    axes[0].set_title("MAE theo dải góc (MediaPipe thật)")
    axes[0].set_ylabel("Độ (°)"); axes[0].legend(); axes[0].grid(axis="y", alpha=.3)
    axes[1].plot(x, [d["bins"][b]["face_detection_rate"] * 100 for b in bins], marker="o", color="#B91C1C")
    axes[1].set_xticks(x); axes[1].set_xticklabels(bins)
    axes[1].set_title("Tỷ lệ phát hiện mặt theo dải góc")
    axes[1].set_ylabel("Face detection rate (%)"); axes[1].set_ylim(0, 100); axes[1].grid(alpha=.3)
    save(fig, "10_hpe360_real_mae_by_angle.png")


def chart11():
    d = load("eye_tracking_ml_eval.json")
    fig, axes = plt.subplots(1, 2, figsize=(15, 5.5))
    x = np.linspace(0, 1, 100)
    for name, m in d["models"].items():
        curve = np.mean(np.array(m["roc_curves"]), axis=0)
        axes[0].plot(x, curve, label=f"{name} (AUC={m['roc_auc']['mean']:.3f}±{m['roc_auc']['std']:.3f})")
    axes[0].plot([0, 1], [0, 1], "--", color="gray", label=f"Baseline cũ {d['baseline_phase3_auc']}")
    axes[0].set_title("ROC 5-fold GroupKFold so với baseline")
    axes[0].set_xlabel("False positive rate"); axes[0].set_ylabel("True positive rate")
    axes[0].legend(fontsize=7); axes[0].grid(alpha=.3)
    best = max(d["models"].items(), key=lambda kv: kv[1]["roc_auc"]["mean"])[1]
    feats = best["top15_features"]
    axes[1].barh([f["feature"] for f in feats][::-1], [f["importance"] for f in feats][::-1], color="#2563EB")
    axes[1].set_title("Top-15 feature importance")
    axes[1].set_xlabel("Importance")
    save(fig, "11_eye_tracking_groupkfold_roc_fi.png")


def chart12():
    d = load("collusion_extended_eval.json")
    methods = list(d["methods"])
    fig, axes = plt.subplots(1, 2, figsize=(14, 5.5))
    for name in methods:
        m = d["methods"][name]
        axes[0].errorbar([m["roc_auc"]], [list(methods).index(name)],
                         xerr=[[m["roc_auc"] - m["roc_auc_ci95"][0]],
                               [m["roc_auc_ci95"][1] - m["roc_auc"]]],
                         fmt="o", capsize=4, label=name)
    axes[0].set_yticks(range(len(methods))); axes[0].set_yticklabels(methods)
    axes[0].set_title("ROC-AUC + Bootstrap 95% CI (1000 lần)")
    axes[0].set_xlim(0.4, 1.02); axes[0].grid(axis="x", alpha=.3)
    x = np.arange(len(methods)); width = .35
    axes[1].bar(x - width / 2, [d["methods"][m]["precision_at_12"] for m in methods], width, label="P@12")
    axes[1].bar(x + width / 2, [d["methods"][m]["recall_at_12"] for m in methods], width, label="R@12")
    axes[1].set_xticks(x); axes[1].set_xticklabels(methods, rotation=20, ha="right", fontsize=8)
    axes[1].set_title("Precision/Recall@12"); axes[1].legend(); axes[1].grid(axis="y", alpha=.3)
    save(fig, "12_collusion_4methods_bootstrap.png")


def main():
    chart07(); chart08(); chart09(); chart10(); chart11(); chart12()
    print("Generated 6 Phase 5 charts at 300 DPI")


if __name__ == "__main__":
    main()
