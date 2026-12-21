# Dataset — Mô tả 6 bộ dữ liệu thật và Data Processing Pipeline A–Z

Nguồn tổng hợp: [`dataset_inventory_summary.json`](dataset_inventory_summary.json), sinh `2026-12-18T13:47:27Z`. Tổng **143.691 file / 2.461,18 MB**. Dữ liệu thô nằm ở `Code-spark/data/raw/**` (không commit trong report pack); phần này mô tả, link metadata và phác thảo pipeline từ nguồn đến mô hình.

## 1. Bảng tổng hợp

| # | Dataset | Nguồn/tác giả | Số file | Dung lượng | Định dạng | Nhãn/nhóm |
|---:|---|---|---:|---:|---|---|
| 1 | `hpe_360` | Li, Zhang, Huang, Xian, Li & Lee (2024), arXiv:2402.18320, v1.0 | 140.156 | 1.944,69 MB | JPG 124.450, PNG 15.678, MAT 24, TXT 4 | HPE-360 (AFLW2000-360 2.000, BIWI-360 15.678, 300W-LP-360 122.450) |
| 2 | `eye_tracking_exam` | Tobii Pro Lab exports (nhãn cheating/non-cheating) | 150 | 430,66 MB | CSV 150 | `cheating` (97), `non_cheating` (53) |
| 3 | `exam_cheating_dataset` | Bộ ảnh/phân loại hành vi thi (train/test) | 2.058 | 57,83 MB | JPG 2.004, PNG 54 | `train`, `test` |
| 4 | `yolo_exam_cheating` | Kaggle input `yolo-exam-cheating` (data.yaml) | 1.314 | 26,55 MB | JPG 656, TXT 657, YAML 1 | `leaning to copy`, `looking around`, `sharing answers`, `using mobile` |
| 5 | `mcq_collusion` | Tổng hợp từ dữ liệu thi trắc nghiệm (600 thí sinh × 60 câu) | 3 | 0,07 MB | CSV 3 | 12 cặp gian lận đã biết; `responses.csv` 600×60, `answer_key.csv` 60, `cheat_pairs.csv` 12 |
| 6 | `cheating_networks` | "AI & Academic Integrity Pandemonium" (dataset_summary.txt) | 10 | 1,38 MB | CSV 9, TXT 1 | 200 node, 135 liên kết gốc, 161 SCC |

## 2. Data Processing Pipeline A–Z

Sơ đồ chung: **nguồn → cấu trúc → làm sạch/MD5 dedup → chống rò rỉ (GroupKFold/stratified seed=42) → augmentation → hyperparameter → nạp model trong code IOES**. Seed 42 dùng cho mọi chia tập, augmentation, training, bootstrap và graph community.

### A. Nguồn (ingestion)
- `hpe_360`: ảnh fisheye + nhãn yaw/pitch/roll/rho/theta; stream từng ảnh, không nạp toàn bộ 140.156 file vào RAM.
- `eye_tracking_exam`: 150 CSV Tobii Pro Lab, cột `Gaze X`, `Gaze Y`, `Fixation *`, `Saccade *`, `ET_TimeSignal`; đọc theo chunk.
- `exam_cheating_dataset`: ảnh JPEG/PNG đã gán nhãn 5 hành vi.
- `yolo_exam_cheating`: ảnh JPG + nhãn YOLO TXT + `data.yaml` (`nc: 4`).
- `mcq_collusion`: `responses.csv` (thí sinh × câu), `answer_key.csv`, `cheat_pairs.csv`.
- `cheating_networks`: 9 CSV về node/cạnh/metric mạng học thuật.

### B. Cấu trúc (schema hóa)
- HPE-360: ảnh + nhãn góc; quy ước thứ tự GT là yaw/pitch/roll.
- Eye-tracking: mỗi file là một phiên; cửa sổ trượt 45 dòng → mẫu.
- YOLO: `images/` + `labels/` trong `data.yaml`; 4 class theo thư mục.
- Phân loại hành vi: thư mục theo tên class; test/images không có nhãn class.
- Collusion: ma trận đáp án thí sinh × câu + đáp án đúng + tập cặp ground truth.
- Graph: `student_nodes.csv`, `cheating_network_edges.csv` (`source`, `target`, `edge_type`).

### C. Làm sạch và MD5 dedup
- YOLO: 656 ảnh thô, **586 ảnh trùng MD5** bị loại, 1 ảnh thiếu nhãn, 2 nhãn mồ côi → **69 ảnh duy nhất** (56 train / 13 val). Nhãn gốc phần lớn single-class.
- Phân loại hành vi: 1.562 ảnh có nhãn, **11 ảnh trùng MD5** bị loại; 496 ảnh test không nhãn chỉ báo cáo số lượng.
- Eye-tracking: bỏ dòng thiếu/không parse được `Gaze X/Y/ET_TimeSignal`; 145/150 file còn dữ liệu hợp lệ → 14.349 window.
- Collusion: 600 thí sinh × 60 câu, 179.700 cặp được chấm điểm, 12 cặp nhãn.
- Graph: NetworkX `add_edge` tự dedupe cạnh trùng → 102 cạnh từ dữ liệu gốc.

