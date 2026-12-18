"""Lightweight wrappers for Phase 5 custom YOLO weights and behavior classifier."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any


def parse_yolo_class_names(names: Any) -> list[str]:
    """Normalize Ultralytics model.names (dict or list) to ordered class names."""
    if isinstance(names, dict):
        return [str(names[key]) for key in sorted(names)]
    if isinstance(names, (list, tuple)):
        return [str(name) for name in names]
    raise TypeError(f"Unsupported class-name container: {type(names).__name__}")


def resolve_weights(custom_path: str | None, base_path: str) -> dict:
    """Use custom weights only when the file exists; otherwise fall back safely."""
    if custom_path and Path(custom_path).is_file():
        return {"path": str(custom_path), "fallback": False}
    return {"path": str(base_path), "fallback": True}


def load_yolo_model(custom_path: str | None = None, base_path: str | None = None):
    """Load YOLO with env override AI_YOLO_WEIGHTS and safe COCO fallback."""
    from ultralytics import YOLO

    base = base_path or str(Path(__file__).resolve().parent / "yolov8n.pt")
    resolved = resolve_weights(custom_path or os.getenv("AI_YOLO_WEIGHTS"), base)
    model = YOLO(resolved["path"])
    return model, parse_yolo_class_names(model.names), resolved
