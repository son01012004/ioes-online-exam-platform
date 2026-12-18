#!/usr/bin/env python3
"""Correct top-12 metrics and rebuild network with all 200 student nodes."""

from __future__ import annotations

import csv
import importlib.util
import json
from datetime import datetime, timezone
from pathlib import Path

import networkx as nx
import numpy as np
from sklearn.metrics import average_precision_score, roc_auc_score

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / "docs/report_pack/06_Datasets_and_Benchmarks"
SCRIPT = ROOT / "scripts/phase5/eval_collusion_network_extended.py"
NET = ROOT.parent / "data/raw/cheating_networks"


def load_module():
    spec = importlib.util.spec_from_file_location("collusion_ext", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main() -> None:
    module = load_module()
    result = json.loads((BASE / "collusion_extended_eval.json").read_text(encoding="utf-8"))
    students, _, answers, correct, cheat = module.load_data()
    feats = module.features(students, answers, correct)
    pairs = list(feats)
    y = np.array([1 if pair in cheat or pair[::-1] in cheat else 0 for pair in pairs])
    for method in ("exact", "jaccard", "cosine", "zscore"):
        scores = np.array([feats[p][method] for p in pairs], dtype=np.float64)
        top = y[np.argsort(-scores)[:12]]
        p = float(top.sum()) / 12
        r = float(top.sum()) / max(1, int(y.sum()))
        result["methods"][method].update({
            "precision_at_12": round(p, 4),
            "recall_at_12": round(r, 4),
            "f1_at_12": round(2 * p * r / (p + r), 4) if p + r else 0.0,
            "pr_auc": round(float(average_precision_score(y, scores)), 4),
            "roc_auc": round(float(roc_auc_score(y, scores)), 4),
        })

    graph = nx.Graph()
    with (NET / "student_nodes.csv").open(encoding="utf-8") as fh:
        graph.add_nodes_from(row["student_id"] for row in csv.DictReader(fh))
    edge_types = {}
    with (NET / "cheating_network_edges.csv").open(encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            graph.add_edge(row["source"], row["target"], edge_type=row["edge_type"])
            edge_types[row["edge_type"]] = edge_types.get(row["edge_type"], 0) + 1
    degree = nx.degree_centrality(graph)
    between = nx.betweenness_centrality(graph)
    pagerank = nx.pagerank(graph)
    communities = nx.community.louvain_communities(graph)
    top10 = []
    for node, _ in sorted(degree.items(), key=lambda kv: -kv[1])[:10]:
        kinds = {data["edge_type"] for _, _, data in graph.edges(node, data=True)}
        top10.append({
            "student_id": node, "degree": round(degree[node], 5),
            "betweenness": round(between[node], 5), "pagerank": round(pagerank[node], 5),
            "edge_type_count": len(kinds), "edge_types": sorted(kinds),
        })
    network = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "nodes": graph.number_of_nodes(), "edges": graph.number_of_edges(),
        "edge_types": edge_types,
        "modularity": round(float(nx.community.modularity(graph, communities)), 4),
        "top10_risk": top10,
    }
    result["network"] = {k: v for k, v in network.items() if k != "generated_at"}
    result["generated_at"] = datetime.now(timezone.utc).isoformat()
    (BASE / "collusion_extended_eval.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (BASE / "cheating_network_extended.json").write_text(
        json.dumps(network, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"nodes": network["nodes"], "edges": network["edges"],
                      "top12": {k: {kk: v[kk] for kk in ("precision_at_12", "recall_at_12", "f1_at_12")}
                                for k, v in result["methods"].items()}}, indent=2))


if __name__ == "__main__":
    main()
