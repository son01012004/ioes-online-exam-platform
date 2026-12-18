"""YAML-free unit tests for Phase 5 model wrappers (TDD RED first)."""

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import model_wrappers  # noqa: E402


def test_parse_yolo_class_names_from_dict():
    assert model_wrappers.parse_yolo_class_names({
        0: "leaning to copy", 1: "looking around",
        2: "sharing answers", 3: "using mobile",
    }) == ["leaning to copy", "looking around", "sharing answers", "using mobile"]


def test_resolve_weights_falls_back_when_missing():
    result = model_wrappers.resolve_weights("/definitely/missing/weights.pt", "/safe/base.pt")
    assert result["path"] == "/safe/base.pt"
    assert result["fallback"] is True


def test_resolve_weights_uses_existing_file(tmp_path):
    weights = tmp_path / "custom.pt"
    weights.write_bytes(b"fake")
    result = model_wrappers.resolve_weights(str(weights), "/safe/base.pt")
    assert result["path"] == str(weights)
    assert result["fallback"] is False


def test_torch_behavior_wrapper_loads_and_parses_classes(tmp_path):
    import torch
    from torchvision.models import mobilenet_v3_small
    import behavior_classifier

    model = mobilenet_v3_small(weights=None)
    model.classifier[-1] = torch.nn.Linear(model.classifier[-1].in_features, 5)
    state_path = tmp_path / "behavior_small.pt"
    torch.save({"state_dict": model.state_dict(), "classes": behavior_classifier.CLASSES}, state_path)
    wrapper = behavior_classifier.TorchBehaviorClassifier(str(state_path))
    assert wrapper.classes == behavior_classifier.CLASSES
    out = wrapper.predict(np.zeros((224, 224, 3), dtype=np.uint8))
    assert out["label"] in behavior_classifier.CLASSES
    assert len(out["classes"]) == 5
    assert out["fallback"] is False
