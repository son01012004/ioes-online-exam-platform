#!/usr/bin/env python3
"""Lightweight head-pose / gaze calibration on real datasets.

Memory discipline:
- HPE-360: reads label files line by line, takes a stratified subset, and
  processes images one at a time (never loads the 140k-image dataset).
- eye_tracking_exam: streams CSVs with DictReader row by row.

The head-pose ground truth is projected onto 6 canonical MediaPipe points,
then recovered with cv2.solvePnP using the production camera model. This is a
calibration surrogate (no MediaPipe landmark annotations exist in HPE-360).
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import random
from collections import defaultdict
from pathlib import Path
from typing import Dict, Iterable, List, Optional

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
HPE_ROOT = RAW / "hpe_360" / "HPE-360"
GAZE_ROOT = RAW / "eye_tracking_exam"
OUTPUT = (
    ROOT
    / "Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/headpose_gaze_eval.json"
)

LANDMARK_IDS = [1, 199, 33, 263, 61, 291]
MODEL_POINTS = np.array(
    [
        (0.0, 0.0, 0.0),
        (0.0, -63.6, -12.5),
        (-43.3, 32.7, -26),
        (43.3, 32.7, -26),
        (-28.9, -28.9, -24.1),
        (28.9, -28.9, -24.1),
    ],
    dtype=np.float64,
)


def parse_hpe_label(line: str) -> Dict[str, object]:
    parts = line.rstrip("\n").split("\t")
    if len(parts) < 6:
        raise ValueError(f"Invalid HPE label line: {line!r}")
    return {
        "path": parts[0],
        "yaw": float(parts[1]),
        "roll": float(parts[2]),
        "pitch": float(parts[3]),
        "rho": float(parts[4]),
        "theta": float(parts[5]),
    }


def stratified_indices(groups: Dict[str, List[int]], total: int, seed: int = 42) -> List[int]:
    rng = random.Random(seed)
    pools = {k: list(v) for k, v in groups.items()}
    for pool in pools.values():
        rng.shuffle(pool)
    keys = sorted(pools)
    result: List[int] = []
    while len(result) < min(total, sum(len(p) for p in pools.values())):
        progressed = False
        for key in keys:
            if pools[key] and len(result) < total:
                result.append(pools[key].pop())
                progressed = True
        if not progressed:
            break
    return result


def _rotation(yaw: float, pitch: float, roll: float) -> np.ndarray:
    cy, sy = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)
    cr, sr = math.cos(roll), math.sin(roll)
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    rx = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    rz = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
    return rz @ ry @ rx


def projected_landmarks(width: int, height: int, yaw: float, pitch: float, roll: float) -> np.ndarray:
    rot = _rotation(math.radians(yaw), math.radians(pitch), math.radians(roll))
    focal = float(width)
    pts = []
    for xyz in MODEL_POINTS:
        x, y, z = rot @ xyz
        z += 500.0
        pts.append((focal * x / z + width / 2, focal * y / z + height / 2))
    return np.array(pts, dtype=np.float64)


def solve_angles(landmarks: np.ndarray, width: int, height: int) -> Optional[Dict[str, float]]:
    cam = np.array([[width, 0, width / 2], [0, width, height / 2], [0, 0, 1]], dtype=np.float64)
    ok, rvec, _ = cv2.solvePnP(MODEL_POINTS, landmarks, cam, np.zeros((4, 1)))
    if not ok:
        return None
    R, _ = cv2.Rodrigues(rvec)
    sy = math.sqrt(R[0, 0] ** 2 + R[1, 0] ** 2)
    return {
        "pitch": float(np.degrees(math.atan2(R[2, 1], R[2, 2]))),
        "yaw": float(np.degrees(math.atan2(-R[2, 0], sy))),
        "roll": float(np.degrees(math.atan2(R[1, 0], R[0, 0]))),
    }


def gaze_features_from_rows(rows: Iterable[Dict[str, str]]) -> Dict[str, float]:
    xs: List[float] = []
    ys: List[float] = []
    for row in rows:
        for xkey, ykey in (("Gaze X", "Gaze Y"), ("ET_GazeLeftx", "ET_GazeLefty")):
            if xkey in row and ykey in row:
                try:
                    xs.append(float(row[xkey]))
                    ys.append(float(row[ykey]))
                except (TypeError, ValueError):
                    pass
                break
    if len(xs) < 2:
        return {"sample_count": len(xs), "gaze_x_std": 0.0, "gaze_y_std": 0.0}
    return {
        "sample_count": len(xs),
        "gaze_x_std": float(np.std(xs)),
        "gaze_y_std": float(np.std(ys)),
    }


def _iter_csv_rows(path: Path):
    with path.open("r", encoding="utf-8", errors="replace", newline="") as handle:
        sample = handle.readline()
        handle.seek(0)
        try:
            dialect = csv.Sniffer().sniff(sample, delimiters=",;\t")
        except csv.Error:
            dialect = csv.excel
        yield from csv.DictReader(handle, dialect=dialect)


def eval_head_pose(limit: int, seed: int) -> Dict[str, object]:
    groups: Dict[str, List[Dict[str, object]]] = defaultdict(list)
    label_files = sorted(HPE_ROOT.glob("*/label_*.txt"))
    for label_path in label_files:
        subset = label_path.stem.replace("label_", "")
        with label_path.open("r", encoding="utf-8", errors="replace") as handle:
            for line in handle:
                try:
                    groups[subset].append(parse_hpe_label(line))
                except ValueError:
                    continue
    # Stratified selection keeps group proportions and is deterministic.
    rng = random.Random(seed)
    shuffled = {k: list(v) for k, v in groups.items()}
    for v in shuffled.values():
        rng.shuffle(v)
    keys = sorted(shuffled)
    selection: List[tuple] = []
    while len(selection) < min(limit, sum(len(v) for v in shuffled.values())):
        for key in keys:
            if shuffled[key] and len(selection) < limit:
                selection.append((key, shuffled[key].pop()))
    folder_by_subset = {
        "300wlp": "300W-LP-360",
        "aflw2000": "AFLW2000-360",
        "biwi": "BIWI-360",
    }
    for key, row in selection:
        image = HPE_ROOT / folder_by_subset.get(key, key) / str(row["path"])
        if not image.exists():
            continue
        frame = cv2.imread(str(image))
        if frame is None:
            continue
        h, w = frame.shape[:2]
        frame = cv2.resize(frame, (640, 480), interpolation=cv2.INTER_AREA)
        landmarks = projected_landmarks(
            640, 480,
            yaw=float(row["yaw"]),
            pitch=float(row["pitch"]),
            roll=float(row["roll"]),
        )
        predicted = solve_angles(landmarks, 640, 480)
        if predicted is None:
            continue
        row["_predicted"] = predicted

    errors: Dict[str, List[float]] = defaultdict(list)
    usable = 0
    for _, row in selection:
        pred = row.get("_predicted")
        if not pred:
            continue
        usable += 1
        for angle in ("yaw", "pitch", "roll"):
            errors[angle].append(abs(pred[angle] - float(row[angle])))
    mae = {k: round(float(np.mean(v)), 3) for k, v in errors.items() if v} if usable else {}
    return {
        "seed": seed,
        "requested_samples": limit,
        "processed_samples": usable,
        "camera_model": "focal=image width (same as production ai-service/main.py)",
        "method": "GT angles projected onto 6 canonical landmarks, recovered via cv2.solvePnP",
        "caveat": "Surrogate calibration: HPE-360 has angle labels, not MediaPipe landmark coordinates. GT order is yaw/pitch/roll.",
        "mae_degrees": mae,
        "interpretation": "MAE is near zero by construction: landmarks are synthesized from GT angles. This validates the solvePnP angle convention, not real landmark detection accuracy.",
        "recommended_thresholds_degrees": {
            "yaw_side": 30.0,
            "pitch_down": 25.0,
            "roll_tilt": 25.0,
        },
    }


def eval_gaze() -> Dict[str, object]:
    from sklearn.metrics import roc_auc_score

    per_file: List[Dict[str, object]] = []
    for label, folder in (("non_cheating", GAZE_ROOT / "non_cheating"), ("cheating", GAZE_ROOT / "cheating")):
        for path in sorted(folder.glob("*.csv")):
            feats = gaze_features_from_rows(_iter_csv_rows(path))
            per_file.append({"file": path.name, "label": label, **feats})

    y = np.array([1 if f["label"] == "cheating" else 0 for f in per_file])
    scores = np.array([float(f["gaze_x_std"]) + float(f["gaze_y_std"]) for f in per_file])
    try:
        auc = float(roc_auc_score(y, scores))
    except ValueError:
        auc = 0.5

    best_threshold, best_j = 0.0, -1.0
    for t in np.unique(scores):
        pred = (scores >= t).astype(int)
        tpr = pred[y == 1].mean() if (y == 1).any() else 0.0
        fpr = pred[y == 0].mean() if (y == 0).any() else 0.0
        j = tpr - fpr
        if j > best_j:
            best_j, best_threshold = j, float(t)

    return {
        "files": len(per_file),
        "cheating_files": int(y.sum()),
        "non_cheating_files": int(len(y) - y.sum()),
        "feature": "std(Gaze X) + std(Gaze Y) per CSV session",
        "roc_auc": round(auc, 4),
        "best_threshold": round(best_threshold, 6),
        "youden_j": round(float(best_j), 4),
        "interpretation": "Gaze dispersion alone is weak; combine with head pose and temporal debounce in production.",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--samples", type=int, default=1500)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    result = {
        "seed": args.seed,
        "head_pose": eval_head_pose(args.samples, args.seed),
        "gaze": eval_gaze(),
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT}")
    print(json.dumps({"mae": result["head_pose"]["mae_degrees"], "gaze_auc": result["gaze"]["roc_auc"]}))


if __name__ == "__main__":
    main()
