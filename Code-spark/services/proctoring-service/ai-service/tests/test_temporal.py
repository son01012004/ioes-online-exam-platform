import math

import pytest

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from temporal import TemporalDebouncer


def test_single_frame_noise_does_not_emit_event():
    d = TemporalDebouncer({"GAZE_AWAY": 2.5, "FACE_NOT_DETECTED": 3.0})
    assert d.update("GAZE_AWAY", True, 10.0) is None
    assert d.update("GAZE_AWAY", False, 10.5) is None
    assert d.update("GAZE_AWAY", False, 11.0) is None


def test_short_two_frame_burst_does_not_emit_event():
    d = TemporalDebouncer({"GAZE_AWAY": 2.5})
    assert d.update("GAZE_AWAY", True, 10.0) is None
    assert d.update("GAZE_AWAY", True, 11.0) is None
    assert d.update("GAZE_AWAY", False, 11.5) is None


def test_sustained_violation_emits_exactly_once_after_duration():
    d = TemporalDebouncer({"GAZE_AWAY": 2.5})
    assert d.update("GAZE_AWAY", True, 10.0) is None
    assert d.update("GAZE_AWAY", True, 11.0) is None
    assert d.update("GAZE_AWAY", True, 12.4) is None
    assert d.update("GAZE_AWAY", True, 12.6) == "GAZE_AWAY"
    # Continuous violation must not spam events every frame.
    assert d.update("GAZE_AWAY", True, 13.0) is None
    assert d.update("GAZE_AWAY", True, 20.0) is None


def test_violation_rearms_after_gap():
    d = TemporalDebouncer({"FACE_NOT_DETECTED": 3.0})
    assert d.update("FACE_NOT_DETECTED", True, 0.0) is None
    assert d.update("FACE_NOT_DETECTED", True, 3.1) == "FACE_NOT_DETECTED"
    assert d.update("FACE_NOT_DETECTED", False, 4.0) is None
    assert d.update("FACE_NOT_DETECTED", True, 4.5) is None
    assert d.update("FACE_NOT_DETECTED", True, 7.6) == "FACE_NOT_DETECTED"


def test_unknown_event_type_uses_default_duration():
    d = TemporalDebouncer({}, default_seconds=1.0)
    assert d.update("HEAD_TURN", True, 0.0) is None
    assert d.update("HEAD_TURN", False, 0.5) is None
    assert d.update("HEAD_TURN", True, 0.6) is None
    assert d.update("HEAD_TURN", True, 1.7) == "HEAD_TURN"


def test_per_session_state_is_isolated():
    d = TemporalDebouncer({"GAZE_AWAY": 1.0})
    assert d.update("GAZE_AWAY", True, 0.0, session="a") is None
    assert d.update("GAZE_AWAY", True, 1.1, session="b") is None
    assert d.update("GAZE_AWAY", True, 1.1, session="a") == "GAZE_AWAY"


def test_reset_clears_state():
    d = TemporalDebouncer({"GAZE_AWAY": 1.0})
    assert d.update("GAZE_AWAY", True, 0.0) is None
    d.reset()
    assert d.update("GAZE_AWAY", True, 0.1) is None
    assert d.update("GAZE_AWAY", True, 1.2) == "GAZE_AWAY"


@pytest.mark.parametrize("yaw,expected", [(0.0, 0.0), (30.0, 30.0), (-30.0, -30.0)])
def test_head_turn_classification_boundary(yaw, expected):
    from temporal import is_head_turn_over_threshold

    assert is_head_turn_over_threshold(yaw) == (abs(expected) > 30.0)
