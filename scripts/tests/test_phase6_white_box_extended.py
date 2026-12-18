"""Phase 6 white-box tests (pure logic, no HTTP/DB).

Every parametrized case gets a stable ``WB-PY-###`` id. A module-level pytest
plugin (registered from the session fixture below, because pytest only reads
hooks from conftest/plugins) records each case to
``Code-spark/docs/report_pack/05_STD_Testing/white_box/phase6_pytest_cases.json``.

Run:
    Code-spark/services/proctoring-service/ai-service/.venv/bin/python -m pytest \
        scripts/tests/test_phase6_white_box_extended.py -q
"""

from __future__ import annotations

import itertools
import json
import math
import re
import sys
from pathlib import Path

import cv2
import networkx as nx
import numpy as np
import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPTS_DIR = ROOT / "scripts"
AI_DIR = ROOT / "Code-spark" / "services" / "proctoring-service" / "ai-service"
REPORT_PATH = (
    ROOT / "Code-spark" / "docs" / "report_pack" / "05_STD_Testing" / "white_box" / "phase6_pytest_cases.json"
)

for _path in (str(SCRIPTS_DIR), str(AI_DIR)):
    if _path not in sys.path:
        sys.path.insert(0, _path)

from temporal import TemporalDebouncer, is_head_turn_over_threshold  # noqa: E402
from model_wrappers import parse_yolo_class_names, resolve_weights  # noqa: E402
import behavior_classifier  # noqa: E402
from run_collusion_and_graph_analysis import (  # noqa: E402
    exact_match_pairs,
    precision_at_k,
    recall_at_k,
    roc_auc,
)

# ---------------------------------------------------------------------------
# Case registry: every pytest.param gets the next WB-PY id and stores its
# input/expected/actor so the JSON reporter can describe it later.
# ---------------------------------------------------------------------------
_IDS = itertools.count(1)
_CASES: dict[str, dict] = {}


def wb(inp, expected, actor: str = "AI Engine", **extra):
    case_id = f"WB-PY-{next(_IDS):03d}"
    _CASES[case_id] = {"input": inp, "expected": expected, "actor": actor}
    payload = {"input": inp, "expected": expected, "id": case_id}
    payload.update(extra)
    return pytest.param(payload, id=case_id)


def _check(actual, expected):
    """Compare a value with the small expectation DSL used in cases."""
    if isinstance(expected, dict):
        for key, sub in expected.items():
            _check(actual[key], sub)
        return
    if isinstance(expected, tuple):
        op = expected[0]
        if op == "approx":
            assert actual == pytest.approx(expected[1], abs=expected[2])
        elif op == "gt":
            assert actual > expected[1]
        elif op == "lt":
            assert actual < expected[1]
        elif op == "shape":
            assert tuple(actual) == tuple(expected[1])
        elif op == "equal_all":
            first = actual[0]
            for value in actual:
                assert value == pytest.approx(first)
        elif op == "positive":
            assert actual > 0
        else:  # pragma: no cover - programming error in the test file
            raise AssertionError(f"unknown expectation op {op}")
        return
    assert actual == expected


# ---------------------------------------------------------------------------
# JSON reporter (pytest_runtest_logreport hook)
# ---------------------------------------------------------------------------
_RECORDS: dict[str, dict] = {}
_ID_RE = re.compile(r"WB-PY-\d{3}")


