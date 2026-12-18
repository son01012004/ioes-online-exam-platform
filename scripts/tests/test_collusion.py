import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import networkx as nx
import numpy as np

from run_collusion_and_graph_analysis import (
    ability_conditioned_score,
    exact_match_pairs,
    precision_at_k,
    recall_at_k,
    roc_auc,
    top_graph_nodes,
)


def test_exact_match_pairs_counts_agreements():
    responses = {1: list("AAAA"), 2: list("AAAA"), 3: list("BBBB")}
    pairs = exact_match_pairs(responses)
    assert pairs[(1, 2)]["matches"] == 4
    assert pairs[(1, 2)]["agreement"] == 1.0
    assert pairs[(1, 3)]["matches"] == 0


def test_ability_conditioned_score_penalizes_wrong_answer_agreement():
    # Both students get the same three questions wrong in the same way.
    responses = {1: list("ABCX"), 2: list("ABCX")}
    key = list("ABCD")
    wrong_pairs = {(1, 2)}
    score = ability_conditioned_score(responses, key, wrong_pairs)
    assert score[(1, 2)]["wrong_match_rate"] == 1.0
    assert score[(1, 2)]["z_score"] > 0


def test_ability_conditioned_score_does_not_reward_common_correct_answers():
    responses = {1: list("ABCD"), 2: list("ABCD")}
    key = list("ABCD")
    score = ability_conditioned_score(responses, key, set())
    assert score[(1, 2)]["wrong_match_rate"] == 0.0


def test_roc_auc_perfect_and_random():
    assert roc_auc([1, 1, 0, 0], [0.9, 0.8, 0.2, 0.1]) == 1.0
    assert abs(roc_auc([1, 0], [0.5, 0.5]) - 0.5) < 1e-9


def test_precision_recall_at_k():
    assert precision_at_k([1, 0, 1], [1, 2, 3], k=2) == 0.5
    assert recall_at_k([1, 0, 1], [1, 2, 3], k=2) == 0.5


def test_top_graph_nodes_ranks_by_degree():
    g = nx.Graph()
    g.add_edges_from([("a", "b"), ("a", "c"), ("b", "c"), ("d", "e")])
    result = top_graph_nodes(g, top_n=2)
    assert result[0]["node"] in ("a", "b", "c")
    assert result[0]["degree"] >= result[1]["degree"]
