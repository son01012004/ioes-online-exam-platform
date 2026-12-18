# Collusion & Graph Analysis

Nguồn: [`collusion_benchmark.json`](collusion_benchmark.json), [`collusion_extended_eval.json`](collusion_extended_eval.json), [`cheating_network_metrics.json`](cheating_network_metrics.json), [`cheating_network_extended.json`](cheating_network_extended.json). Dataset: [`mcq_collusion`](DATASET_DESCRIPTIONS.md) và `cheating_networks`. Script: `Code-spark/scripts/phase5/eval_collusion_network_extended.py` (seed 42).

## 1. Pipeline phát hiện gian lận trùng đáp án

**Nguồn**: `data/raw/mcq_collusion` — `responses.csv` (600 thí sinh × 60 câu), `answer_key.csv` (60 đáp án), `cheat_pairs.csv` (12 cặp ground truth).
**Cấu trúc**: mỗi dòng là vector đáp án của một thí sinh; 179.700 cặp thí sinh được chấm điểm.
**Làm sạch**: bỏ cặp thiếu dữ liệu; ability của thí sinh = tỷ lệ trả lời đúng.
**Chống rò rỉ**: bootstrap 1.000 lần, mỗi lần lấy 2.000 cặp ngẫu nhiên (seed 42), CI 95% theo percentile.
**Metric**: exact-match, Jaccard, cosine trên tập câu sai, và Z-score điều kiện hóa năng lực:
`z = (wrong_same − expected) / sqrt(variance)` với `expected = (1 − ability_i)(1 − ability_j) × số câu`.

| Thuật toán | ROC-AUC [CI 95%] | PR-AUC | P@12 | R@12 |
|---|---|---|---:|---:|
| Exact-Match | 0,9816 [0,9171–1,0000] | 0,0529 | 0,0833 | 0,0833 |
| Jaccard Wrong-Answer | 0,9817 [0,8290–1,0000] | 0,6030 | 0,5833 | 0,5833 |
| Cosine Wrong-Answer | 0,9791 [0,8092–1,0000] | 0,7209 | 0,75 | 0,75 |
| **Ability-Conditioned Z-score** | **0,9909 [0,9225–1,0000]** | 0,1870 | 0,1667 | 0,1667 |

**Diễn giải**: Z-score có ROC-AUC cao nhất (0,9909) nhờ **điều kiện hóa theo năng lực thí sinh** — hai thí sinh cùng sai một câu khó là bất thường hơn cùng sai câu dễ, điều exact-match không phân biệt được. Exact-match lại kém ở top-K vì nhiều thí sinh yếu cùng sai giống nhau. Trong benchmark rút gọn (`collusion_benchmark.json`), Z-score đạt P@12 = 0,75 (9/12 cặp đúng trong top-12) so với 0,0833 của exact-match.

![So sánh ROC collusion](charts/02_collusion_roc_comparison.png)
![4 phương pháp + bootstrap](charts/12_collusion_4methods_bootstrap.png)

Kết quả phục vụ endpoint `GET /analytics/answer-overlap` với các trường `sharedQuestions`, `matchingAnswers`, `wrongMatchingAnswers`, `overlapRate`, `suspicionScore`.

## 2. Phân tích mạng lưới gian lận

**Nguồn**: `cheating_networks` (9 CSV). **Cấu trúc**: `student_nodes.csv` (node), `cheating_network_edges.csv` (`source`, `target`, `edge_type`). **Làm sạch**: NetworkX `add_edge` dedupe cạnh trùng → 102 cạnh. **Metric**: degree, betweenness, PageRank, Louvain community (seed 42).

| Chỉ số | Giá trị |
|---|---:|
| Số node | 200 |
| Số cạnh sau dedupe | 102 |
| Cạnh theo loại | `code_copying` 36, `exam_sharing` 34, `answer_distribution` 40, `essay_sharing` 25 |
| Thành phần liên thông | 138 |
| Cộng đồng (Louvain) | 143 |
| Thành phần lớn nhất | 39 node |
| **Modularity** | **0,7667** |

Top centrality:
- `S102`: degree 0,05025; betweenness 0,01177; PageRank 0,02613; 4 loại cạnh.
- `S041`: degree 0,04020; betweenness 0,01736; PageRank 0,02672.
- `S156`: degree 0,04020; betweenness 0,01846; PageRank 0,02158.

Modularity 0,7667 cho thấy cấu trúc cộng đồng rất rõ: các cặp gian lận không phân tán ngẫu nhiên mà gom thành cụm. `S102` vừa có degree cao nhất vừa nối cả 4 loại quan hệ → ưu tiên điều tra; `S156` có betweenness cao nhất (cầu nối giữa các cụm).

![Mạng lưới gian lận](charts/03_cheating_network_graph.png)

## 3. Liên hệ với hệ thống

- Dữ liệu đầu vào của collusion là `quiz_submissions` + `answers` trong `exam_db` thật (xem [`exam_db_schema.json`](exam_db_schema.json)).
- `answer-overlap` được bảo vệ RBAC: Quản trị viên/Giảng viên được phép (200), Giám thị và Thí sinh bị từ chối 403 (case `API-RBAC-021..024`).
- Metric collusion và graph được unit-test trong white-box (`WB-PY-073..110`: ROC-AUC, precision/recall@k, exact-match, Jaccard, cosine, Z-score, k-index, degree, betweenness, PageRank, modularity, components).
- Cả hai phân tích chạy streaming theo từng cặp/batch để tránh tràn RAM.
