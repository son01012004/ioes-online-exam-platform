#!/usr/bin/env python3
"""Train and compare MobileNetV3-Small vs ResNet18 on labeled exam actions."""

from __future__ import annotations

import json
import random
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from sklearn.metrics import (accuracy_score, classification_report, confusion_matrix,
                            f1_score, precision_score, recall_score)
from torch.utils.data import DataLoader
from torchvision import datasets, models, transforms

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data/processed/phase5/classifier"
WEIGHT_DIR = ROOT / "artifacts/phase5/weights"
OUT = ROOT / "docs/report_pack/06_Datasets_and_Benchmarks/classifier_training_eval.json"
CLASSES = ["cheating", "giving code", "giving object", "looking friend", "normal act"]
DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")
SEED = 42


def set_seed(seed: int = SEED) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)


def make_model(name: str) -> tuple[nn.Module, str]:
    if name == "mobilenet_v3_small":
        try:
            weights = models.MobileNet_V3_Small_Weights.IMAGENET1K_V1
            model = models.mobilenet_v3_small(weights=weights)
            pretrained = "IMAGENET1K_V1"
        except Exception:
            model = models.mobilenet_v3_small(weights=None)
            pretrained = "random (download failed)"
        model.classifier[3] = nn.Linear(model.classifier[3].in_features, len(CLASSES))
    elif name == "resnet18":
        try:
            weights = models.ResNet18_Weights.IMAGENET1K_V1
            model = models.resnet18(weights=weights)
            pretrained = "IMAGENET1K_V1"
        except Exception:
            model = models.resnet18(weights=None)
            pretrained = "random (download failed)"
        model.fc = nn.Linear(model.fc.in_features, len(CLASSES))
    else:
        raise ValueError(name)
    return model.to(DEVICE), pretrained


def evaluate(model, loader, class_weights) -> dict:
    model.eval()
    y_true, y_pred = [], []
    with torch.no_grad():
        for images, labels in loader:
            outputs = model(images.to(DEVICE))
            preds = outputs.argmax(1).cpu().numpy()
            y_pred.extend(preds.tolist())
            y_true.extend(labels.numpy().tolist())
    report = classification_report(y_true, y_pred, labels=range(len(CLASSES)),
                                   output_dict=True, zero_division=0)
    return {
        "accuracy": round(accuracy_score(y_true, y_pred), 4),
        "macro_f1": round(f1_score(y_true, y_pred, average="macro", zero_division=0), 4),
        "weighted_f1": round(f1_score(y_true, y_pred, average="weighted", zero_division=0), 4),
        "per_class": {
            name: {
                "precision": round(report[str(i)]["precision"], 4),
                "recall": round(report[str(i)]["recall"], 4),
                "f1": round(report[str(i)]["f1-score"], 4),
                "support": int(report[str(i)]["support"]),
            } for i, name in enumerate(CLASSES)
        },
        "confusion_matrix": confusion_matrix(y_true, y_pred, labels=range(len(CLASSES))).tolist(),
        "y_true": y_true, "y_pred": y_pred,
    }


def latency(model, sample_paths, device: torch.device) -> dict:
    model.to(device)
    preprocess = transforms.Compose([
        transforms.Resize((224, 224)), transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])
    images = torch.stack([preprocess(datasets.folder.default_loader(p)) for p in sample_paths[:100]])
    times = []
    with torch.no_grad():
        for i in range(120):
            x = images[i % len(images):i % len(images) + 1].to(device)
            if device.type == "cuda":
                torch.cuda.synchronize()
            t0 = time.perf_counter()
            model(x)
            if device.type == "cuda":
                torch.cuda.synchronize()
            elapsed = (time.perf_counter() - t0) * 1000
            if i >= 20:
                times.append(elapsed)
    times.sort()
    n = len(times)
    return {
        "device": str(device), "warmup_frames": 20, "measured_frames": n,
        "mean_ms": round(sum(times) / n, 2),
        "p95_ms": round(times[int(n * 0.95)], 2),
        "fps": round(1000 / (sum(times) / n), 2),
    }


