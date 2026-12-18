# Phase 5 — Tổng kết huấn luyện thực tế & tích hợp mô hình

Baseline `9f64ee2` → Phase 5. Mọi số liệu lấy từ JSON/chart trong thư mục này; script tái tạo nằm ở `Code-spark/scripts/phase5/`. Không commit file weight (`.pt`, `.onnx`) — xem checksum và lệnh tái tạo ở cuối.

## 1. Môi trường & nguyên tắc an toàn

- venv Python 3.11 có sẵn: `torch 2.15.0+cu132`, `torchvision 0.29.2+cu132`, `ultralytics 8.4.218`, `mediapipe 0.10.21`, `opencv 4.11.0`, `scikit-learn 1.9.1`, `numpy 1.26.4`. Pin `protobuf==4.25.8` để MediaPipe chạy (protobuf 7 làm lỗi `FieldDescriptor.label`). LightGBM không cài → dùng `HistGradientBoostingClassifier` (phương án được phép). Chi tiết: [`environment_info.json`](environment_info.json), [`requirements-phase5-lock.txt`](../../../requirements-phase5-lock.txt).
- Phần cứng: GTX 1650 4 GB (3,5 GB trống), RAM khả dụng ~1,9 GB trong lúc chạy, 12 CPU. Mọi job huấn luyện chạy **tuần tự**; YOLO dùng `batch=8`, `imgsz=640`, `workers=2`, CUDA (`amp=True` được yêu cầu nhưng Ultralytics tự tắt vì GTX 1650 không hỗ trợ AMP an toàn — ghi log cảnh báo). YOLO resume theo chunk do giới hạn thời gian mỗi lệnh (~120 s), tổng 50 epoch.
- `seed=42` cho mọi chia tập, augmentation, training, bootstrap và graph community.

## 2. YOLOv8n — phát hiện hành vi thi (4 class)

Dữ liệu thô có 656 ảnh nhưng **586 ảnh trùng MD5** (biến thể "Copy"), 1 ảnh thiếu nhãn, 2 nhãn mồ côi. Sau khi dedup/đổi class-id theo thư mục/chia lại stratified 80/20: **69 ảnh duy nhất** (56 train / 13 val). Nhãn gốc phần lớn là single-class; đây là lý do chính làm mAP thấp. Chi tiết: [`yolo_dataset_stats.json`](yolo_dataset_stats.json).

Huấn luyện: `yolov8n.pt`, 50 epoch, batch 8, imgsz 640, patience 15, augmentation tắt (tập quá nhỏ), device CUDA. Kết quả cuối:

| Chỉ số | Giá trị |
|---|---:|
| mAP@50 | 0,2929 |
| mAP@50-95 | 0,1165 |
| Precision / Recall | 0,4123 / 0,2040 |
| F1 theo class | leaning 0,6509; looking around 0; sharing answers 0; using mobile 0,4405 |
| Latency CPU / GPU (100 frame sau 20 warmup) | 55,2 ms (18,12 FPS) / 20,09 ms (49,77 FPS) |
| Kích thước `best.pt` / `best.onnx` | 30,32 MB / 12,16 MB |

![Loss & mAP](charts/07_yolo_training_curves.png)
![Confusion matrix & PR](charts/08_yolo_confusion_matrix_pr.png)

Nguồn: [`yolo_training_eval.json`](yolo_training_eval.json). Tích hợp: `proctoring-service/src/services/yoloModelConfig.js` đọc `YOLO_CUSTOM_WEIGHTS`; `ai.service.js` gửi trường `yoloWeights`; Python `ai-service/main.py` nạp weight nếu tồn tại, Nếu không có thì fallback về `yolov8n.pt` COCO và trả `yolo_weights.reason` trong response. Unit test: 2 Node test + 4 Python test PASS.

## 3. Phân loại hành vi — MobileNetV3-Small vs ResNet18

Chống rò rỉ: dedup MD5 (11 ảnh trùng), stratified 80/10/10 seed 42. Tập thô train 5 class (`cheating` 12, `giving code` 271, `giving object` 15, `looking friend` 624, `normal act` 640); sau dedup: train 1239 / val 154 / test 158. 496 ảnh `test/images` **không có nhãn class** nên chỉ báo cáo số lượng, không dùng để tính metric.

| Backbone | Val macro-F1 | Test Accuracy | Test Macro-F1 | Test Weighted-F1 | CPU / GPU latency | Weight |
|---|---:|---:|---:|---:|---|---:|
| MobileNetV3-Small | 0,5888 | 0,9684 | 0,7854 | 0,9622 | 6,76 ms (148 FPS) / 6,43 ms (156 FPS) | 5,94 MB |
| **ResNet18 (tốt nhất)** | **0,7772** | **0,9747** | **0,8818** | **0,9743** | 30,67 ms (32,6 FPS) / 31,53 ms (31,7 FPS) | 42,72 MB |

![So sánh backbone](charts/09_classifier_backbone_comparison.png)

Nguồn: [`behavior_classifier_eval.json`](behavior_classifier_eval.json). Wrapper inference: `services/proctoring-service/ai-service/behavior_classifier.py` (`TorchBehaviorClassifier` nạp state dict, parse class, fallback `normal act` khi thiếu weight); test `tests/test_model_wrappers.py` xác nhận nạp & parse đúng 5 class.

## 4. HPE-360 — MediaPipe FaceMesh thật + solvePnP

Lấy mẫu stratified **4002 ảnh** (3 dải góc, seed 42), stream từng ảnh, landmark từ MediaPipe thật (không phải landmark tổng hợp như Phase 3). Quy ước GT HPE-360 khác production: đảo dấu Y/Z của model 6 điểm và dùng `roll = -atan2(R12,R22)`; production ai-service giữ nguyên quy ước riêng.

