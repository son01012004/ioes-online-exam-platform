#!/usr/bin/env python3
"""Fill the Phase 5 summary results section from the generated JSON artifacts."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / "docs/report_pack/06_Datasets_and_Benchmarks"
SUMMARY = BASE / "PHASE5_TRAINING_SUMMARY.md"
PLACEHOLDER = "<!-- RESULTS_PLACEHOLDER -->"


def load(name: str) -> dict:
    return json.loads((BASE / name).read_text(encoding="utf-8"))


def results_section() -> str:
    yolo = load("yolo_training_eval.json")
    clf = load("classifier_training_eval.json")
    hpe = load("hpe360_real_mediapipe_eval.json")
    eye = load("eye_tracking_ml_eval.json")
    col = load("collusion_extended_eval.json")
    net = load("cheating_network_extended.json")

    lines = ["### 4.1 YOLOv8n (4 lớp hành vi)", "",
             f"- mAP@50 **{yolo['overall']['map50']}**, mAP@50-95 **{yolo['overall']['map50_95']}**, "
             f"Precision {yolo['overall']['precision']}, Recall {yolo['overall']['recall']} "
             "(tập val chỉ 13 ảnh sau khử trùng — kết quả mang tính tham khảo).",
             "- Theo lớp: " + "; ".join(
                 f"{name}: P={m['precision']}, R={m['recall']}, F1={m['f1']}, AP50={m['ap50']}"
                 for name, m in yolo["per_class"].items()) + ".",
             "- Độ trễ 20 frame warmup + 100 frame đo: " + "; ".join(
                 f"{d['device']} mean {d['mean_ms']} ms/frame, P95 {d['p95_ms']} ms, {d['fps']} FPS"
                 for d in yolo["latency"] if "mean_ms" in d) + ".",
             f"- Kích thước mô hình: best.pt {yolo['weights']['best_pt_mb']} MB, "
             f"best.onnx {yolo['weights']['best_onnx_mb']} MB.", "",
             "### 4.2 Phân loại hành vi (5 lớp)", "",
             "| Backbone | Accuracy | Macro-F1 | Weighted-F1 | Epoch chạy |",
             "|---|---:|---:|---:|---:|"]
    for name, m in clf["models"].items():
        lines.append(f"| {name} ({m['pretrained']}) | {m['accuracy']} | {m['macro_f1']} | "
                     f"{m['weighted_f1']} | {m['epochs_run']} |")
    lines += ["", f"- Model tốt nhất theo Macro-F1: **{clf['best_model']}**.",
              "- Latency: " + "; ".join(
                  f"{d['device']} mean {d['mean_ms']} ms/frame, P95 {d['p95_ms']} ms, {d['fps']} FPS"
                  for d in clf["models"][clf["best_model"]]["latency"]) + ".",
              f"- Dung lượng weight: {clf['models'][clf['best_model']]['weights_mb']} MB.", "",
              "### 4.3 MediaPipe FaceMesh + solvePnP thật trên HPE-360", "",
              f"- Mẫu: {hpe['overall']['sampled']} ảnh, phát hiện mặt {hpe['overall']['detected']} "
              f"({hpe['overall']['face_detection_rate'] * 100:.1f}%).",
              "- Theo dải góc: " + "; ".join(
                  f"{b}: detection {v['face_detection_rate'] * 100:.1f}%"
                  for b, v in hpe["bins"].items()) + ".",
              f"- MAE tổng: yaw {hpe['overall']['mae_deg']['yaw']}°, "
              f"pitch {hpe['overall']['mae_deg']['pitch']}°, roll {hpe['overall']['mae_deg']['roll']}°. "
              "Pitch/roll lớn cho thấy quy ước góc của HPE-360 khác với solvePnP production; "
              "không nên dùng MAE này làm độ chính xác triển khai.",
              "- Góc quay lớn làm giảm rõ tỷ lệ phát hiện mặt (từ ~92% ở 0–15° xuống ~65% ở >30°) "
              "và tăng MAE yaw; đây là điểm cần debounce/ngưỡng trong proctoring.", "",
              "### 4.4 Eye tracking — GroupKFold 5 folds", "",
              f"- {eye['files']} file CSV, {eye['windows']} cửa sổ đặc trưng (window {eye['window_rows']} dòng); "
              "group = tên file CSV, không chia theo dòng.",
              "| Mô hình | ROC-AUC (mean±std) | PR-AUC | F1 | Accuracy |",
              "|---|---:|---:|---:|---:|"]
    for name, m in eye["models"].items():
        lines.append(f"| {name} | {m['roc_auc']['mean']}±{m['roc_auc']['std']} | "
                     f"{m['pr_auc']['mean']} | {m['f1']['mean']} | {m['accuracy']['mean']} |")
    lines += ["", f"- Baseline cũ ROC-AUC **{eye['baseline_phase3_auc']}**; "
                  "Top-15 feature importance được lưu trong JSON.",
              "", "### 4.5 Collusion & mạng lưới gian lận", "",
              "| Phương pháp | ROC-AUC [CI95] | PR-AUC | P@12 | R@12 | F1@12 |",
              "|---|---:|---:|---:|---:|---:|"]
    for name, m in col["methods"].items():
        ci = m["roc_auc_ci95"]
        lines.append(f"| {name} | {m['roc_auc']} [{ci[0]}, {ci[1]}] | {m['pr_auc']} | "
                     f"{m['precision_at_12']} | {m['recall_at_12']} | {m['f1_at_12']} |")
    lines += ["", f"- Mạng: {net['nodes']} node, {net['edges']} cạnh, "
                  f"modularity {net['modularity']}; top risk S"
                  + ", S".join(item["student_id"][1:] for item in net["top10_risk"][:5]) + ".",
              ""]
    return "\n".join(lines)


def main() -> None:
    text = SUMMARY.read_text(encoding="utf-8")
    if PLACEHOLDER not in text:
        raise SystemExit("placeholder not found")
    SUMMARY.write_text(text.replace(PLACEHOLDER, results_section()), encoding="utf-8")
    print("Summary results filled")


if __name__ == "__main__":
    main()
