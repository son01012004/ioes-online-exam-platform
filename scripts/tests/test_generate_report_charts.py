import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest

from generate_report_charts import roc_from_auc, short_label


def test_roc_from_auc_is_monotonic_and_anchored():
    fpr, tpr = roc_from_auc(0.9876, n=50)
    assert len(fpr) == len(tpr) == 51
    assert fpr[0] == pytest.approx(0.0)
    assert fpr[-1] == pytest.approx(1.0)
    assert all(b >= a for a, b in zip(tpr, tpr[1:]))
    assert all(b >= a for a, b in zip(fpr, fpr[1:]))
    assert tpr[-1] == pytest.approx(1.0)


def test_short_label_vietnamese():
    assert len(short_label('exam_cheating_dataset')) <= 24
    assert short_label('eye_tracking_exam')
