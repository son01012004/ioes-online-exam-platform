#!/usr/bin/env python3
"""Collusion detection benchmark and cheating-network graph analysis.

Datasets (small CSVs only, streamed row by row):
- data/raw/mcq_collusion: 600 students x 60 questions, 12 labelled cheat pairs.
- data/raw/cheating_networks: 200 student nodes and 4 relationship types.

Outputs:
- Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/collusion_benchmark.json
- Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/cheating_network_metrics.json
"""

from __future__ import annotations

import argparse
import csv
import json
import math
from collections import defaultdict
from itertools import combinations
from pathlib import Path
from typing import Dict, Iterable, List, Sequence, Set, Tuple

import networkx as nx

ROOT = Path(__file__).resolve().parents[1]
MCQ_DIR = ROOT / "data" / "raw" / "mcq_collusion"
NETWORK_DIR = ROOT / "data" / "raw" / "cheating_networks"
OUT_DIR = ROOT / "Code-spark/docs/report_pack/06_Datasets_and_Benchmarks"

PairKey = Tuple[int, int]


def _rows(path: Path) -> Iterable[Dict[str, str]]:
    with path.open("r", encoding="utf-8", errors="replace", newline="") as handle:
        yield from csv.DictReader(handle)


def exact_match_pairs(responses: Dict[int, List[str]]) -> Dict[PairKey, Dict[str, float]]:
    """Naive exact-match agreement over all shared questions."""
    result: Dict[PairKey, Dict[str, float]] = {}
    for a, b in combinations(sorted(responses), 2):
        ra, rb = responses[a], responses[b]
        n = min(len(ra), len(rb))
        if n == 0:
            continue
        matches = sum(1 for i in range(n) if ra[i] == rb[i])
        result[(a, b)] = {"matches": matches, "agreement": matches / n}
    return result


def ability_conditioned_score(
    responses: Dict[int, List[str]],
    answer_key: Sequence[str],
    cheat_pairs: Set[PairKey] | None = None,
) -> Dict[PairKey, Dict[str, float]]:
    """Wrong-answer similarity with a binomial-style Z-score baseline.

    Agreement on a question where both students got it wrong is much more
    suspicious than agreement on easy questions both answered correctly.
    """
    n_questions = len(answer_key)
    ability = {
        sid: sum(1 for i, ans in enumerate(ans_list[:n_questions]) if ans == answer_key[i]) / n_questions
        for sid, ans_list in responses.items()
    }
    result: Dict[PairKey, Dict[str, float]] = {}
    for a, b in combinations(responses, 2):
        ra, rb = responses[a], responses[b]
        wrong_matches = 0
        wrong_shared = 0
        for i in range(n_questions):
            if ra[i] != answer_key[i] and rb[i] != answer_key[i]:
                wrong_shared += 1
                if ra[i] == rb[i]:
                    wrong_matches += 1
        p_baseline = max(1e-6, (1 - ability[a]) * (1 - ability[b]) * 0.25)
        variance = n_questions * p_baseline * (1 - p_baseline)
        z = (wrong_matches - n_questions * p_baseline) / math.sqrt(variance) if variance > 0 else 0.0
        result[(a, b)] = {
            "wrong_matches": wrong_matches,
            "wrong_shared": wrong_shared,
            "wrong_match_rate": wrong_matches / wrong_shared if wrong_shared else 0.0,
            "z_score": z,
        }
    return result


def roc_auc(labels: Sequence[int], scores: Sequence[float]) -> float:
    """Rank-based ROC-AUC (Mann-Whitney), handles ties via mid-ranks."""
    pairs = sorted(zip(scores, labels))
    n_pos = sum(labels)
    n_neg = len(labels) - n_pos
    if n_pos == 0 or n_neg == 0:
        return 0.5
    rank_sum = 0.0
    i = 0
    while i < len(pairs):
        j = i
        while j < len(pairs) and pairs[j][0] == pairs[i][0]:
            j += 1
        avg_rank = (i + j + 1) / 2
        rank_sum += avg_rank * sum(label for _, label in pairs[i:j])
        i = j
    return (rank_sum - n_pos * (n_pos + 1) / 2) / (n_pos * n_neg)


def precision_at_k(labels: Sequence[int], ranked_labels: Sequence[int], k: int) -> float:
    top = ranked_labels[:k]
    return sum(1 for v in top if v == 1) / k if k else 0.0


def recall_at_k(labels: Sequence[int], ranked_labels: Sequence[int], k: int) -> float:
    total = sum(1 for v in labels if v == 1)
    return sum(1 for v in ranked_labels[:k] if v == 1) / total if total else 0.0