### D. Chống rò rỉ dữ liệu (leakage prevention)
- `GroupKFold(5)` với **group = tên file CSV/thí sinh** cho eye-tracking: cùng một thí sinh không xuất hiện ở cả train và test.
- Stratified split 80/10/10 seed 42 cho classifier hành vi; stratified 80/20 cho YOLO.
- Collusion bootstrap: 1.000 lần lấy mẫu lại (mỗi lần 2.000 cặp) seed 42 để ước lượng CI 95%.

### E. Augmentation
- YOLO: **tắt augmentation** vì tập chỉ còn 69 ảnh sau dedup (tránh overfit trên biến thể tổng hợp).
- Classifier hành vi: resize 224×224, normalize ImageNet (`mean=[0.485,0.456,0.406]`, `std=[0.229,0.224,0.225]`), xoay/lật nhẹ khi huấn luyện.

### F. Hyperparameter
- YOLOv8n: 50 epoch, batch 8, imgsz 640, patience 15, workers 2, device CUDA (AMP tự tắt trên GTX 1650), resume theo chunk (~120 s/lệnh).
- Classifier: AdamW + cosine LR + class weights, batch 16, 224×224, early-stopping patience 5; ResNet18 chạy 8 epoch, MobileNetV3-Small chạy 15 epoch (theo JSON đánh giá).
- Eye-tracking: LogisticRegression `max_iter=2000`, RandomForest `n_estimators=200, max_depth=8`, HistGradientBoosting `max_iter=150` (thay LightGBM khi không cài được).
- Collusion: chọn top-K với K=12; graph dùng Louvain seed 42.

### G. Nạp model trong code IOES
- `YOLO_CUSTOM_WEIGHTS`: `proctoring-service/src/services/yoloModelConfig.js` → `resolveWeightsConfig(custom, base)` trim biến môi trường, bật cờ `enabled` khi có giá trị và `fallback` khi rỗng.
- `model_wrappers.resolve_weights(custom_path, base_path)`: dùng weight tùy chọn **chỉ khi file tồn tại**, ngược lại quay về base `yolov8n.pt`; `load_yolo_model` đọc `AI_YOLO_WEIGHTS`.
- `behavior_classifier.py`: `BehaviorClassifier` (joblib) và `TorchBehaviorClassifier` (torchvision MobileNetV3/ResNet18) parse class từ checkpoint, fallback `normal act` khi thiếu weight.
- Eye-tracking feature: cửa sổ 45 dòng, 18 đặc trưng (mean/std/min/max/skew Gaze X,Y, `dx/dt`, `dy/dt`, tốc độ tuyệt đối, tỷ lệ ngoài màn hình, lệch tâm).
- Collusion metrics: `roc_auc`, `precision_at_k`, `recall_at_k`, `exact_match_pairs`, `jaccard`, `cosine`, `zscore`, `k_index` (kiểm thử trong `test_phase6_white_box_extended.py`).
- Graph centrality: degree, betweenness, PageRank, modularity Louvain.

## 3. Biểu đồ khoa học (15 chart)

![Phân bố 6 dataset](charts/01_dataset_distribution.png)