def _json_safe(value):
    """Make nested structures JSON serializable (tuple keys become strings)."""
    if isinstance(value, dict):
        return {str(key): _json_safe(sub) for key, sub in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [_json_safe(sub) for sub in value]
    if isinstance(value, np.ndarray):
        return value.tolist()
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    return str(value)


def _flush_report() -> None:
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    records = sorted(_RECORDS.values(), key=lambda r: r["id"])
    REPORT_PATH.write_text(
        json.dumps(_json_safe(records), ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


def pytest_runtest_logreport(report):
    match = _ID_RE.search(report.nodeid)
    if not match:
        return
    case_id = match.group(0)
    case = _CASES.get(case_id, {})
    status = "PASS" if report.passed else "SKIP" if report.skipped else "FAIL"
    if report.when == "teardown" and not report.failed:
        return
    if report.when == "setup" and report.passed:
        return
    if report.when == "call" and report.passed:
        actual = "Khớp expected (mọi assertion đều pass)"
    elif report.skipped:
        reason = report.longrepr[2] if isinstance(report.longrepr, tuple) else str(report.longrepr)
        actual = f"skipped: {reason}"
    else:
        lines = [line for line in str(report.longrepr).splitlines() if line.strip()]
        actual = lines[-1][:300] if lines else "failed"
    previous = _RECORDS.get(case_id)
    if previous and previous["status"] == "FAIL" and status == "PASS":
        return
    _RECORDS[case_id] = {
        "id": case_id,
        "actor": case.get("actor", "AI Engine"),
        "input": case.get("input"),
        "expected": case.get("expected"),
        "actual": actual,
        "status": status,
        "evidence": f"{report.nodeid.split('::')[-1]} | {report.nodeid}",
        "layer": "white_box",
    }
    _flush_report()


def pytest_sessionfinish(session, exitstatus):
    _flush_report()


@pytest.fixture(scope="session", autouse=True)
def _phase6_wb_reporter(request):
    """Register this module as a pytest plugin so the hook above is called."""
    manager = request.config.pluginmanager
    if not manager.has_plugin("phase6-wb-reporter"):
        manager.register(sys.modules[__name__], "phase6-wb-reporter")
    yield


# ===========================================================================
# 1. TemporalDebouncer + is_head_turn_over_threshold
# ===========================================================================
def _run_debouncer(spec):
    now_values = iter(spec.get("now_values", []))
    debouncer = TemporalDebouncer(
        spec.get("durations", {}),
        default_seconds=spec.get("default", 2.5),
        now_fn=(lambda: next(now_values)) if "now_values" in spec else None,
    )
    outputs = []
    for step in spec["steps"]:
        if step[0] == "reset":
            debouncer.reset(step[1])
            outputs.append("RESET")
        else:
            _, event, active, ts, session = step
            outputs.append(debouncer.update(event, active, ts, session=session))
    return outputs


@pytest.mark.parametrize(
    "case",
    [
        # --- timing boundaries ---
        wb(
            {"steps": [("u", "X", True, 0.0, "s"), ("u", "X", True, 2.4, "s")]},
            [None, None],
        ),
        wb(
            {"steps": [("u", "X", True, 0.0, "s"), ("u", "X", True, 2.5, "s")]},
            [None, "X"],
        ),
        wb(
            {"steps": [("u", "X", True, 0.0, "s"), ("u", "X", True, 2.6, "s")]},
            [None, "X"],
        ),
        wb(
            {"durations": {"X": 1.0}, "steps": [("u", "X", True, 0.0, "s"), ("u", "X", True, 1.0, "s")]},
            [None, "X"],
        ),
        wb(
            {"now_values": [10.0, 12.5], "steps": [("u", "X", True, None, "s"), ("u", "X", True, None, "s")]},
            [None, "X"],
        ),
        # --- emit once per continuous episode ---
        wb(
            {"steps": [("u", "X", True, 0.0, "s"), ("u", "X", True, 2.5, "s"), ("u", "X", True, 9.0, "s")]},
            [None, "X", None],
        ),
        wb(
            {
                "steps": [
                    ("u", "X", True, 0.0, "s"),
                    ("u", "X", True, 2.5, "s"),
                    ("u", "X", False, 3.0, "s"),
                    ("u", "X", True, 3.5, "s"),
                    ("u", "X", True, 6.0, "s"),
                ]
            },
            [None, "X", None, None, "X"],
        ),
        wb(
            {
                "durations": {"X": 1.0, "Y": 1.0},
                "steps": [
                    ("u", "X", True, 0.0, "s"),
                    ("u", "Y", True, 0.0, "s"),
                    ("u", "X", True, 1.0, "s"),
                    ("u", "Y", True, 1.0, "s"),
                ],
            },
            [None, None, "X", "Y"],
        ),
        # --- inactive clears state ---
        wb(
            {
                "steps": [
                    ("u", "X", True, 0.0, "s"),
                    ("u", "X", True, 2.0, "s"),
                    ("u", "X", False, 2.2, "s"),
                    ("u", "X", True, 2.3, "s"),
                ]
            },
            [None, None, None, None],
        ),
        wb(
            {
                "steps": [
                    ("u", "X", True, 0.0, "s"),
                    ("u", "X", True, 2.5, "s"),
                    ("u", "X", False, 3.0, "s"),
                    ("u", "X", True, 5.5, "s"),
                ]
            },
            [None, "X", None, None],
        ),
        # --- multi-session isolation ---
        wb(
            {
                "steps": [
                    ("u", "X", True, 0.0, "A"),
                    ("u", "X", True, 0.0, "B"),
                    ("u", "X", True, 2.5, "A"),
                    ("u", "X", True, 2.5, "B"),
                ]
            },
            [None, None, "X", "X"],
        ),
        wb(
            {
                "steps": [
                    ("u", "X", True, 0.0, "A"),
                    ("u", "X", True, 0.0, "B"),
                    ("reset", "A"),
                    ("u", "X", True, 2.5, "A"),
                    ("u", "X", True, 2.5, "B"),
                ]
            },
            [None, None, "RESET", None, "X"],
        ),
        wb(
            {
                "steps": [
                    ("u", "X", True, 0.0, "A"),
                    ("u", "X", True, 0.0, "B"),
                    ("reset", None),
                    ("u", "X", True, 2.5, "A"),
                ]
            },
            [None, None, "RESET", None],
        ),
        wb(
            {
                "steps": [
                    ("u", "X", True, 0.0, "A"),
                    ("u", "X", True, 2.5, "A"),
                    ("reset", "A"),
                    ("u", "X", True, 6.0, "A"),
                ]
            },
            [None, "X", "RESET", None],
        ),
    ],
)
def test_temporal_debouncer(case):
    assert _run_debouncer(case["input"]) == case["expected"]


@pytest.mark.parametrize(
    "case",
    [
        wb({"yaw": 0.0, "threshold": 30.0}, False),
        wb({"yaw": 30.0, "threshold": 30.0}, False),
        wb({"yaw": 30.001, "threshold": 30.0}, True),
        wb({"yaw": -30.001, "threshold": 30.0}, True),
        wb({"yaw": 180.0, "threshold": 30.0}, True),
        wb({"yaw": -180.0, "threshold": 30.0}, True),
        wb({"yaw": 179.999, "threshold": 180.0}, False),
        wb({"yaw": 0.001, "threshold": 0.0}, True),
    ],
)
def test_is_head_turn_over_threshold(case):
    inp = case["input"]
    assert is_head_turn_over_threshold(inp["yaw"], inp["threshold"]) is case["expected"]


# ===========================================================================
# 2. get_head_pose with synthetic solvePnP projections
# ===========================================================================
class _LM:
    __slots__ = ("x", "y")

    def __init__(self, x, y):
        self.x = x
        self.y = y


def _euler_matrix(yaw_deg, pitch_deg, roll_deg):
    r_x, r_y, r_z = (math.radians(v) for v in (pitch_deg, yaw_deg, roll_deg))
    c_x, s_x = math.cos(r_x), math.sin(r_x)
    c_y, s_y = math.cos(r_y), math.sin(r_y)
    c_z, s_z = math.cos(r_z), math.sin(r_z)
    mx = np.array([[1, 0, 0], [0, c_x, -s_x], [0, s_x, c_x]])
    my = np.array([[c_y, 0, s_y], [0, 1, 0], [-s_y, 0, c_y]])
    mz = np.array([[c_z, -s_z, 0], [s_z, c_z, 0], [0, 0, 1]])
    return mz @ my @ mx


def _synthetic_landmarks(module, yaw, pitch, roll, width=640, height=480, tz=500.0):
    rvec, _ = cv2.Rodrigues(_euler_matrix(yaw, pitch, roll))
    tvec = np.array([[0.0], [0.0], [tz]])
    cam = np.array([[width, 0, width / 2], [0, width, height / 2], [0, 0, 1]], dtype=np.float64)
    projected, _ = cv2.projectPoints(module.MODEL_POINTS_3D, rvec, tvec, cam, np.zeros((4, 1)))
    projected = projected.reshape(-1, 2)
    landmarks = [_LM(0.0, 0.0) for _ in range(max(module.LANDMARK_IDS) + 1)]
    for index, (x, y) in zip(module.LANDMARK_IDS, projected):
        landmarks[index] = _LM(x / width, y / height)
    return landmarks


@pytest.fixture(scope="module")
def ai_main():
    pytest.importorskip("mediapipe")
    import importlib.util

    spec = importlib.util.spec_from_file_location("phase6_ai_main", AI_DIR / "main.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.mark.parametrize(
    "case",
    [
        wb({"yaw": 0, "pitch": 0, "roll": 0}, {"yaw": ("approx", 0, 2), "pitch": ("approx", 0, 2)}),
        wb({"yaw": -15, "pitch": 0, "roll": 0}, {"yaw": ("approx", -15, 2)}),
        wb({"yaw": 45, "pitch": 0, "roll": 0}, {"yaw": ("approx", 45, 3)}),
        wb({"yaw": -45, "pitch": 0, "roll": 0}, {"yaw": ("approx", -45, 3)}),
        wb({"yaw": 0, "pitch": 20, "roll": 0}, {"pitch": ("approx", 20, 3)}),
        wb({"yaw": 0, "pitch": 0, "roll": 30}, {"roll": ("approx", 30, 3)}),
        wb({"yaw": 89, "pitch": 0, "roll": 0}, {"yaw": ("approx", 89, 5)}),
        wb({"yaw": 180, "pitch": 0, "roll": 0}, "finite"),
        wb({"yaw": -180, "pitch": 0, "roll": 0}, "finite"),
        wb({"degenerate": True}, "cv2_error"),
        wb({"missing": True}, "IndexError"),
        wb({"landmarks": None}, "TypeError"),
    ],
)
def test_get_head_pose(ai_main, case):
    inp = case["input"]
    if inp.get("degenerate"):
        landmarks = [_LM(0.5, 0.5) for _ in range(max(ai_main.LANDMARK_IDS) + 1)]
    elif inp.get("missing"):
        landmarks = [_LM(0.5, 0.5) for _ in range(10)]
    elif "landmarks" in inp:
        landmarks = inp["landmarks"]
    else:
        landmarks = _synthetic_landmarks(ai_main, inp["yaw"], inp["pitch"], inp["roll"])

    expected = case["expected"]
    if expected == "IndexError":
        with pytest.raises(IndexError):
            ai_main.get_head_pose(landmarks, (480, 640, 3))
        return
    if expected == "TypeError":
        with pytest.raises(TypeError):
            ai_main.get_head_pose(landmarks, (480, 640, 3))
        return
    if expected == "cv2_error":
        # All points identical -> solvePnP cannot estimate a pose and raises.
        with pytest.raises(cv2.error):
            ai_main.get_head_pose(landmarks, (480, 640, 3))
        return

    result = ai_main.get_head_pose(landmarks, (480, 640, 3))
    if expected == "none_or_finite":
        if result is not None:
            assert all(math.isfinite(v) for v in result.values())
        return
    if expected == "finite":
        assert result is not None
        assert all(math.isfinite(v) for v in result.values())
        assert all(-180.0 <= v <= 180.0 for v in result.values())
        return
    _check(result, expected)


# ===========================================================================
# 3. model_wrappers (no real YOLO call)
# ===========================================================================
@pytest.mark.parametrize(
    "case",
    [
        wb({"names": {0: "person", 1: "face"}}, ["person", "face"]),
        wb({"names": {2: "face", 0: "person", 1: "phone"}}, ["person", "phone", "face"]),
        wb({"names": ["a", "b"]}, ["a", "b"]),
        wb({"names": ("x", "y")}, ["x", "y"]),
        wb({"names": []}, []),
        wb({"names": np.zeros(3)}, "TypeError"),
        wb({"names": None}, "TypeError"),
    ],
)
def test_parse_yolo_class_names(case):
    names = case["input"]["names"]
    if case["expected"] == "TypeError":
        with pytest.raises(TypeError):
            parse_yolo_class_names(names)
        return
    assert parse_yolo_class_names(names) == case["expected"]


@pytest.mark.parametrize(
    "case",
    [
        wb({"custom": "EXISTS", "base": "/models/base.pt"}, {"fallback": False, "path_ends": "custom.pt"}),
        wb({"custom": "MISSING", "base": "/models/base.pt"}, {"fallback": True, "path": "/models/base.pt"}),
        wb({"custom": None, "base": "/models/base.pt"}, {"fallback": True, "path": "/models/base.pt"}),
        wb({"custom": "", "base": "/models/base.pt"}, {"fallback": True, "path": "/models/base.pt"}),
        wb({"custom": "DIR", "base": "/models/base.pt"}, {"fallback": True, "path": "/models/base.pt"}),
    ],
)
def test_resolve_weights(tmp_path, case):
    inp = case["input"]
    custom = inp["custom"]
    if custom == "EXISTS":
        custom = tmp_path / "custom.pt"
        custom.write_bytes(b"weights")
    elif custom == "DIR":
        custom = tmp_path / "weights-dir"
        custom.mkdir()
    elif custom == "MISSING":
        custom = tmp_path / "missing.pt"
    resolved = resolve_weights(custom, inp["base"])
    expected = case["expected"]
    assert resolved["fallback"] is expected["fallback"]
    if "path" in expected:
        assert resolved["path"] == expected["path"]
    if "path_ends" in expected:
        assert Path(resolved["path"]).name == expected["path_ends"]


# ===========================================================================
# 4. behavior_classifier
# ===========================================================================
@pytest.mark.parametrize(
    "case",
    [
        wb({"op": "classes_len"}, 5),
        wb(
            {"op": "classes"},
            ["cheating", "giving code", "giving object", "looking friend", "normal act"],
        ),
        wb(
            {"op": "fallback_predict", "path": None},
            {"label": "normal act", "confidence": 0.0, "fallback": True},
        ),
        wb(
            {"op": "fallback_predict", "path": "MISSING"},
            {"label": "normal act", "confidence": 0.0, "fallback": True},
        ),
        # ndarray input is only normalized (no resize), channels go first.
        wb({"op": "preprocess_rgb"}, ("shape", (1, 3, 12, 10))),
        wb({"op": "preprocess_gray"}, ("shape", (1, 3, 12, 10))),
        wb({"op": "torch_missing", "path": "MISSING"}, {"fallback": True, "classes": behavior_classifier.CLASSES}),
    ],
)
def test_behavior_classifier(tmp_path, case):
    inp = case["input"]
    op = inp["op"]
    if op == "classes_len":
        assert len(behavior_classifier.CLASSES) == case["expected"]
    elif op == "classes":
        assert behavior_classifier.CLASSES == case["expected"]
    elif op == "fallback_predict":
        path = None if inp["path"] is None else str(tmp_path / "missing.joblib")
        clf = behavior_classifier.BehaviorClassifier(path)
        result = clf.predict(np.zeros((8, 8, 3), dtype=np.uint8))
        assert result["label"] == case["expected"]["label"]
        assert result["confidence"] == case["expected"]["confidence"]
        assert result["fallback"] is case["expected"]["fallback"]
    elif op == "preprocess_rgb":
        clf = behavior_classifier.BehaviorClassifier(None)
        out = clf.preprocess(np.full((12, 10, 3), 255, dtype=np.uint8))
        _check(out.shape, case["expected"])
        assert 0.0 <= float(out.min()) and float(out.max()) <= 1.0
    elif op == "preprocess_gray":
        clf = behavior_classifier.BehaviorClassifier(None)
        out = clf.preprocess(np.full((12, 10), 128, dtype=np.uint8))
        _check(out.shape, case["expected"])
    elif op == "torch_missing":
        torch = pytest.importorskip("torch")  # noqa: F841
        pytest.importorskip("torchvision")
        clf = behavior_classifier.TorchBehaviorClassifier(str(tmp_path / "missing.pt"))
        result = clf.predict(np.zeros((8, 8, 3), dtype=np.uint8))
        assert result["fallback"] is case["expected"]["fallback"]
        assert result["classes"] == case["expected"]["classes"]


@pytest.mark.parametrize(
    "case",
    [
        wb({"classes": ["a", "b", "c"]}, ["a", "b", "c"], actor="AI Engine"),
        wb({"classes": None}, behavior_classifier.CLASSES, actor="AI Engine"),
    ],
)
def test_torch_behavior_classifier_parses_checkpoint(tmp_path, monkeypatch, case):
    torch = pytest.importorskip("torch")
    pytest.importorskip("torchvision")
    import torchvision.models as tv_models

    n_classes = len(case["expected"])
    fake_ckpt = {
        "state_dict": {
            "fc.weight": torch.zeros(n_classes, 4),
            "fc.bias": torch.zeros(n_classes),
        },
    }
    if case["input"]["classes"] is not None:
        fake_ckpt["classes"] = case["input"]["classes"]

    class _Dummy(torch.nn.Module):
        def __init__(self):
            super().__init__()
            self.fc = torch.nn.Linear(4, n_classes)

    monkeypatch.setattr(torch, "load", lambda *a, **k: fake_ckpt)
    monkeypatch.setattr(tv_models, "resnet18", lambda weights=None: _Dummy())
    ckpt_path = tmp_path / "tiny.pt"
    ckpt_path.write_bytes(b"checkpoint")
    clf = behavior_classifier.TorchBehaviorClassifier(str(ckpt_path))
    assert clf.classes == case["expected"]
    assert clf.model is not None


# ===========================================================================
# 5. Eye-tracking window features (local reference implementation)
# ===========================================================================
def window_features(times, xs, ys, screen_w=1.0, screen_h=1.0):
    """Small window-level feature extractor mirroring the AI service's logic.

    Samples with non-finite t/x/y are dropped, samples are sorted by time and
    velocities between consecutive samples with dt > 0 are averaged. Skewness
    is the population third moment and is 0 for constant windows.
    """
    samples = [
        (float(t), float(x), float(y))
        for t, x, y in zip(times, xs, ys)
        if all(math.isfinite(v) for v in (t, x, y))
    ]
    samples.sort(key=lambda s: s[0])
    n = len(samples)
    result = {
        "n": n,
        "mean_x": 0.0,
        "mean_y": 0.0,
        "std_x": 0.0,
        "std_y": 0.0,
        "min_x": 0.0,
        "max_x": 0.0,
        "skew_x": 0.0,
        "dxdt": 0.0,
        "dydt": 0.0,
        "offscreen_ratio": 0.0,
    }
    if n == 0:
        return result
    _t, x_arr, y_arr = zip(*samples)
    x_arr = np.asarray(x_arr, dtype=np.float64)
    y_arr = np.asarray(y_arr, dtype=np.float64)
    result.update(
        mean_x=float(x_arr.mean()),
        mean_y=float(y_arr.mean()),
        std_x=float(x_arr.std()),
        std_y=float(y_arr.std()),
        min_x=float(x_arr.min()),
        max_x=float(x_arr.max()),
    )
    if n >= 3 and result["std_x"] > 0:
        result["skew_x"] = float((((x_arr - x_arr.mean()) / x_arr.std()) ** 3).mean())
    dx, dy, dts = [], [], []
    for (t0, x0, y0), (t1, x1, y1) in zip(samples, samples[1:]):
        dt = t1 - t0
        if dt > 0:
            dx.append((x1 - x0) / dt)
            dy.append((y1 - y0) / dt)
            dts.append(dt)
    if dx:
        result["dxdt"] = float(np.mean(dx))
        result["dydt"] = float(np.mean(dy))
    offscreen = sum(
        1 for _t, x, y in samples if x < 0 or x > screen_w or y < 0 or y > screen_h
    )
    result["offscreen_ratio"] = offscreen / n
    return result


@pytest.mark.parametrize(
    "case",
    [
        wb({"times": [], "xs": [], "ys": []}, {"n": 0, "mean_x": 0.0, "std_x": 0.0, "dxdt": 0.0, "offscreen_ratio": 0.0}),
        wb({"times": [0], "xs": [0.2], "ys": [0.3]}, {"n": 1, "std_x": 0.0, "skew_x": 0.0, "dxdt": 0.0, "offscreen_ratio": 0.0}),
        wb({"times": [0, 1], "xs": [0, 10], "ys": [0, 0]}, {"n": 2, "dxdt": 10.0, "std_x": 5.0}),
        wb({"times": [0, 1, 2], "xs": [5, 5, 5], "ys": [0, 0, 0]}, {"n": 3, "std_x": 0.0, "skew_x": 0.0, "dxdt": 0.0}),
        wb({"times": [0, 1, 2], "xs": [-1, 0, 1], "ys": [0, 0, 0]}, {"skew_x": ("approx", 0.0, 1e-9)}),
        wb({"times": [0, 1, 2, 3], "xs": [0, 0, 0, 1], "ys": [0, 0, 0, 0]}, {"skew_x": ("gt", 0)}),
        wb({"times": [0, 1, 2, 3], "xs": [0, 1, 1, 1], "ys": [0, 0, 0, 0]}, {"skew_x": ("lt", 0)}),
        wb({"times": [0, 1, 2], "xs": [0, float("nan"), 2], "ys": [0, 1, 2]}, {"n": 2}),
        wb({"times": [0, 1, 2], "xs": [0, float("inf"), 2], "ys": [0, 1, 2]}, {"n": 2}),
        wb({"times": [float("nan")] * 3, "xs": [1, 2, 3], "ys": [1, 2, 3]}, {"n": 0, "offscreen_ratio": 0.0}),
        wb({"times": [2, 1, 3], "xs": [2, 1, 3], "ys": [0, 0, 0]}, {"dxdt": 1.0}),
        wb({"times": [1, 1, 2], "xs": [0, 5, 6], "ys": [0, 0, 0]}, {"dxdt": 1.0}),
        wb({"times": [0, 1, 2, 3], "xs": [0, 0, 0, 10], "ys": [0, 0, 0, 0]}, {"max_x": 10.0, "min_x": 0.0}),
        wb(
            {"times": [0, 1, 2, 3], "xs": [0.5, 0.5, 0.5, 1.5], "ys": [0.5] * 4},
            {"offscreen_ratio": 0.25},
        ),
        wb({"times": [0, 1], "xs": [-0.1, 1.1], "ys": [0.2, 0.2]}, {"offscreen_ratio": 1.0}),
        wb(
            {"times": [0, 1], "xs": [50, 50], "ys": [50, 50], "screen_w": 100, "screen_h": 100},
            {"offscreen_ratio": 0.0},
        ),
        wb({"times": [0, 1], "xs": [0, 0], "ys": [0, 10]}, {"dydt": 10.0}),
    ],
)
def test_eye_tracking_window_features(case):
    inp = dict(case["input"])
    times = inp.pop("times")
    xs = inp.pop("xs")
    ys = inp.pop("ys")
    features = window_features(times, xs, ys, **inp)
    _check(features, case["expected"])


# ===========================================================================
# 6. Collusion metrics
# ===========================================================================
def _jaccard(a, b):
    """Jaccard similarity of two answer sets (empty vs empty == 1.0)."""
    sa, sb = set(a), set(b)
    union = sa | sb
    return len(sa & sb) / len(union) if union else 1.0


def _cosine(a, b):
    """Cosine similarity; a zero vector has similarity 0.0."""
    va, vb = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    denom = float(np.linalg.norm(va) * np.linalg.norm(vb))
    return float(va @ vb) / denom if denom else 0.0


def _zscore(value, mean, std):
    """Standard z-score; a zero standard deviation yields 0.0."""
    return (value - mean) / std if std else 0.0


def _k_index(scores, k):
    """Simple local K-index: relative lift of the top-k mean over the rest.

    k_index = (mean(top-k) - mean(rest)) / (|mean(rest)| + 1e-9)
    A positive value means the top-k scores separate from the remaining ones.
    """
    ordered = sorted(scores, reverse=True)
    if not ordered:
        return 0.0
    top = float(np.mean(ordered[:k]))
    rest = ordered[k:] or ordered
    base = float(np.mean(rest))
    return (top - base) / (abs(base) + 1e-9)


_METRICS = {
    "roc_auc": lambda args: roc_auc(*args),
    "precision_at_k": lambda args: precision_at_k(*args),
    "recall_at_k": lambda args: recall_at_k(*args),
    "exact_match_pairs": lambda args: exact_match_pairs(*args),
    "jaccard": lambda args: _jaccard(*args),
    "cosine": lambda args: _cosine(*args),
    "zscore": lambda args: _zscore(*args),
    "k_index": lambda args: _k_index(*args),
}


@pytest.mark.parametrize(
    "case",
    [
        wb({"metric": "roc_auc", "args": [[1, 1, 0, 0], [0.9, 0.8, 0.2, 0.1]]}, 1.0, actor="Data Pipeline"),
        wb({"metric": "roc_auc", "args": [[0, 0, 1, 1], [0.9, 0.8, 0.2, 0.1]]}, 0.0, actor="Data Pipeline"),
        wb({"metric": "roc_auc", "args": [[1, 0], [0.5, 0.5]]}, 0.5, actor="Data Pipeline"),
        wb({"metric": "roc_auc", "args": [[1, 1], [0.1, 0.2]]}, 0.5, actor="Data Pipeline"),
        wb({"metric": "roc_auc", "args": [[1, 0, 1, 0], [0.9, 0.8, 0.3, 0.2]]}, 0.75, actor="Data Pipeline"),
        wb({"metric": "precision_at_k", "args": [[1, 0, 1], [1, 0, 1], 2]}, 0.5, actor="Data Pipeline"),
        wb({"metric": "precision_at_k", "args": [[1, 0], [1, 0], 0]}, 0.0, actor="Data Pipeline"),
        wb({"metric": "precision_at_k", "args": [[1, 0, 1], [1, 0, 1], 5]}, 0.4, actor="Data Pipeline"),
        wb({"metric": "recall_at_k", "args": [[1, 0, 1], [1, 0, 1], 2]}, 0.5, actor="Data Pipeline"),
        wb({"metric": "recall_at_k", "args": [[0, 0], [0, 1], 2]}, 0.0, actor="Data Pipeline"),
        wb({"metric": "recall_at_k", "args": [[1, 0], [1, 0], 0]}, 0.0, actor="Data Pipeline"),
        wb(
            {"metric": "exact_match_pairs", "args": [{1: list("AAAA"), 2: list("AAAA")}]},
            {(1, 2): {"matches": 4, "agreement": 1.0}},
            actor="Data Pipeline",
        ),
        wb(
            {"metric": "exact_match_pairs", "args": [{1: list("AAAA"), 2: list("BBBB")}]},
            {(1, 2): {"matches": 0, "agreement": 0.0}},
            actor="Data Pipeline",
        ),
        wb(
            {"metric": "exact_match_pairs", "args": [{1: list("AAA"), 2: list("AAB")}]},
            {(1, 2): {"matches": 2, "agreement": ("approx", 2 / 3, 1e-9)}},
            actor="Data Pipeline",
        ),
        wb({"metric": "exact_match_pairs", "args": [{1: list("AAA")}]}, {}, actor="Data Pipeline"),
        wb({"metric": "exact_match_pairs", "args": [{}]}, {}, actor="Data Pipeline"),
        wb({"metric": "jaccard", "args": ["abcd", "abcd"]}, 1.0, actor="Data Pipeline"),
        wb({"metric": "jaccard", "args": ["abcd", "efgh"]}, 0.0, actor="Data Pipeline"),
        wb({"metric": "jaccard", "args": ["abcd", "abef"]}, ("approx", 1 / 3, 1e-9), actor="Data Pipeline"),
        wb({"metric": "cosine", "args": [[1, 0], [0, 1]]}, 0.0, actor="Data Pipeline"),
        wb({"metric": "cosine", "args": [[1, 2], [2, 4]]}, ("approx", 1.0, 1e-9), actor="Data Pipeline"),
        wb({"metric": "zscore", "args": [15, 10, 5]}, 1.0, actor="Data Pipeline"),
        wb({"metric": "zscore", "args": [5, 10, 0]}, 0.0, actor="Data Pipeline"),
        wb({"metric": "k_index", "args": [[0.9, 0.8, 0.2, 0.1], 2]}, ("gt", 1), actor="Data Pipeline"),
        wb({"metric": "k_index", "args": [[0.5, 0.5, 0.5], 2]}, 0.0, actor="Data Pipeline"),
    ],
)
def test_collusion_metric(case):
    inp = case["input"]
    actual = _METRICS[inp["metric"]](inp["args"])
    if inp["metric"] == "exact_match_pairs":
        for pair, expected in case["expected"].items():
            for key, value in expected.items():
                if isinstance(value, tuple):
                    assert actual[pair][key] == pytest.approx(value[1])
                else:
                    assert actual[pair][key] == value
        if not case["expected"]:
            assert actual == {}
        return
    _check(actual, case["expected"])


# ===========================================================================
# 7. Graph centrality / community (networkx)
# ===========================================================================
def _build_graph(spec):
    graph = nx.Graph()
    graph.add_nodes_from(spec.get("nodes", []))
    graph.add_edges_from(spec.get("edges", []))
    return graph


def _graph_check(graph, check, arg):
    if check == "degree_centrality":
        return nx.degree_centrality(graph)[arg]
    if check == "betweenness":
        return nx.betweenness_centrality(graph, normalized=True)[arg]
    if check == "degree_of":
        return graph.degree(arg)
    if check == "pagerank_sum":
        return sum(nx.pagerank(graph).values())
    if check == "pagerank_max":
        return max(nx.pagerank(graph), key=nx.pagerank(graph).get)
    if check == "pagerank_positive":
        return nx.pagerank(graph)[arg] > 0
    if check == "components":
        return len(list(nx.connected_components(graph)))
    if check == "communities":
        return len(list(nx.community.greedy_modularity_communities(graph)))
    if check == "modularity_gt":
        communities = list(nx.community.greedy_modularity_communities(graph))
        return nx.community.modularity(graph, communities)
    if check == "betweenness_equal_all":
        values = list(nx.betweenness_centrality(graph, normalized=True).values())
        return max(values) - min(values)
    raise AssertionError(f"unknown graph check {check}")


@pytest.mark.parametrize(
    "case",
    [
        wb({"graph": {"edges": [("c", "a"), ("c", "b")]}, "check": "degree_centrality", "arg": "c"}, 1.0, actor="Data Pipeline"),
        wb({"graph": {"edges": [("c", "a"), ("c", "b")]}, "check": "degree_centrality", "arg": "a"}, 0.5, actor="Data Pipeline"),
        wb({"graph": {"nodes": ["iso", "a", "b"], "edges": [("a", "b")]}, "check": "degree_centrality", "arg": "iso"}, 0.0, actor="Data Pipeline"),
        wb({"graph": {"edges": [("a", "b"), ("b", "c")]}, "check": "betweenness", "arg": "b"}, 1.0, actor="Data Pipeline"),
        wb({"graph": {"edges": [("c", "a"), ("c", "b"), ("c", "d")]}, "check": "betweenness", "arg": "c"}, 1.0, actor="Data Pipeline"),
        wb(
            {"graph": {"edges": [("a", "b"), ("b", "c"), ("c", "d"), ("d", "a")]}, "check": "betweenness_equal_all", "arg": None},
            ("approx", 0.0, 1e-12),
            actor="Data Pipeline",
        ),
        wb({"graph": {"edges": [("a", "b"), ("b", "c")]}, "check": "pagerank_sum", "arg": None}, ("approx", 1.0, 1e-9), actor="Data Pipeline"),
        wb({"graph": {"edges": [("c", "a"), ("c", "b"), ("c", "d")]}, "check": "pagerank_max", "arg": None}, "c", actor="Data Pipeline"),
        wb({"graph": {"nodes": ["iso", "a"], "edges": [("a", "b")]}, "check": "pagerank_positive", "arg": "iso"}, True, actor="Data Pipeline"),
        wb({"graph": {"nodes": ["a"], "edges": [("a", "a")]}, "check": "degree_of", "arg": "a"}, 2, actor="Data Pipeline"),
        wb(
            {
                "graph": {
                    "edges": [("a", "b"), ("b", "c"), ("c", "a"), ("d", "e"), ("e", "f"), ("f", "d")],
                },
                "check": "communities",
                "arg": None,
            },
            2,
            actor="Data Pipeline",
        ),
        wb(
            {
                "graph": {
                    "edges": [("a", "b"), ("b", "c"), ("c", "a"), ("d", "e"), ("e", "f"), ("f", "d")],
                },
                "check": "modularity_gt",
                "arg": None,
            },
            ("gt", 0.0),
            actor="Data Pipeline",
        ),
        wb({"graph": {"edges": [("a", "b")], "nodes": ["x"]}, "check": "components", "arg": None}, 2, actor="Data Pipeline"),
    ],
)
def test_graph_metrics(case):
    inp = case["input"]
    graph = _build_graph(inp["graph"])
    actual = _graph_check(graph, inp["check"], inp["arg"])
    _check(actual, case["expected"])
