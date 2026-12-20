import math

import numpy as np

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from main import get_head_pose, PITCH_DOWN, YAW_SIDE, ROLL_SIDE


class _Point:
    def __init__(self, x, y):
        self.x = x
        self.y = y


def _landmarks_for_angles(yaw=0.0, pitch=0.0, roll=0.0):
    """Project the canonical model points with a simple rotation so solvePnP can recover angles."""
    from main import LANDMARK_IDS, MODEL_POINTS_3D

    yaw, pitch, roll = map(math.radians, (yaw, pitch, roll))
    cy, sy = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)
    cr, sr = math.cos(roll), math.sin(roll)
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    rx = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    rz = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
    rot = ry @ rx @ rz

    w, h, focal = 640, 480, 640.0
    points = [_Point(0.5, 0.5) for _ in range(478)]
    for idx, xyz in zip(LANDMARK_IDS, MODEL_POINTS_3D):
        x, y, z = rot @ xyz
        z += 500.0
        points[idx] = _Point((focal * x / z + w / 2) / w, (focal * y / z + h / 2) / h)
    return points


def test_default_head_pose_thresholds_match_thesis():
    assert (PITCH_DOWN, YAW_SIDE, ROLL_SIDE) == (25.0, 30.0, 25.0)


def test_get_head_pose_returns_pitch_yaw_roll():
    pose = get_head_pose(_landmarks_for_angles(yaw=20, pitch=10, roll=5), (480, 640))
    assert pose is not None
    assert set(pose) == {"pitch", "yaw", "roll"}
    assert all(isinstance(v, float) for v in pose.values())


def test_get_head_pose_detects_side_turn_over_threshold():
    pose = get_head_pose(_landmarks_for_angles(yaw=35), (480, 640))
    assert pose is not None
    assert abs(pose["yaw"]) > 30.0


def test_get_head_pose_detects_downward_pitch_over_threshold():
    pose = get_head_pose(_landmarks_for_angles(pitch=30), (480, 640))
    assert pose is not None
    assert abs(pose["pitch"]) > 25.0
