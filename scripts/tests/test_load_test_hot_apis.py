import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest

from load_test_hot_apis import percentile, summarize


def test_percentile_interpolates():
    values = [1, 2, 3, 4, 100]
    assert percentile(values, 0.5) == 3
    assert percentile(values, 0.95) == pytest.approx(80.8)
    assert percentile([], 0.95) == 0.0


def test_summarize_returns_metrics():
    samples = [
        {"latency_ms": 10, "status": 200},
        {"latency_ms": 20, "status": 200},
        {"latency_ms": 30, "status": 500},
    ]
    out = summarize(samples, duration_sec=1.0)
    assert out["rps"] == 3.0
    assert out["avg_ms"] == 20.0
    assert out["p50_ms"] == 20.0
    assert out["error_rate_pct"] == pytest.approx(33.33, abs=0.01)
    assert out["status_distribution"] == {"200": 2, "500": 1}
