#!/usr/bin/env python3
"""GroupKFold evaluation on eye-tracking CSVs (group = source file/student)."""

from __future__ import annotations

import csv
import json
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (accuracy_score, average_precision_score, confusion_matrix,
                             f1_score, roc_auc_score, roc_curve)
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT.parent / "data/raw/eye_tracking_exam"
OUT = ROOT / "docs/report_pack/06_Datasets_and_Benchmarks/eye_tracking_ml_eval.json"
WINDOW = 45
SEED = 42
BASELINE_AUC = 0.5182


def load_windows():
    features, labels, groups = [], [], []
    for label, sub in enumerate(["cheating", "non_cheating"]):
        for path in sorted((RAW / sub).glob("*.csv")):
            rows = []
            with path.open(encoding="utf-8-sig", errors="replace") as fh:
                for row in csv.DictReader(fh):
                    try:
                        x, y = float(row["Gaze X"]), float(row["Gaze Y"])
                        t = float(row["ET_TimeSignal"])
                    except (ValueError, KeyError, TypeError):
                        continue
                    rows.append((x, y, t))
            for start in range(0, len(rows) - WINDOW + 1, WINDOW):
                chunk = np.array(rows[start:start + WINDOW], dtype=np.float64)
                x, y, t = chunk[:, 0], chunk[:, 1], chunk[:, 2]
                dx = np.diff(x) / np.maximum(np.diff(t), 1e-6)
                dy = np.diff(y) / np.maximum(np.diff(t), 1e-6)
                off = np.mean((x < 0) | (x > 1920) | (y < 0) | (y > 1080))
                eccentric = np.mean((np.abs(x - 960) / 960 > 0.85) | (np.abs(y - 540) / 540 > 0.85))
                features.append([
                    x.mean(), x.std(), x.min(), x.max(), float(__import__('scipy.stats', fromlist=['skew']).skew(x)),
                    y.mean(), y.std(), y.min(), y.max(), float(__import__('scipy.stats', fromlist=['skew']).skew(y)),
                    dx.mean(), dx.std(), dy.mean(), dy.std(), np.abs(dx).mean(), np.abs(dy).mean(),
                    off, eccentric,
                ])
                labels.append(label)
                groups.append(path.name)
    return np.array(features), np.array(labels), np.array(groups)


def models():
    return {
        "LogisticRegression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000, random_state=SEED)),
        "RandomForest": RandomForestClassifier(n_estimators=200, max_depth=8, random_state=SEED, n_jobs=2),
        "HistGradientBoosting(LightGBM fallback)": HistGradientBoostingClassifier(max_iter=150, random_state=SEED),
    }


def main():
    X, y, groups = load_windows()
    names = ["mean_x", "std_x", "min_x", "max_x", "skew_x", "mean_y", "std_y", "min_y", "max_y",
             "skew_y", "mean_dxdt", "std_dxdt", "mean_dydt", "std_dydt", "abs_dxdt", "abs_dydt",
             "offscreen_ratio", "eccentric_ratio"]
    gkf = GroupKFold(n_splits=5)
    result = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "seed": SEED,
        "grouping": "GroupKFold(5) theo file CSV/thí sinh — không chia ngẫu nhiên theo dòng",
        "window_rows": WINDOW,
        "windows": int(len(y)),
        "files": int(len(set(groups))),
        "baseline_phase3_auc": BASELINE_AUC,
        "models": {},
    }
    for name, factory in models().items():
        metrics = defaultdict(list)
        roc_curves, importances = [], np.zeros(len(names))
        for train_idx, test_idx in gkf.split(X, y, groups):
            model = factory
            model.fit(X[train_idx], y[train_idx])
            probs = model.predict_proba(X[test_idx])[:, 1]
            preds = model.predict(X[test_idx])
            metrics["roc_auc"].append(roc_auc_score(y[test_idx], probs))
            metrics["pr_auc"].append(average_precision_score(y[test_idx], probs))
            metrics["f1"].append(f1_score(y[test_idx], preds, zero_division=0))
            metrics["accuracy"].append(accuracy_score(y[test_idx], preds))
            fpr, tpr, _ = roc_curve(y[test_idx], probs)
            roc_curves.append(np.interp(np.linspace(0, 1, 100), fpr, tpr).tolist())
            if hasattr(model, "feature_importances_"):
                importances += model.feature_importances_ / 5
            elif hasattr(model, "steps"):
                importances += np.abs(model.steps[-1][1].coef_[0]) / 5
        entry = {
            k: {"mean": round(float(np.mean(v)), 4), "std": round(float(np.std(v)), 4)}
            for k, v in metrics.items()
        }
        entry["roc_curves"] = roc_curves
        entry["top15_features"] = [
            {"feature": names[i], "importance": round(float(importances[i]), 5)}
            for i in np.argsort(importances)[-15:][::-1]
        ]
        result["models"][name] = entry
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: {kk: vv for kk, vv in v.items() if kk != 'roc_curves' and kk != 'top15_features'}
                      for k, v in result["models"].items()}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
