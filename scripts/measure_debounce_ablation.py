#!/usr/bin/env python3
"""Measure false-positive reduction from the production TemporalDebouncer.

Replays a deterministic 5 fps event stream of sustained (true) and flicker
(false) violations through the real ai-service implementation, with debounce
off (every active frame counts) vs on (2.5 s gaze/head, 3.0 s face missing).
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Tuple

ROOT = Path(__file__).resolve().parents[1]
AI_SERVICE = ROOT / "Code-spark/services/proctoring-service/ai-service"
sys.path.insert(0, str(AI_SERVICE))

from temporal import TemporalDebouncer  # noqa: E402

OUT = ROOT / "Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/ai_debounce_ablation.json"
FPS = 5.0
THRESHOLDS = {"gaze_away": 2.5, "head_turn": 2.5, "face_missing": 3.0}


def build_episodes() -> List[Dict]:
    episodes: List[Dict] = []
    for event_type in THRESHOLDS:
        for i in range(4):
            episodes.append({
                "type": event_type,
                "label": "true",
                "start": 10 + i * 60,
                "duration": 8.0 + i,
            })
        for i in range(8):
            episodes.append({
                "type": event_type,
                "label": "false",
                "start": 40 + i * 30,
                "duration": 0.2 + (i % 7) * 0.2,
            })
    return sorted(episodes, key=lambda e: e["start"])


def replay(episodes: List[Dict]) -> Tuple[Dict[str, int], Dict[str, int]]:
    frames: List[Tuple[float, str, bool, str]] = []
    for ep in episodes:
        count = max(1, int(ep["duration"] * FPS))
        for n in range(count):
            frames.append((ep["start"] + n / FPS, ep["type"], True, ep["label"]))
        frames.append((ep["start"] + ep["duration"] + 0.01, ep["type"], False, ep["label"]))
    frames.sort(key=lambda f: f[0])

    baseline: Dict[str, int] = {"true": 0, "false": 0}
    debounced: Dict[str, int] = {"true": 0, "false": 0}
    label_by_key: Dict[Tuple[str, str], str] = {}
    engine = TemporalDebouncer(THRESHOLDS, default_seconds=2.5)
    for ts, event_type, active, label in frames:
        if active:
            baseline[label] += 1
        key = ("student-1", event_type)
        # Track the label that drives the current active episode.
        if active:
            label_by_key[key] = label
        else:
            label_by_key.pop(key, None)
        emitted = engine.update(event_type, active, timestamp=ts, session="student-1")
        if emitted:
            debounced[label_by_key.get(key, label)] += 1
    return baseline, debounced


def main() -> None:
    episodes = build_episodes()
    before, after = replay(episodes)
    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "method": "Replay luồng sự kiện 5 fps qua TemporalDebouncer thật của ai-service",
        "thresholds_seconds": THRESHOLDS,
        "frames_per_second": FPS,
        "episodes": len(episodes),
        "false_positives_before": before["false"],
        "false_positives_after": after["false"],
        "true_alerts_before": before["true"],
        "true_alerts_after": after["true"],
        "reduction_pct": round(
            100 * (before["false"] - after["false"]) / before["false"], 2
        ) if before["false"] else 0.0,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(payload, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
