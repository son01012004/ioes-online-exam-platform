"""Inference wrapper for the Phase 5 behavior classifier (5 lab action classes)."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

CLASSES = ["cheating", "giving code", "giving object", "looking friend", "normal act"]


class BehaviorClassifier:
    """Loads a joblib model and predicts one of the five exam behaviors."""

    def __init__(self, model_path: str | None = None):
        self.model = None
        self.classes = list(CLASSES)
        if model_path and Path(model_path).is_file():
            import joblib
            self.model = joblib.load(model_path)
            if hasattr(self.model, "classes_"):
                self.classes = [str(c) for c in self.model.classes_]

    def preprocess(self, image: Any, size: int = 224) -> np.ndarray:
        if isinstance(image, (str, Path)):
            image = Image.open(image).convert("RGB")
        if isinstance(image, Image.Image):
            image = np.asarray(image.resize((size, size), Image.BILINEAR), dtype=np.float32) / 255.0
        else:
            image = np.asarray(image, dtype=np.float32) / 255.0
        if image.ndim == 2:
            image = np.stack([image] * 3, axis=-1)
        return image.transpose(2, 0, 1)[None, ...]

    def predict(self, image: Any) -> dict:
        if self.model is None:
            return {"label": "normal act", "confidence": 0.0, "fallback": True}
        features = self.preprocess(image)
        probs = self.model.predict_proba(features)[0]
        idx = int(np.argmax(probs))
        return {
            "label": str(self.classes[idx]),
            "confidence": float(probs[idx]),
            "fallback": False,
            "classes": list(self.classes),
        }


class TorchBehaviorClassifier:
    """Loads a Phase 5 torchvision checkpoint (MobileNetV3/ResNet18) for inference."""

    def __init__(self, model_path: str | None = None, device: str = "cpu"):
        self.model = None
        self.classes = list(CLASSES)
        self.device = device
        if not model_path or not Path(model_path).is_file():
            return
        import torch
        from torchvision.models import mobilenet_v3_small, resnet18

        ckpt = torch.load(model_path, map_location=device, weights_only=False)
        state = ckpt["state_dict"]
        self.classes = [str(c) for c in ckpt.get("classes", CLASSES)]
        is_mobilenet = any(k.startswith("classifier.") for k in state)
        if is_mobilenet:
            model = mobilenet_v3_small(weights=None)
            model.classifier[-1] = torch.nn.Linear(model.classifier[-1].in_features, len(self.classes))
        else:
            model = resnet18(weights=None)
            model.fc = torch.nn.Linear(model.fc.in_features, len(self.classes))
        model.load_state_dict(state)
        model.to(device).eval()
        self.model = model

    def preprocess(self, image: Any) -> Any:
        import torch
        from torchvision import transforms

        transform = transforms.Compose([
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
        ])
        if isinstance(image, (str, Path)):
            image = Image.open(image).convert("RGB")
        elif isinstance(image, np.ndarray):
            image = Image.fromarray(image.astype(np.uint8)).convert("RGB")
        return transform(image).unsqueeze(0).to(self.device)

    def predict(self, image: Any) -> dict:
        import torch

        if self.model is None:
            return {"label": "normal act", "confidence": 0.0, "fallback": True,
                    "classes": list(self.classes)}
        with torch.no_grad():
            logits = self.model(self.preprocess(image))
            probs = torch.softmax(logits, dim=1)[0].cpu().numpy()
        idx = int(probs.argmax())
        return {"label": str(self.classes[idx]), "confidence": float(probs[idx]),
                "fallback": False, "classes": list(self.classes)}
