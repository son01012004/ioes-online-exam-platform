# AI Evaluation — Head Pose, Gaze, Debounce và Behavior Classifier

Nguồn số liệu: [`headpose_gaze_eval.json`](headpose_gaze_eval.json) (seed 42), [`ai_debounce_ablation.json`](ai_debounce_ablation.json), [`hpe360_real_mediapipe_eval.json`](hpe360_real_mediapipe_eval.json), [`eye_tracking_ml_eval.json`](eye_tracking_ml_eval.json), [`yolo_training_eval.json`](yolo_training_eval.json), [`behavior_classifier_eval.json`](behavior_classifier_eval.json). Script sinh số liệu: `Code-spark/scripts/phase5/`; script vẽ biểu đồ: `scripts/generate_report_charts.py` và `scripts/phase5/generate_phase5_charts.py`.

## 1. Pipeline dữ liệu và huấn luyện (A–Z)

1. **Nguồn**: HPE-360 (ảnh fisheye + góc GT), eye-tracking CSV Tobii, bộ ảnh hành vi thi, YOLO exam cheating.
2. **Cấu trúc**: mỗi ảnh CSV/ảnh ánh xạ về mẫu `(input, label, group)`; group với eye-tracking là tên file/thí sinh.
3. **Làm sạch/MD5 dedup**: YOLO 656 → 69 ảnh (586 trùng), classifier 1.562 → 1.551 ảnh (11 trùng).
4. **Chống rò rỉ**: stratified 80/20 (YOLO), 80/10/10 (classifier), GroupKFold(5) theo thí sinh (eye-tracking), seed 42.
5. **Augmentation**: tắt cho YOLO (tập quá nhỏ), chuẩn hóa ImageNet + biến đổi nhẹ cho classifier.
6. **Hyperparameter**: xem §5 và §6.
7. **Nạp model trong code**: `model_wrappers.resolve_weights` và `yoloModelConfig.resolveWeightsConfig` cho YOLO; `TorchBehaviorClassifier` cho classifier.

## 2. HPE-360 — validation quy ước solvePnP (landmark tổng hợp)

| Chỉ số | Giá trị |
|---|---:|
| Mẫu đánh giá | 1500/1500 |
| MAE yaw / pitch / roll | 0,0° / 0,0° / 0,0° |
| Ngưỡng khuyến nghị | yaw_side 30°, pitch_down 25°, roll_tilt 25° |

**Diễn giải trung thực**: landmark trong bộ tổng hợp được tạo từ góc ground truth theo đúng mô hình `cv2.solvePnP`, nên MAE≈0 là kết quả thiết kế. Đây là phép kiểm tra **quy ước hệ tọa độ/thứ tự trục**, không phải chứng minh mô hình đo góc ảnh thật đạt sai số 0°. Khi đưa vào proctoring thật, landmark đến từ MediaPipe và có nhiễu, nên cần ngưỡng 30/25/25 và debounce.

## 3. HPE-360 với MediaPipe thật — face detection giảm theo góc

Lấy mẫu stratified 1.334 ảnh/dải (tổng 4.002, seed 42), landmark từ MediaPipe FaceMesh thật rồi `cv2.solvePnP` với 6 điểm giống `ai-service/main.py`.

| Dải góc | Ảnh | Detect | Face detection rate | MAE yaw / pitch / roll (°) |
|---|---:|---:|---:|---|
| 0–15° | 1.334 | 1.230 | 92,20% | 9,86 / 18,35 / 13,97 |
| 15–30° | 1.334 | 1.194 | 89,51% | 9,92 / 25,08 / 16,90 |
| >30° | 1.334 | 868 | **65,07%** | 13,15 / 24,82 / 16,41 |
| Tổng | 4.002 | 3.292 | 82,26% | 10,75 / 22,50 / 15,68 |

Kết luận: góc quay lớn **giảm mạnh tỷ lệ phát hiện mặt** (92,20% → 65,07%) và tăng MAE yaw; pitch/roll không tăng đều do gimbal ambiguity. Đây là bằng chứng thực nghiệm cho ngưỡng 30°/25°/25° + `TemporalDebouncer`.

![MAE & detection rate HPE](charts/10_hpe360_real_mae_by_angle.png)

## 4. Eye tracking — gaze đơn lẻ yếu, GroupKFold cải thiện

Baseline Phase 3 (đặc trưng `std(Gaze X) + std(Gaze Y)`): ROC-AUC **0,5182**, ngưỡng Youden 616,467624, J = 0,0844 trên 150 file (97 cheating, 53 non-cheating). ROC-AUC gần ngẫu nhiên → không thể kết luận gian lận chỉ bằng gaze.

Phase 5 nâng lên 18 đặc trưng trên 14.349 window (45 dòng) từ 145 file, chia **GroupKFold(5) theo thí sinh**:

