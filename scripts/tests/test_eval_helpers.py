import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from eval_head_pose_and_gaze import (
    gaze_features_from_rows,
    parse_hpe_label,
    projected_landmarks,
    solve_angles,
    stratified_indices,
)


def test_parse_hpe_label_streaming_format():
    row = "AFW/img.jpg\t1.5\t2.5\t-3.0\t0.2\t70.0\n"
    parsed = parse_hpe_label(row)
    assert parsed == {
        "path": "AFW/img.jpg",
        "yaw": 1.5,
        "roll": 2.5,
        "pitch": -3.0,
        "rho": 0.2,
        "theta": 70.0,
    }


def test_stratified_indices_are_bounded_and_reproducible():
    groups = {"a": [0, 1, 2, 3, 4], "b": [5, 6, 7, 8, 9]}
    first = stratified_indices(groups, total=4, seed=42)
    second = stratified_indices(groups, total=4, seed=42)
    assert first == second
    assert len(first) == 4
    assert len(set(first)) == 4
    assert all(0 <= i < 10 for i in first)


def test_gaze_features_from_rows_computes_dispersion():
    rows = [
        {"ET_GazeLeftx": "0.1", "ET_GazeLefty": "0.2", "Gaze X": "0.1", "Gaze Y": "0.2"},
        {"ET_GazeLeftx": "0.9", "ET_GazeLefty": "0.8", "Gaze X": "0.9", "Gaze Y": "0.8"},
    ]
    feats = gaze_features_from_rows(rows)
    assert feats["sample_count"] == 2
    assert feats["gaze_x_std"] > 0.3
    assert feats["gaze_y_std"] > 0.3


def test_solve_pnp_recovers_projected_angles():
    landmarks = projected_landmarks(640, 480, yaw=35, roll=15, pitch=25)
    recovered = solve_angles(landmarks, 640, 480)
    assert recovered is not None
    for angle, expected in (("yaw", 35), ("pitch", 25), ("roll", 15)):
        assert abs(recovered[angle] - expected) < 1.0
