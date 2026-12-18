#!/usr/bin/env python3
"""Extended collusion benchmark (4 methods + bootstrap CI) and network analysis."""

from __future__ import annotations

import csv
import itertools
import json
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import networkx as nx
import numpy as np
from sklearn.metrics import average_precision_score, f1_score, precision_score, recall_score, roc_auc_score

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT.parent / "data/raw/mcq_collusion"
NET = ROOT.parent / "data/raw/cheating_networks"
OUT_DIR = ROOT / "docs/report_pack/06_Datasets_and_Benchmarks"
SEED = 42
K = 12
N_BOOT = 1000


def load_data():
    with (DATA / "responses.csv").open() as fh:
        rows = list(csv.DictReader(fh))
    students = [row["student_id"] for row in rows]
    questions = [c for c in rows[0] if c != "student_id"]
    answers = {row["student_id"]: [row[q] for q in questions] for row in rows}
    with (DATA / "answer_key.csv").open() as fh:
        key = {row["question"]: row["correct_option"] for row in csv.DictReader(fh)}
    correct = [key[q] for q in questions]
    with (DATA / "cheat_pairs.csv").open() as fh:
        cheat = {(row["source_id"], row["copier_id"]) for row in csv.DictReader(fh)}
    return students, questions, answers, correct, cheat


def features(students, answers, correct):
    ability = {s: np.mean([a == c for a, c in zip(answers[s], correct)]) for s in students}
    out = {}
    for i, j in itertools.combinations(students, 2):
        ai, aj = answers[i], answers[j]
        same = [k for k in range(len(ai)) if ai[k] == aj[k]]
        wrong_same = [k for k in same if ai[k] != correct[k]]
        wrong_i = {k for k, a in enumerate(ai) if a != correct[k]}
        wrong_j = {k for k, a in enumerate(aj) if a != correct[k]}
        union = wrong_i | wrong_j
        cosine = len(wrong_same) / np.sqrt(max(len(wrong_i) * len(wrong_j), 1))
        expected = sum((1 - ability[i]) * (1 - ability[j]) for _ in range(len(ai)))
        variance = max(expected * (1 - expected / len(ai)), 1e-9)
        zscore = (len(wrong_same) - expected) / np.sqrt(variance)
        out[(i, j)] = {
            "exact": len(same) / len(ai),
            "jaccard": len(wrong_same) / len(union) if union else 0.0,
            "cosine": float(cosine),
            "zscore": float(zscore),
        }
    return out


def main():
    students, questions, answers, correct, cheat = load_data()
    feats = features(students, answers, correct)
    pairs = list(feats)
    y = np.array([1 if pair in cheat or pair[::-1] in cheat else 0 for pair in pairs])
    rng = np.random.default_rng(SEED)
    result = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "seed": SEED,
        "students": len(students), "questions": len(questions), "known_cheat_pairs": int(y.sum()),
        "pairs_scored": len(pairs), "bootstrap_resamples": N_BOOT,
        "bootstrap_sample_size": min(len(pairs), 2000), "k": K,
        "methods": {},
    }
    for method in ("exact", "jaccard", "cosine", "zscore"):
        scores = np.array([feats[p][method] for p in pairs], dtype=np.float64)
        auc = roc_auc_score(y, scores)
        boot = []
        for _ in range(N_BOOT):
            idx = rng.integers(0, len(y), min(len(y), 2000))
            if len(np.unique(y[idx])) == 2:
                boot.append(roc_auc_score(y[idx], scores[idx]))
        order = np.argsort(-scores)
        top = y[order[:K]]
        result["methods"][method] = {
            "roc_auc": round(float(auc), 4),
            "roc_auc_ci95": [round(float(np.percentile(boot, 2.5)), 4),
                              round(float(np.percentile(boot, 97.5)), 4)],
            "pr_auc": round(float(average_precision_score(y, scores)), 4),
            "precision_at_12": round(float(precision_score(y[order[:K]], top, zero_division=0)), 4),
            "recall_at_12": round(float(recall_score(y[order[:K]], top, zero_division=0)), 4),
            "f1_at_12": round(float(f1_score(y[order[:K]], top, zero_division=0)), 4),
        }

    G = nx.Graph()
    with (NET / "student_nodes.csv").open() as fh:
        for row in csv.DictReader(fh):
            G.add_node(row["student_id"])
    edge_types = Counter()
    with (NET / "cheating_network_edges.csv").open() as fh:
        for row in csv.DictReader(fh):
            G.add_edge(row["source"], row["target"], edge_type=row["edge_type"])
            edge_types[row["edge_type"]] += 1
    degree = nx.degree_centrality(G)
    between = nx.betweenness_centrality(G)
    pagerank = nx.pagerank(G)
    top10 = []
    for node, _ in sorted(degree.items(), key=lambda kv: -kv[1])[:10]:
        types = {data["edge_type"] for _, _, data in G.edges(node, data=True)}
        top10.append({
            "student_id": node,
            "degree": round(degree[node], 5),
            "betweenness": round(between[node], 5),
            "pagerank": round(pagerank[node], 5),
            "edge_type_count": len(types),
            "edge_types": sorted(types),
        })
    result["network"] = {
        "nodes": G.number_of_nodes(), "edges": G.number_of_edges(),
        "edge_types": dict(edge_types),
        "modularity": round(float(nx.community.modularity(
            G, nx.community.louvain_communities(G, seed=42))), 4),
        "top10_risk": top10,
    }
    (OUT_DIR / "collusion_extended_eval.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (OUT_DIR / "cheating_network_extended.json").write_text(
        json.dumps({"generated_at": result["generated_at"], **result["network"]},
                   ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
