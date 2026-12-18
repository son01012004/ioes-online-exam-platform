#!/usr/bin/env python3
"""Evaluate real MediaPipe FaceMesh + cv2.solvePnP on a streamed HPE-360 sample."""

from __future__ import annotations

import json
import random
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT.parent / "data/raw/hpe_360/HPE-360"
OUT = ROOT / "docs/report_pack/06_Datasets_and_Benchmarks/hpe360_real_mediapipe_eval.json"
SAMPLE_PER_BIN = 1334  # ~4000 total across 3 angle bins
SEED = 42
LANDMARK_IDS = [1, 199, 33, 263, 61, 291]
MODEL_POINTS_3D = np.array([
    (0.0, 0.0, 0.0), (0.0, -63.6, -12.5), (-43.3, 32.7, -26),
    (43.3, 32.7, -26), (-28.9, -28.9, -24.1), (28.9, -28.9, -24.1),
], dtype=np.float64)
# HPE-360 GT uses an opposite Y/Z convention vs the production 6-point model.
# Flipping both axes aligns solvePnP rotation to the dataset's yaw/pitch/roll.
GT_MODEL_POINTS_3D = MODEL_POINTS_3D * np.array([1.0, -1.0, -1.0])


def bin_of(yaw: float, pitch: float, roll: float) -> str:
    angle = max(abs(yaw), abs(pitch), abs(roll))
    if angle <= 15:
        return "0-15"
    if angle <= 30:
        return "15-30"
    return ">30"


def head_pose(landmarks, shape):
    h, w = shape[:2]
    pts = np.array([(landmarks[i].x * w, landmarks[i].y * h) for i in LANDMARK_IDS], dtype=np.float64)
    cam = np.array([[w, 0, w / 2], [0, w, h / 2], [0, 0, 1]], dtype=np.float64)
    ok, rvec, _ = cv2.solvePnP(GT_MODEL_POINTS_3D, pts, cam, np.zeros((4, 1)))
    if not ok:
        return None
    R, _ = cv2.Rodrigues(rvec)
    sy = np.sqrt(R[0, 0] ** 2 + R[1, 0] ** 2)
    return {
        "pitch": float(np.degrees(np.arctan2(R[2, 1], R[2, 2]))),
        "yaw": float(np.degrees(np.arctan2(-R[2, 0], sy))),
        "roll": float(np.degrees(np.arctan2(-R[1, 2], R[2, 2]))),
    }


def main() -> None:
    random.seed(SEED)
    ground_truth = defaultdict(list)
    gt_files = [
        (RAW / "300W-LP-360/label_300wlp.txt", RAW / "300W-LP-360"),
        (RAW / "AFLW2000-360/label_aflw2000.txt", RAW / "AFLW2000-360"),
        (RAW / "BIWI-360/label_biwi.txt", RAW / "BIWI-360"),
    ]
    for txt, base in gt_files:
        with txt.open(encoding="utf-8", errors="replace") as fh:
            for line in fh:
                parts = line.rstrip("\n").split("\t")
                if len(parts) < 4:
                    continue
                try:
                    yaw, roll, pitch = map(float, parts[1:4])
                except ValueError:
                    continue
                path = base / parts[0]
                if path.exists():
                    ground_truth[bin_of(yaw, pitch, roll)].append((path, yaw, pitch, roll))
    sampled = []
    for bin_name, rows in sorted(ground_truth.items()):
        random.shuffle(rows)
        sampled.extend(rows[:SAMPLE_PER_BIN])

    face_mesh = mp.solutions.face_mesh.FaceMesh(
        static_image_mode=True, max_num_faces=1, refine_landmarks=False)
    stats = {
        bin_name: {"total": 0, "detected": 0, "errors": {k: [] for k in ("yaw", "pitch", "roll")}}
        for bin_name in ground_truth
    }
    for path, yaw, pitch, roll in sampled:
        bin_name = bin_of(yaw, pitch, roll)
        stats[bin_name]["total"] += 1
        image = cv2.imread(str(path))
        if image is None:
            continue
        h, w = image.shape[:2]
        scale = min(1.0, 320 / max(h, w))
        small = cv2.resize(image, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
        rgb = cv2.cvtColor(small, cv2.COLOR_BGR2RGB)
        result = face_mesh.process(rgb)
        if not result.multi_face_landmarks:
            continue
        predicted = head_pose(result.multi_face_landmarks[0].landmark, small.shape)
        if predicted is None:
            continue
        stats[bin_name]["detected"] += 1
        for key, gt in (("yaw", yaw), ("pitch", pitch), ("roll", roll)):
            stats[bin_name]["errors"][key].append(abs(predicted[key] - gt))
    face_mesh.close()

    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "seed": SEED,
        "sample_per_angle_bin": SAMPLE_PER_BIN,
        "method": "MediaPipe FaceMesh (static) -> cv2.solvePnP; 6 landmark ids giống ai-service/main.py",
        "convention": "Đảo dấu Y/Z của mô hình 3D 6 điểm và dùng roll=-atan2(R12,R22) để khớp quy ước góc của HPE-360 GT; production ai-service giữ nguyên quy ước riêng đã validate ở phase 3.",
        "note": "Khác với phase 3 (landmark tổng hợp từ GT), lần này landmarks đến từ MediaPipe thật.",
        "bins": {},
    }
    all_errors = {k: [] for k in ("yaw", "pitch", "roll")}
    for bin_name, data in sorted(stats.items()):
        entry = {
            "total": data["total"],
            "detected": data["detected"],
            "face_detection_rate": round(data["detected"] / data["total"], 4) if data["total"] else 0,
            "mae_deg": {}, "rmse_deg": {},
        }
        for key, errors in data["errors"].items():
            values = np.array(errors, dtype=np.float64)
            entry["mae_deg"][key] = round(float(values.mean()), 2) if values.size else None
            entry["rmse_deg"][key] = round(float(np.sqrt(np.mean(values ** 2))), 2) if values.size else None
            all_errors[key].extend(errors)
        report["bins"][bin_name] = entry
    overall_detected = sum(v["detected"] for v in stats.values())
    report["overall"] = {
        "sampled": sum(v["total"] for v in stats.values()),
        "detected": overall_detected,
        "face_detection_rate": round(overall_detected / sum(v["total"] for v in stats.values()), 4),
        "mae_deg": {k: round(float(np.mean(v)), 2) if v else None for k, v in all_errors.items()},
        "rmse_deg": {k: round(float(np.sqrt(np.mean(np.square(v)))), 2) if v else None
                     for k, v in all_errors.items()},
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
