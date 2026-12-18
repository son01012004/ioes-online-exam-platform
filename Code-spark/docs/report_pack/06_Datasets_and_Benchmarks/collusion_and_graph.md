# Collusion & Graph Analysis

Nguồn: [`collusion_benchmark.json`](collusion_benchmark.json), [`cheating_network_metrics.json`](cheating_network_metrics.json). Dataset: [`mcq_collusion`](DATASET_DESCRIPTIONS.md) và `cheating_networks`.

## 1. Phát hiện gian lận trùng đáp án

Thiết bị: 600 thí sinh × 60 câu trắc nghiệm, 12 cặp gian lận đã biết (`cheat_pairs.csv`). chi tiết cột responses/answer_key.

| Thuật toán | ROC-AUC | P@12 | P@24 | P@60 | R@12 | R@24 | R@60 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Naive Exact-Match | 0,9816 | 0,0833 | 0,0833 | 0,0333 | 0,0833 | 0,1667 | 0,1667 |
| Ability-Conditioned Wrong-Answer Z-score | **0,9876** | **0,75** | 0,375 | 0,15 | **0,75** | 0,75 | 0,75 |

Ý nghĩa: trong 12 cặp gian lận thực sự, phương pháp mới tìm được 9 cặp ở top-12 (so với 1 cặp của exact-match). Cải tiến chính đến từ việc **điều kiện hóa theo năng lực thí sinh**: hai thí sinh cùng sai một câu khó là bất thường hơn hai người cùng sai câu dễ; exact-match không phân biệt được điều này. Kết quả được phục vụ qua endpoint `GET /analytics/answer-overlap` với các trường `sharedQuestions`, `matchingAnswers`, `wrongMatchingAnswers`, `overlapRate`, `suspicionScore`.

![So sánh ROC collusion](charts/02_collusion_roc_comparison.png)

## 2. Phân tích mạng lưới gian lận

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
- `S102`: degree 0,05025; betweenness 0,01177; PageRank 0,02613.
- `S041`: degree 0,04020; betweenness 0,01736; PageRank 0,02672.
- `S156`: degree 0,04020; betweenness 0,01846; PageRank 0,02158.

Modularity 0,7667 cho thấy cấu trúc cộng đồng rất rõ: các cặp gian lận không phân tán ngẫu nhiên mà gom thành cụm. Đây là cơ sở để ưu tiên điều tra theo cụm thay vì xử lý từng cặp.

![Mạng lưới gian lận](charts/03_cheating_network_graph.png)

## 3. Liên hệ với hệ thống

- Dữ liệu đầu vào của collusion là `quiz_submissions` + `answers` trong `exam_db` thật (xem [`exam_db_schema.json`](exam_db_schema.json)).
- `answer-overlap` được bảo vệ RBAC: Admin/Instructor được phép (200), Student bị từ chối 403 (case J5a).
- Cả hai phân tích đều chạy streaming theo từng cặp/batch để tránh tràn RAM (Phase 1).
