#!/usr/bin/env python3
"""Fine-tune YOLOv8n on the leakage-free exam-cheating detection set."""

from __future__ import annotations

import json
import os
import shutil
import time
from datetime import datetime, timezone
from pathlib import Path

import torch
from ultralytics import YOLO

ROOT = Path(__file__).resolve().parents[2]
BASE_WEIGHTS = ROOT / "services/proctoring-service/ai-service/yolov8n.pt"
DATA = ROOT / "data/processed/phase5/yolo/data.yaml"
RUN_DIR = ROOT / "artifacts/phase5/yolo"
WEIGHT_DIR = ROOT / "artifacts/phase5/weights"
OUT = ROOT / "docs/report_pack/06_Datasets_and_Benchmarks/yolo_training_eval.json"


def latency_ms(model, image_paths, device: str) -> dict:
    model.to(device)
    times = []
    for i in range(120):
        image = str(image_paths[i % len(image_paths)])
        if device == "cuda":
            torch.cuda.synchronize()
        t0 = time.perf_counter()
        model.predict(image, imgsz=640, device=device, verbose=False)
        if device == "cuda":
            torch.cuda.synchronize()
        elapsed = (time.perf_counter() - t0) * 1000
        if i >= 20:
            times.append(elapsed)
    times.sort()
    n = len(times)
    return {
        "device": device,
        "warmup_frames": 20,
        "measured_frames": n,
        "mean_ms": round(sum(times) / n, 2),
        "median_ms": round(times[n // 2], 2),
        "p95_ms": round(times[int(n * 0.95)], 2),
        "fps": round(1000 / (sum(times) / n), 2),
    }


def main() -> None:
    RUN_DIR.mkdir(parents=True, exist_ok=True)
    WEIGHT_DIR.mkdir(parents=True, exist_ok=True)
    import os
    device = 0 if torch.cuda.is_available() else "cpu"
    epochs = int(os.getenv("PHASE5_YOLO_EPOCHS", "50"))
    last = RUN_DIR / "yolov8n_exam/weights/last.pt"
    resume = os.getenv("PHASE5_YOLO_RESUME") == "1" and last.exists()
    best = RUN_DIR / "yolov8n_exam/weights/best.pt"
    if os.getenv("PHASE5_YOLO_FINAL") == "1":
        model = YOLO(str(best))
    else:
        model = YOLO(str(last) if resume else str(BASE_WEIGHTS))
        model.train(
                data=str(DATA), epochs=epochs, batch=8, imgsz=640, patience=15,
                seed=42, device=device, workers=2, amp=True, project=str(RUN_DIR),
                name="yolov8n_exam", exist_ok=True, verbose=False, resume=resume,
                hsv_h=0.0, hsv_s=0.0, hsv_v=0.0, degrees=0.0, translate=0.0, scale=0.0,
                fliplr=0.0, flipud=0.0, mosaic=0.0, mixup=0.0, copy_paste=0.0,
        )
        print(f"CHUNK_DONE epochs={epochs} resume={resume}; skip final metrics")
        return
    metrics = model.val(data=str(DATA), imgsz=640, batch=8, device=device, verbose=False)
    shutil.copy2(best, WEIGHT_DIR / "yolo_best.pt")
    onnx_path = WEIGHT_DIR / "yolo_best.onnx"
    try:
        export = YOLO(str(best)).export(format="onnx", imgsz=640, simplify=False, verbose=False)
        shutil.copy2(export, onnx_path)
        onnx_size_mb = round(onnx_path.stat().st_size / 1024**2, 2)
    except Exception as exc:
        onnx_size_mb = None
        (WEIGHT_DIR / "onnx_export_error.txt").write_text(f"{type(exc).__name__}: {exc}", encoding="utf-8")

    names = model.names
    box = metrics.box
    per_class = {}
    for idx, name in names.items():
        p = float(box.p[idx]) if box.p is not None else 0.0
        r = float(box.r[idx]) if box.r is not None else 0.0
        f1 = 2 * p * r / (p + r) if p + r else 0.0
        per_class[name] = {
            "precision": round(p, 4), "recall": round(r, 4), "f1": round(f1, 4),
            "ap50": round(float(box.ap50[idx]), 4), "ap50_95": round(float(box.ap[idx]), 4),
        }
    images = sorted((ROOT / "data/processed/phase5/yolo/images/val").glob("*.jpg"))
    result = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "seed": 42,
        "model": "YOLOv8n",
        "source_weights": str(BASE_WEIGHTS.relative_to(ROOT)),
        "training": {
            "epochs": 50, "batch": 8, "imgsz": 640, "patience": 15,
            "workers": 2, "amp": True, "device": str(device),
            "augmentation": "disabled (no augmentation: tiny deduplicated dataset)",
            "unique_images": 69, "train_images": 56, "val_images": 13,
        },
        "overall": {
            "map50": round(float(box.map50), 4),
            "map50_95": round(float(box.map), 4),
            "precision": round(float(box.mp), 4),
            "recall": round(float(box.mr), 4),
        },
        "per_class": per_class,
        "confusion_matrix": (
            getattr(getattr(box, "confusion_matrix", None), "matrix",
                    getattr(getattr(metrics, "confusion_matrix", None), "matrix", None)).tolist()
            if getattr(getattr(box, "confusion_matrix", None), "matrix", None) is not None
            or getattr(getattr(metrics, "confusion_matrix", None), "matrix", None) is not None
            else None
        ),
        "latency": [],
        "weights": {
            "best_pt": str((WEIGHT_DIR / "yolo_best.pt").relative_to(ROOT)),
            "best_pt_mb": round((WEIGHT_DIR / "yolo_best.pt").stat().st_size / 1024**2, 2),
            "best_onnx_mb": onnx_size_mb,
        },
    }
    for dev in (["cpu", "cuda"] if torch.cuda.is_available() else ["cpu"]):
        try:
            result["latency"].append(latency_ms(YOLO(str(best)), images, dev))
        except Exception as exc:
            result["latency"].append({"device": dev, "error": f"{type(exc).__name__}: {exc}"})
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "overall": result["overall"], "per_class": result["per_class"],
        "latency": result["latency"], "weights": result["weights"],
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
