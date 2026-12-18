# Dataset — Mô tả 6 bộ dữ liệu thật

Nguồn tổng hợp: [`dataset_inventory_summary.json`](dataset_inventory_summary.json), sinh `2026-12-18T13:47:27Z`. Tổng **143.691 file / 2.461,18 MB**. Dữ liệu thô nằm ở `Code-spark/data/raw/**` (không commit trong report pack); phần này chỉ mô tả và link metadata.

## 1. Bảng tổng hợp

| # | Dataset | Nguồn/tác giả | Số file | Dung lượng | Định dạng | Nhãn/nhóm |
|---:|---|---|---:|---:|---|---|
| 1 | `hpe_360` | Li, Zhang, Huang, Xian, Li & Lee (2024), arXiv:2402.18320, v1.0 | 140.156 | 1.944,69 MB | JPG 124.450, PNG 15.678, MAT 24, TXT 4 | HPE-360 (AFLW2000-360 2.000, BIWI-360 15.678, 300W-LP-360 122.450) |
| 2 | `eye_tracking_exam` | Tobii Pro Lab exports (dữ liệu nhãn cheating/non-cheating) | 150 | 430,66 MB | CSV 150 | `cheating` (97), `non_cheating` (53) |
| 3 | `exam_cheating_dataset` | Bộ ảnh/phân loại hành vi thi (train/test) | 2.058 | 57,83 MB | JPG 2.004, PNG 54 | `train`, `test` |
| 4 | `yolo_exam_cheating` | Kaggle input `yolo-exam-cheating` (data.yaml) | 1.314 | 26,55 MB | JPG 656, TXT 657, YAML 1 | `leaning to copy`, `looking around`, `sharing answers`, `using mobile` |
| 5 | `mcq_collusion` | Tổng hợp từ dữ liệu thi trắc nghiệm (600 thí sinh × 60 câu) | 3 | 0,07 MB | CSV 3 | 12 cặp gian lận đã biết; `responses.csv` 600×60, `answer_key.csv` 60, `cheat_pairs.csv` 12 |
| 6 | `cheating_networks` | "AI & Academic Integrity Pandemonium" (dataset_summary.txt) | 10 | 1,38 MB | CSV 9, TXT 1 | 200 node, 135 liên kết gốc, 161 SCC |

![Phân bố 6 dataset](charts/01_dataset_distribution.png)

## 2. Cấu trúc và tiền xử lý

- **HPE-360**: ảnh fisheye + góc head pose ground truth; landmark tổng hợp từ GT theo quy ước `cv2.solvePnP`. Mục đích dùng trong đồ án là **validate quy ước góc**, không huấn luyện mô hình nhận diện từ đầu. Kết quả MAE 0.0° là hệ quả của cách tạo landmark.
- **eye_tracking_exam**: 150 file CSV Tobii Pro Lab với cột `Gaze X`, `Gaze Y`, `Fixation *`, `Saccade *`, `ET_*`. Đặc trưng dùng: `std(Gaze X) + std(Gaze Y)`. Đọc theo chunk để tránh tràn RAM (Phase 1).
- **exam_cheating_dataset**: ảnh JPEG/PNG chia train/test; tiền xử lý resize, normalize, augmentation nhẹ khi cần thiết trong huấn luyện mô hình phân loại hành vi.
- **yolo_exam_cheating**: cấu hình `nc: 4`; nhãn YOLO trong file `.txt`; ảnh `.jpg`. Dùng để nhận diện hành vi như dùng điện thoại/quay đầu.
- **mcq_collusion**: `responses.csv` ma trận thí sinh × câu hỏi; `answer_key.csv` đáp án đúng; `cheat_pairs.csv` ground-truth 12 cặp. Tiền xử lý streaming từng dòng + tính ability và wrong-answer overlap, không load toàn bộ ma trận vào RAM.
- **cheating_networks**: 9 CSV gồm `student_nodes.csv`, `cheating_network_edges.csv`, `network_metrics.csv`, `chatgpt_detection_results.csv` (5000), `plagiarism_cascades.csv` (439), `assignment_design_efficacy.csv` (240), `false_positive_rates.csv` (5), `ai_essay_submissions.csv` (3000), `honor_code_violations.csv`. Dùng cho phân tích graph (Louvain, PageRank).

## 3. Truy vết tới artifact

| Dataset | File kết quả | Biểu đồ |
|---|---|---|
| HPE-360, eye_tracking_exam | [`headpose_gaze_eval.json`](headpose_gaze_eval.json) | [04_gaze_roc_and_threshold.png](charts/04_gaze_roc_and_threshold.png) |
| mcq_collusion | [`collusion_benchmark.json`](collusion_benchmark.json) | [02_collusion_roc_comparison.png](charts/02_collusion_roc_comparison.png) |
| cheating_networks | [`cheating_network_metrics.json`](cheating_network_metrics.json) | [03_cheating_network_graph.png](charts/03_cheating_network_graph.png) |
| HPE-360 + debounce | [`ai_debounce_ablation.json`](ai_debounce_ablation.json) | [06_ai_debounce_ablation.png](charts/06_ai_debounce_ablation.png) |

Schema CSDL thật dùng để đối chiếu: [`exam_db_schema.json`](exam_db_schema.json).