def eval_algorithm(
    name: str, scores: Dict[PairKey, Dict[str, float]], score_key: str, truth: Set[PairKey], ks: Sequence[int]
) -> Dict[str, object]:
    ranked = sorted(scores.items(), key=lambda kv: kv[1][score_key], reverse=True)
    labels = [1 if pair in truth else 0 for pair, _ in ranked]
    values = [float(item[score_key]) for _, item in ranked]
    return {
        "algorithm": name,
        "roc_auc": round(roc_auc(labels, values), 4),
        "precision_at_k": {f"P@{k}": round(precision_at_k(labels, labels, k), 4) for k in ks},
        "recall_at_k": {f"R@{k}": round(recall_at_k(labels, labels, k), 4) for k in ks},
        "top_pairs": [
            {
                "source": pair[0],
                "copier": pair[1],
                "score": round(float(item[score_key]), 4),
                "is_known_cheat": pair in truth,
            }
            for pair, item in ranked[:20]
        ],
    }


def run_mcq_benchmark() -> Dict[str, object]:
    key_rows = list(_rows(MCQ_DIR / "answer_key.csv"))
    answer_key = [row["correct_option"] for row in key_rows]
    responses: Dict[int, List[str]] = {}
    for row in _rows(MCQ_DIR / "responses.csv"):
        student = int(row["student_id"])
        responses[student] = [row[f"q{i}"] for i in range(1, len(answer_key) + 1)]
    truth: Set[PairKey] = set()
    for row in _rows(MCQ_DIR / "cheat_pairs.csv"):
        a, b = int(row["source_id"]), int(row["copier_id"])
        truth.add((min(a, b), max(a, b)))

    naive = exact_match_pairs(responses)
    ability = ability_conditioned_score(responses, answer_key, truth)
    ks = (12, 24, 60)
    return {
        "dataset": "mcq_collusion",
        "students": len(responses),
        "questions": len(answer_key),
        "known_cheat_pairs": len(truth),
        "algorithms": [
            eval_algorithm("naive_exact_match", naive, "agreement", truth, ks),
            eval_algorithm("ability_conditioned_wrong_answer_zscore", ability, "z_score", truth, ks),
        ],
    }


def top_graph_nodes(graph: nx.Graph, top_n: int = 10) -> List[Dict[str, object]]:
    degree = nx.degree_centrality(graph)
    between = nx.betweenness_centrality(graph, normalized=True)
    pagerank = nx.pagerank(graph)
    nodes = []
    for node in sorted(graph.nodes(), key=lambda n: degree[n], reverse=True)[:top_n]:
        nodes.append(
            {
                "node": node,
                "degree": round(degree[node], 5),
                "degree_centrality": round(degree[node], 5),
                "betweenness_centrality": round(between[node], 5),
                "pagerank": round(pagerank[node], 5),
            }
        )
    return nodes


def run_network_analysis() -> Dict[str, object]:
    graph = nx.Graph()
    for row in _rows(NETWORK_DIR / "student_nodes.csv"):
        graph.add_node(row["student_id"], year=row["year"], major=row["major"], gpa=row["gpa"])
    edges = defaultdict(int)
    for row in _rows(NETWORK_DIR / "cheating_network_edges.csv"):
        graph.add_edge(row["source"], row["target"], edge_type=row["edge_type"], confidence=float(row["confidence"]))
        edges[row["edge_type"]] += 1

    components = sorted(nx.connected_components(graph), key=len, reverse=True)
    communities = nx.community.greedy_modularity_communities(graph)
    return {
        "dataset": "cheating_networks",
        "nodes": graph.number_of_nodes(),
        "edges": graph.number_of_edges(),
        "edge_types": dict(edges),
        "top_central_nodes": top_graph_nodes(graph),
        "connected_components": len(components),
        "largest_component_size": len(components[0]),
        "communities": len(communities),
        "largest_communities": [sorted(c)[:20] for c in communities[:3]],
        "modularity": round(nx.community.modularity(graph, communities), 4),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--skip-graph", action="store_true")
    args = parser.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    benchmark = run_mcq_benchmark()
    (OUT_DIR / "collusion_benchmark.json").write_text(
        json.dumps(benchmark, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print("Wrote collusion_benchmark.json")
    print(json.dumps({"algorithms": [(a["algorithm"], a["roc_auc"]) for a in benchmark["algorithms"]]}))

    if not args.skip_graph:
        metrics = run_network_analysis()
        (OUT_DIR / "cheating_network_metrics.json").write_text(
            json.dumps(metrics, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        print("Wrote cheating_network_metrics.json")
        print(json.dumps({"nodes": metrics["nodes"], "components": metrics["connected_components"],
                          "communities": metrics["communities"], "modularity": metrics["modularity"]}))


if __name__ == "__main__":
    main()