| Chart | Dữ liệu | Kết luận |
|---|---|---|
| `01_dataset_distribution.png` | Số file/dung lượng 6 dataset | `hpe_360` chiếm gần như toàn bộ khối lượng (140.156 file, 1.944,69 MB); 5 dataset còn lại dùng cho bài toán nhỏ và nhẹ |
| `02_collusion_roc_comparison.png` | ROC của exact-match vs ability-conditioned Z-score trên 600×60 | Z-score theo năng lực tách cặp gian lận tốt hơn exact-match (AUC 0,9876 vs 0,9816; P@12 0,75 vs 0,083) |
| `03_cheating_network_graph.png` | 200 node, 102 cạnh, Louvain | Mạng có cấu trúc cụm rõ (modularity 0,7667); ưu tiên điều tra theo cụm thay vì từng cặp |
| `04_gaze_roc_and_threshold.png` | ROC gaze dispersion (150 phiên) | Gaze đơn lẻ gần ngẫu nhiên (AUC 0,5182) → không đủ làm tín hiệu duy nhất |
| `05_load_test_latency_throughput.png` | Phase 6 load 10/30/50 VUs × 4 API | Latency tăng theo tải nhưng 0% lỗi ở cả 4 API trong 155.522 mẫu |
| `06_ai_debounce_ablation.png` | Replay 36 episode 5 fps trước/sau debounce | False positive giảm 87 → 0 (−100%) trong khi vẫn giữ 12 sự kiện thật |
| `07_yolo_training_curves.png` | Loss & mAP theo epoch (50 epoch) | mAP@50 hội tụ ở 0,2929; recall thấp do chỉ còn 69 ảnh sau dedup |
| `08_yolo_confusion_matrix_pr.png` | Confusion matrix + PR theo class | `leaning to copy` (F1 0,6509) và `using mobile` (0,4405) học được; 2 class còn lại F1 = 0 do thiếu mẫu |
| `09_classifier_backbone_comparison.png` | MobileNetV3-Small vs ResNet18 | ResNet18 tốt nhất (test macro-F1 0,8818) đổi lại latency 30,67 ms vs 6,76 ms mỗi frame |
| `10_hpe360_real_mae_by_angle.png` | MAE và face-detection rate theo 3 dải góc | Face detection rơi 92,20% → 65,07% khi góc >30° → cần ngưỡng 30/25/25° + debounce |
| `11_eye_tracking_groupkfold_roc_fi.png` | ROC 5-fold GroupKFold + feature importance | HistGradientBoosting đạt AUC 0,5811 ± 0,0341, hơn baseline 0,5182 nhưng vẫn khiêm tốn |
| `12_collusion_4methods_bootstrap.png` | 4 phương pháp + CI bootstrap 95% | Ability-Conditioned Z-score có AUC cao nhất (0,9909 [0,9225–1,0000]); PR-AUC cao nhất thuộc cosine (0,7209) |
| `13_step_load_6apis_p95_rps.png` | Step 10→100 VU trên 6 API | P95 tăng 83,3 → 1170,4 ms; từ 30 VU `answer_overlap` bắt đầu vượt 15 s (29/30 mẫu timeout), là điểm nghẽn chính |
| `14_spike_test_recovery.png` | Spike 5 → 80 VU → 5 VU | P95 lúc spike 752,73 ms; sau spike P95 76,36 ms ≈ 76 ms, hồi phục nhanh hơn cả mức trước spike (79,45 ms) |
| `15_soak_test_docker_cpu_ram.png` | Soak 30 VU / 300 s + docker stats | `login`/`exams` 0% lỗi ổn định; `answer_overlap` drift latency; RAM/CPU infra không có dấu hiệu rò rỉ hay OOM |

## 4. Truy vết tới artifact

| Dataset | File kết quả | Biểu đồ |
|---|---|---|
| HPE-360, eye_tracking_exam | [`headpose_gaze_eval.json`](headpose_gaze_eval.json) | [04_gaze_roc_and_threshold.png](charts/04_gaze_roc_and_threshold.png) |
| HPE-360 (MediaPipe thật) | [`hpe360_real_mediapipe_eval.json`](hpe360_real_mediapipe_eval.json) | [10_hpe360_real_mae_by_angle.png](charts/10_hpe360_real_mae_by_angle.png) |
| eye_tracking_exam (GroupKFold) | [`eye_tracking_ml_eval.json`](eye_tracking_ml_eval.json) | [11_eye_tracking_groupkfold_roc_fi.png](charts/11_eye_tracking_groupkfold_roc_fi.png) |
| mcq_collusion | [`collusion_benchmark.json`](collusion_benchmark.json), [`collusion_extended_eval.json`](collusion_extended_eval.json) | [02_collusion_roc_comparison.png](charts/02_collusion_roc_comparison.png), [12_collusion_4methods_bootstrap.png](charts/12_collusion_4methods_bootstrap.png) |
| cheating_networks | [`cheating_network_metrics.json`](cheating_network_metrics.json), [`cheating_network_extended.json`](cheating_network_extended.json) | [03_cheating_network_graph.png](charts/03_cheating_network_graph.png) |
| yolo_exam_cheating | [`yolo_training_eval.json`](yolo_training_eval.json), [`yolo_dataset_stats.json`](yolo_dataset_stats.json) | [07_yolo_training_curves.png](charts/07_yolo_training_curves.png), [08_yolo_confusion_matrix_pr.png](charts/08_yolo_confusion_matrix_pr.png) |
| exam_cheating_dataset | [`behavior_classifier_eval.json`](behavior_classifier_eval.json), [`classifier_dataset_stats.json`](classifier_dataset_stats.json) | [09_classifier_backbone_comparison.png](charts/09_classifier_backbone_comparison.png) |
| HPE-360 + debounce | [`ai_debounce_ablation.json`](ai_debounce_ablation.json) | [06_ai_debounce_ablation.png](charts/06_ai_debounce_ablation.png) |
| Load Phase 6 | [`load_test_results.json`](../05_STD_Testing/performance_load/load_test_results.json) | [05_load_test_latency_throughput.png](charts/05_load_test_latency_throughput.png) |
| Step/Spike/Soak Phase 7 | [`PHASE7_LOAD_SPIKE_SOAK_REPORT.md`](../05_STD_Testing/performance_load/PHASE7_LOAD_SPIKE_SOAK_REPORT.md) | [13_step_load_6apis_p95_rps.png](charts/13_step_load_6apis_p95_rps.png), [14_spike_test_recovery.png](charts/14_spike_test_recovery.png), [15_soak_test_docker_cpu_ram.png](charts/15_soak_test_docker_cpu_ram.png) |

Schema CSDL thật dùng để đối chiếu: [`exam_db_schema.json`](exam_db_schema.json).
