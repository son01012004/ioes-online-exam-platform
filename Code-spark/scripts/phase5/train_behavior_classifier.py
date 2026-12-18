#!/usr/bin/env python3
"""Train and compare MobileNetV3-Small vs ResNet18 on exam behavior images.

Anti-leakage: deduplicate images by MD5, then stratified 80/10/10 split with
seed=42. Raw `test/images` has no class labels so it is reported separately.
"""

from __future__ import annotations

import hashlib
import json
import os
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_recall_fscore_support
from sklearn.model_selection import train_test_split
from torch.utils.data import DataLoader, Dataset
from torchvision import transforms
from torchvision.models import (
    MobileNet_V3_Small_Weights, ResNet18_Weights, mobilenet_v3_small, resnet18,
)

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT.parent / "data/raw/exam_cheating_dataset/train"
ART = ROOT / "artifacts/phase5/weights"
OUT = ROOT / "docs/report_pack/06_Datasets_and_Benchmarks/behavior_classifier_eval.json"
CLASSES = sorted(p.name for p in RAW.iterdir() if p.is_dir())
SEED = 42
EPOCHS = int(os.getenv("PHASE5_CLF_EPOCHS", "18"))
BATCH = 16


def md5(path: Path) -> str:
    h = hashlib.md5()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


class ImageFolderList(Dataset):
    def __init__(self, items, transform):
        self.items = items
        self.transform = transform

    def __len__(self):
        return len(self.items)

    def __getitem__(self, idx):
        path, label = self.items[idx]
        with Image.open(path) as im:
            image = self.transform(im.convert("RGB"))
        return image, label


def build_backbone(name: str, n_classes: int):
    if name == "mobilenet_v3_small":
        weights = MobileNet_V3_Small_Weights.IMAGENET1K_V1
        model = mobilenet_v3_small(weights=weights)
        in_features = model.classifier[-1].in_features
        model.classifier[-1] = nn.Linear(in_features, n_classes)
    else:
        weights = ResNet18_Weights.IMAGENET1K_V1
        model = resnet18(weights=weights)
        in_features = model.fc.in_features
        model.fc = nn.Linear(in_features, n_classes)
    return model, weights


def train_one(name, train_items, val_items, test_items, device):
    torch.manual_seed(SEED)
    np.random.seed(SEED)
    model, weights_meta = build_backbone(name, len(CLASSES))
    preprocess = weights_meta.transforms()
    train_ds = ImageFolderList(train_items, preprocess)
    val_ds = ImageFolderList(val_items, preprocess)
    test_ds = ImageFolderList(test_items, preprocess)
    train_loader = DataLoader(train_ds, batch_size=BATCH, shuffle=True, num_workers=2,
                              pin_memory=device == "cuda")
    val_loader = DataLoader(val_ds, batch_size=BATCH, shuffle=False, num_workers=2)
    test_loader = DataLoader(test_ds, batch_size=BATCH, shuffle=False, num_workers=2)
    model.to(device)
    counts = np.array([sum(1 for _, label in train_items if label == i) for i in range(len(CLASSES))])
    class_weights = torch.tensor(1.0 / np.maximum(counts, 1), dtype=torch.float32, device=device)
    criterion = nn.CrossEntropyLoss(weight=class_weights)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-4, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=EPOCHS)
    best_val_f1, best_state, patience = -1.0, None, 0
    epochs_run = 0
    for epoch in range(EPOCHS):
        model.train()
        for images, labels in train_loader:
            images, labels = images.to(device), labels.to(device)
            optimizer.zero_grad(set_to_none=True)
            loss = criterion(model(images), labels)
            loss.backward()
            optimizer.step()
        scheduler.step()
        model.eval()
        preds, labels_all = [], []
        with torch.no_grad():
            for images, labels in val_loader:
                out = model(images.to(device)).argmax(1).cpu().numpy()
                preds.extend(out)
                labels_all.extend(labels.numpy())
        val_f1 = float(f1_score(labels_all, preds, average="macro", zero_division=0))
        epochs_run = epoch + 1
        if val_f1 > best_val_f1:
            best_val_f1, best_state, patience = val_f1, model.state_dict(), 0
        else:
            patience += 1
            if patience >= 5:
                break
    model.load_state_dict(best_state)
    model.eval()
    preds, truths = [], []
    with torch.no_grad():
        for images, labels in test_loader:
            preds.extend(model(images.to(device)).argmax(1).cpu().numpy())
            truths.extend(labels.numpy())
    precision, recall, f1, _ = precision_recall_fscore_support(
        truths, preds, labels=range(len(CLASSES)), zero_division=0)
    state_path = ART / f"behavior_{name}.pt"
    ART.mkdir(parents=True, exist_ok=True)
    torch.save({"state_dict": model.state_dict(), "classes": CLASSES}, state_path)

    latency = []
    for dev in (["cpu", "cuda"] if torch.cuda.is_available() else ["cpu"]):
        model_cpu = model if dev == str(device) else model.to("cpu")
        times = []
        with torch.no_grad():
            for i in range(120):
                image = preprocess(Image.open(test_items[i % len(test_items)][0]).convert("RGB")).unsqueeze(0)
                if dev == "cuda":
                    torch.cuda.synchronize()
                t0 = time.perf_counter()
                model_cpu(image)
                if dev == "cuda":
                    torch.cuda.synchronize()
                if i >= 20:
                    times.append((time.perf_counter() - t0) * 1000)
        if dev == "cuda":
            model.to("cuda")
        latency.append({"device": dev, "mean_ms": round(float(np.mean(times)), 2),
                        "fps": round(1000 / float(np.mean(times)), 2), "frames": len(times)})
    return {
        "backbone": name,
        "pretrained": True,
        "epochs_run": epochs_run,
        "batch": BATCH,
        "imgsz": 224,
        "optimizer": "AdamW + cosine LR + class weights",
        "early_stopping_patience": 5,
        "best_val_macro_f1": round(best_val_f1, 4),
        "test_accuracy": round(float(accuracy_score(truths, preds)), 4),
        "test_macro_f1": round(float(f1_score(truths, preds, average="macro", zero_division=0)), 4),
        "test_weighted_f1": round(float(f1_score(truths, preds, average="weighted", zero_division=0)), 4),
        "per_class": {CLASSES[i]: {"precision": round(float(precision[i]), 4),
                                   "recall": round(float(recall[i]), 4),
                                   "f1": round(float(f1[i]), 4)} for i in range(len(CLASSES))},
        "confusion_matrix": confusion_matrix(truths, preds, labels=range(len(CLASSES))).tolist(),
        "latency": latency,
        "weights_path": str(state_path.relative_to(ROOT)),
        "weights_mb": round(state_path.stat().st_size / 1024**2, 2),
    }


