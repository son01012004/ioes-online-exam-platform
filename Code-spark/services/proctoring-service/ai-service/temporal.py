"""Temporal debounce for proctoring violations.

An event is emitted only after a suspicious condition persists continuously
for the configured number of seconds, and at most once per continuous episode.
All state is per-session. Memory is bounded: at most one state entry per
(event type, session) that has been seen recently.
"""

import time
from typing import Dict, Optional, Tuple


class TemporalDebouncer:
    def __init__(
        self,
        durations: Dict[str, float],
        default_seconds: float = 2.5,
        now_fn=None,
    ):
        self.durations = dict(durations)
        self.default_seconds = default_seconds
        self._now = now_fn or time.monotonic
        # (session, event_type) -> (start_time, emitted)
        self._states: Dict[Tuple[str, str], Tuple[float, bool]] = {}

    def update(
        self, event_type: str, active: bool, timestamp: Optional[float] = None, session: str = "default"
    ) -> Optional[str]:
        now = self._now() if timestamp is None else timestamp
        key = (session, event_type)
        if not active:
            self._states.pop(key, None)
            return None

        start, emitted = self._states.get(key, (now, False))
        required = self.durations.get(event_type, self.default_seconds)
        if emitted or now - start < required:
            self._states[key] = (start, emitted)
            return None

        self._states[key] = (start, True)
        return event_type

    def reset(self, session: Optional[str] = None) -> None:
        if session is None:
            self._states.clear()
        else:
            for key in [k for k in self._states if k[0] == session]:
                self._states.pop(key, None)


def is_head_turn_over_threshold(yaw: float, threshold: float = 30.0) -> bool:
    """A side turn is a sustained head rotation, not a tiny jitter."""
    return abs(yaw) > threshold