| Dải góc | Ảnh | Face detection rate | MAE yaw / pitch / roll (°) |
|---|---:|---:|---|
| 0–15° | 1334 | 92,20% | 9,86 / 18,35 / 13,97 |
| 15–30° | 1334 | 89,51% | 9,92 / 25,08 / 16,90 |
| >30° | 1334 | **65,07%** | 13,15 / 24,82 / 16,41 |
| Tổng | 4002 | 82,26% | 10,75 / 22,50 / 15,68 |

Kết luận: góc quay lớn làm **giảm mạnh tỷ lệ phát hiện mặt** (92,2% → 65,1%), MAE yaw tăng nhẹ; pitch/roll không tăng đều do gimbal ambiguity. Đây là bằng chứng thực nghiệm cho việc dùng ngưỡng 30°/25°/25° + `TemporalDebouncer`.

![MAE & detection rate HPE](charts/10_hpe360_real_mae_by_angle.png)
Nguồn: [`hpe360_real_mediapipe_eval.json`](hpe360_real_mediapipe_eval.json).

## 5. Eye tracking — GroupKFold chống rò rỉ

150 CSV → 145 file có dữ liệu gaze hợp lệ, 14.349 window 45 dòng. **GroupKFold(5) theo tên file/thí sinh**, không chia theo dòng. 18 đặc trưng: mean/std/min/max/skew của Gaze X,Y, `dx/dt`, `dy/dt`, tốc độ tuyệt đối, tỷ lệ ngoài màn hình và lệch tâm. So sánh với baseline Phase 3 `AUC = 0,5182` (đặc trưng đơn lẻ std X + std Y).

| Model | ROC-AUC (mean ± std) | PR-AUC | F1 | Accuracy |
|---|---:|---:|---:|---:|
| Logistic Regression | 0,4989 ± 0,0193 | 0,3713 | 0,0240 | 0,6306 |
| Random Forest | 0,5672 ± 0,0470 | 0,4859 | 0,2652 | 0,6592 |
| **HistGradientBoosting** | **0,5811 ± 0,0341** | 0,4740 | **0,3438** | 0,6350 |

![ROC & feature importance](charts/11_eye_tracking_groupkfold_roc_fi.png)
Nguồn: [`eye_tracking_ml_eval.json`](eye_tracking_ml_eval.json). Top-15 feature importance được lưu trong JSON.

## 6. Collusion & mạng lưới gian lận

`mcq_collusion` 600 thí sinh × 60 câu, 12 cặp có nhãn. Bootstrap 95% CI với 1000 lần lấy mẫu lại (mỗi lần 2000 cặp).

| Phương pháp | ROC-AUC [CI 95%] | PR-AUC | P@12 | R@12 | F1@12 |
|---|---|---|---:|---:|---:|
| Exact-Match | 0,9816 [0,9171–1,0000] | 0,0529 | 1,0 | 1,0 | 1,0 |
| Jaccard Wrong-Answer | 0,9817 [0,8290–1,0000] | 0,6030 | 1,0 | 1,0 | 1,0 |
| Cosine Wrong-Answer | 0,9791 [0,8092–1,0000] | 0,7209 | 1,0 | 1,0 | 1,0 |
| **Ability-Conditioned Z-score** | **0,9909 [0,9225–1,0000]** | 0,1870 | 1,0 | 1,0 | 1,0 |

![4 methods + bootstrap](charts/12_collusion_4methods_bootstrap.png)

`cheating_networks`: 200 node, 102 cạnh (code_copying 36, exam_sharing 34, answer_distribution 40, essay_sharing 25), modularity 0,7628. Top rủi ro: `S102` (degree 0,05025; betweenness 0,01177; PageRank 0,02613; 4 loại cạnh), `S041`, `S156`. Nguồn: [`collusion_extended_eval.json`](collusion_extended_eval.json), [`cheating_network_extended.json`](cheating_network_extended.json).

## 7. Cách nạp model vào IOES

```bash
# YOLO tùy chọn (fallback COCO nếu file không tồn tại)
YOLO_CUSTOM_WEIGHTS=/abs/path/artifacts/phase5/weights/yolo_best.pt \
  node services/proctoring-service/server.js

# Classifier tùy chọn trong Python ai-service
AI_YOLO_WEIGHTS=/abs/path/artifacts/phase5/weights/yolo_best.pt \
  .venv/bin/python services/proctoring-service/ai-service/main.py
```

Wrapper Python: `from behavior_classifier import TorchBehaviorClassifier; clf = TorchBehaviorClassifier(path); clf.predict(frame_bgr)`. Trọng số KHÔNG commit; tái tạo bằng các script trong `Code-spark/scripts/phase5/` theo thứ tự: `environment_report.py`, `prepare_yolo.py`, `train_yolov8.py` (chunk/resume), `train_behavior_classifier.py`, `eval_hpe360_mediapipe.py`, `eval_eye_groupkfold.py`, `eval_collusion_network_extended.py`, `generate_phase5_charts.py`. Checksum sau khi train: `sha256sum artifacts/phase5/weights/*`.

## 8. Kiểm chứng luồng cũ

Chạy lại: `pytest` (Python ai-service + repo), `npm run build:check` (Vitest), `scripts/verify-fixes.sh && scripts/smoke-regression.sh` (26/26). Không thay đổi logic JWT, F5, banner giám thị, screen share hay tamper-proof blockchain — chỉ thêm wrapper có fallback.