def train_one(name: str, train_counts: dict) -> tuple[dict, nn.Module]:
    set_seed()
    preprocess = {
        "train": transforms.Compose([
            transforms.RandomResizedCrop(224), transforms.RandomHorizontalFlip(),
            transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ]),
        "val": transforms.Compose([
            transforms.Resize(256), transforms.CenterCrop(224), transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ]),
    }
    preprocess["test"] = preprocess["val"]
    datasets_dict = {part: datasets.ImageFolder(str(DATA / part), preprocess[part])
                     for part in ("train", "val", "test")}
    loaders = {part: DataLoader(ds, batch_size=8, shuffle=(part == "train"),
                                num_workers=2, pin_memory=(DEVICE.type == "cuda"))
               for part, ds in datasets_dict.items()}
    total = sum(train_counts.values())
    weights = torch.tensor([total / (len(CLASSES) * max(1, train_counts.get(c, 1))) for c in CLASSES],
                           dtype=torch.float32, device=DEVICE)
    model, pretrained = make_model(name)
    criterion = nn.CrossEntropyLoss(weight=weights)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-4, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=20)
    best_f1, best_state, patience = -1.0, None, 0
    history = []
    for epoch in range(20):
        model.train()
        running = 0.0
        for images, labels in loaders["train"]:
            images, labels = images.to(DEVICE), labels.to(DEVICE)
            optimizer.zero_grad(set_to_none=True)
            loss = criterion(model(images), labels)
            loss.backward()
            optimizer.step()
            running += loss.item() * len(labels)
        scheduler.step()
        val = evaluate(model, loaders["val"], weights)
        history.append({"epoch": epoch + 1, "loss": round(running / len(datasets_dict["train"]), 4),
                        "val_f1": val["macro_f1"]})
        if val["macro_f1"] > best_f1:
            best_f1, best_state, patience = val["macro_f1"], model.state_dict().copy(), 0
        else:
            patience += 1
            if patience >= 5:
                break
    model.load_state_dict(best_state)
    torch.save(best_state, WEIGHT_DIR / f"classifier_{name}.pth")
    test = evaluate(model, loaders["test"], weights)
    test.pop("y_true"); test.pop("y_pred")
    samples = [p for cls in CLASSES[:3] for p in sorted((DATA / "test" / cls).glob("*"))[:3]]
    lats = [latency(model, samples, torch.device("cpu"))]
    if torch.cuda.is_available():
        lats.append(latency(model, samples, torch.device("cuda")))
    return {
        "pretrained": pretrained, "epochs_run": len(history), "history": history,
        "val_macro_f1": round(best_f1, 4), **test, "latency": lats,
        "weights": str((WEIGHT_DIR / f"classifier_{name}.pth").relative_to(ROOT)),
        "weights_mb": round((WEIGHT_DIR / f"classifier_{name}.pth").stat().st_size / 1024**2, 2),
    }, model


def main() -> None:
    WEIGHT_DIR.mkdir(parents=True, exist_ok=True)
    stats = json.loads((ROOT / "docs/report_pack/06_Datasets_and_Benchmarks/classifier_dataset_stats.json").read_text(encoding="utf-8"))
    counts = stats["after_split_counts"]["train"]
    result = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "seed": SEED, "imgsz": 224, "batch": 8, "epochs": 20,
        "optimizer": "AdamW", "scheduler": "cosine", "early_stopping_patience": 5,
        "class_weights": True, "device": str(DEVICE), "models": {},
    }
    for name in ("mobilenet_v3_small", "resnet18"):
        print(f"[TRAIN] {name}", flush=True)
        metrics, _ = train_one(name, counts)
        result["models"][name] = metrics
        OUT.parent.mkdir(parents=True, exist_ok=True)
        OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    best = max(result["models"], key=lambda k: result["models"][k]["macro_f1"])
    result["best_model"] = best
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: {kk: v[kk] for kk in ("accuracy", "macro_f1", "weighted_f1")}
                      for k, v in result["models"].items()}, indent=2))


if __name__ == "__main__":
    main()
