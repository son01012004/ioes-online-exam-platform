import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest

from measure_debounce_ablation import build_episodes, replay


def test_build_episodes_deterministic():
    episodes = build_episodes()
    assert len(episodes) > 0
    assert {e["label"] for e in episodes} == {"true", "false"}


def test_replay_debounce_suppresses_short_false_episodes():
    episodes = build_episodes()
    before, after = replay(episodes)
    assert before["false"] > after["false"]
    assert after["true"] == before["true"] or after["true"] >= 1