def main() -> None:
    device = "cuda" if torch.cuda.is_available() else "cpu"
    seen, items_by_class = set(), {name: [] for name in CLASSES}
    duplicates = 0
    for class_idx, name in enumerate(CLASSES):
        for path in sorted((RAW / name).glob("*")):
            if path.suffix.lower() not in {".jpg", ".jpeg", ".png"}:
                continue
            digest = md5(path)
            if digest in seen:
                duplicates += 1
                continue
            seen.add(digest)
            items_by_class[name].append((path, class_idx))
    name_to_idx = {name: i for i, name in enumerate(CLASSES)}
    train_items, temp_items = [], []
    for name, items in items_by_class.items():
        a, b = train_test_split(items, test_size=0.2, random_state=SEED,
                                stratify=[name_to_idx[name]] * len(items))
        train_items.extend(a)
        temp_items.extend(b)
    val_items, test_items = [], []
    for name in CLASSES:
        subset = [x for x in temp_items if x[1] == name_to_idx[name]]
        if len(subset) >= 2:
            a, b = train_test_split(subset, test_size=0.5, random_state=SEED,
                                    stratify=[x[1] for x in subset])
            val_items.extend(a)
            test_items.extend(b)
        else:
            val_items.extend(subset)
    raw_test_count = len(list((ROOT.parent / "data/raw/exam_cheating_dataset/test/images").glob("*")))
    result = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "seed": SEED,
        "classes": CLASSES,
        "raw_train_count": sum(len(v) for v in items_by_class.values()) + duplicates,
        "md5_duplicates_removed": duplicates,
        "class_distribution_before": {n: len(v) for n, v in items_by_class.items()},
        "split_counts": {"train": dict(Counter(x[1] for x in train_items)),
                         "val": dict(Counter(x[1] for x in val_items)),
                         "test": dict(Counter(x[1] for x in test_items))},
        "raw_test_unlabeled_count": raw_test_count,
        "device": str(device),
        "models": [],
    }
    for backbone in ("mobilenet_v3_small", "resnet18"):
        result["models"].append(train_one(backbone, train_items, val_items, test_items, device))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"splits": result["split_counts"],
                      "models": [{k: m[k] for k in ("backbone", "test_accuracy", "test_macro_f1",
                                                    "test_weighted_f1", "latency")}
                                 for m in result["models"]]}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