| Model | ROC-AUC (mean ± std) | PR-AUC | F1 | Accuracy |
|---|---:|---:|---:|---:|
| Logistic Regression | 0,4989 ± 0,0193 | 0,3713 | 0,0240 | 0,6306 |
| Random Forest | 0,5672 ± 0,0470 | 0,4859 | 0,2652 | 0,6592 |
| **HistGradientBoosting** | **0,5811 ± 0,0341** | 0,4740 | **0,3438** | 0,6350 |

AUC 0,5811 vẫn khiêm tốn → kiến trúc dùng **kết hợp head pose + gaze + TemporalDebouncer** và nguồn tín hiệu màn hình (`getDisplayMedia`) thay vì một tín hiệu đơn lẻ.

![ROC & feature importance](charts/11_eye_tracking_groupkfold_roc_fi.png)
![ROC gaze và ngưỡng](charts/04_gaze_roc_and_threshold.png)

## 5. YOLOv8n — phát hiện hành vi thi

Dữ liệu sau dedup chỉ còn 69 ảnh (56 train / 13 val). Huấn luyện 50 epoch, batch 8, imgsz 640, patience 15, CUDA, augmentation tắt.

| Chỉ số | Giá trị |
|---|---:|
| mAP@50 | **0,2929** |
| mAP@50-95 | 0,1165 |
| Precision / Recall | 0,4123 / 0,2040 |
| F1 theo class | leaning to copy 0,6509; looking around 0; sharing answers 0; using mobile 0,4405 |
| Latency CPU / GPU | 55,2 ms (18,12 FPS) / 20,09 ms (49,77 FPS) |

![Loss & mAP](charts/07_yolo_training_curves.png)
![Confusion matrix & PR](charts/08_yolo_confusion_matrix_pr.png)

Nạp model: `yoloModelConfig.resolveWeightsConfig(process.env.YOLO_CUSTOM_WEIGHTS, base)` → `model_wrappers.resolve_weights` chỉ dùng weight tùy chọn khi file tồn tại, ngược lại fallback `yolov8n.pt` COCO và trả `yolo_weights.reason` cho client.

## 6. Behavior classifier — MobileNetV3-Small vs ResNet18

| Backbone | Val macro-F1 | Test Accuracy | Test Macro-F1 | Test Weighted-F1 | CPU / GPU latency | Weight |
|---|---:|---:|---:|---:|---|---:|
| MobileNetV3-Small | 0,5888 | 0,9684 | 0,7854 | 0,9622 | 6,76 ms (148 FPS) / 6,43 ms (156 FPS) | 5,94 MB |
| **ResNet18 (tốt nhất)** | **0,7772** | **0,9747** | **0,8818** | **0,9743** | 30,67 ms (32,6 FPS) / 31,53 ms (31,7 FPS) | 42,72 MB |

![So sánh backbone](charts/09_classifier_backbone_comparison.png)

`TorchBehaviorClassifier` (`behavior_classifier.py`) suy ra backbone từ tên layer (`classifier.*` → MobileNetV3, ngược lại ResNet18), parse `classes` từ checkpoint và fallback nhãn `normal act` khi thiếu weight.

## 7. Temporal Debouncer — loại bỏ cảnh báo giả

Cấu hình replay 5 fps: `gaze_away` 2,5 s, `head_turn` 2,5 s, `face_missing` 3,0 s; 36 episode.

| Chỉ số | Trước ablation | Sau ablation |
|---|---:|---:|
| False positive | 87 | **0** |
| True alert | 570 (frame/đoạn) | 12 (episode sự kiện thật) |
| Giảm FP | — | **100,0%** |

`TemporalDebouncer` chỉ phát cảnh báo sau khi trạng thái bất thường duy trì liên tục vượt ngưỡng; các đoạn quay đầu/liếc mắt ngắn bị triệt tiêu. Sự kiện hợp lệ ghi vào bảng `proctoring_events` thật (FK `session_id` → `exam_sessions`).

![Ablation debounce](charts/06_ai_debounce_ablation.png)

## 8. Kết luận

- Quy ước solvePnP đã được validate nhưng phải tách biệt với độ chính xác ngoài thực tế; MediaPipe thật chỉ phát hiện 65,07% mặt ở góc >30°.
- Gaze đơn lẻ không đủ (0,5182); đặc trưng phong phú hơn + GroupKFold nâng lên 0,5811 nhưng vẫn cần đa tín hiệu.
- Debounce là thành phần quyết định: 87 cảnh báo giả → 0 trong khi vẫn giữ 12 sự kiện thật.
- YOLO mAP@50 0,2929 bị giới hạn bởi dataset 69 ảnh sau dedup; ResNet18 cho classifier đạt macro-F1 0,8818.
