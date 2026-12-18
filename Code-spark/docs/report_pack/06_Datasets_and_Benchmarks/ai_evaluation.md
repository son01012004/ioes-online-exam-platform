# AI Evaluation — Head Pose, Gaze và Temporal Debounce

Nguồn: [`headpose_gaze_eval.json`](headpose_gaze_eval.json) (seed 42), [`ai_debounce_ablation.json`](ai_debounce_ablation.json). Script sinh số liệu: `scripts/measure_debounce_ablation.py`; script vẽ biểu đồ: `scripts/generate_report_charts.py`.

## 1. HPE-360 — validation quy ước solvePnP

| Chỉ số | Giá trị |
|---|---:|
| Mẫu đánh giá | 1500/1500 |
| MAE yaw / pitch / roll | 0,0° / 0,0° / 0,0° |
| Ngưỡng khuyến nghị | yaw_side 30°, pitch_down 25°, roll_tilt 25° |

**Diễn giải trung thực**: landmark trong bộ tổng hợp được tạo từ góc ground truth theo đúng mô hình `cv2.solvePnP`, nên MAE≈0 là kết quả thiết kế. Đây là phép kiểm tra **quy ước hệ tọa độ/thứ tự trục**, không phải chứng minh mô hình đo góc ảnh thật đạt sai số 0°. Khi đưa vào proctoring thật, landmark đến từ MediaPipe và có nhiễu, nên cần ngưỡng 30/25/25 và debounce.

## 2. eye_tracking_exam — gaze đơn lẻ yếu

| Chỉ số | Giá trị |
|---|---:|
| Số file CSV | 150 (97 cheating, 53 non-cheating) |
| Đặc trưng | `std(Gaze X) + std(Gaze Y)` |
| ROC-AUC | **0,5182** |
| Ngưỡng tối ưu (Youden) | 616,467624 |
| Youden J | 0,0844 |

ROC-AUC 0,5182 chỉ cao hơn ngẫu nhiên một chút → không thể kết luận gian lận chỉ bằng gaze. Đây là lý do kiến trúc dùng **kết hợp head pose + gaze + TemporalDebouncer** và nguồn tín hiệu màn hình (`getDisplayMedia`) thay vì một tín hiệu đơn lẻ.

![ROC gaze và ngưỡng](charts/04_gaze_roc_and_threshold.png)

## 3. Temporal Debouncer — loại bỏ cảnh báo giả

Cấu hình replay 5 fps: `gaze_away` 2,5s, `head_turn` 2,5s, `face_missing` 3,0s; 36 episode.

| Chỉ số | Trước ablation | Sau ablation |
|---|---:|---:|
| False positive | 87 | **0** |
| True alert | 570 (frame/đoạn) | 12 (episode sự kiện thật) |
| Giảm FP | — | **100,0%** |

`TemporalDebouncer` chỉ phát cảnh báo sau khi trạng thái bất thường duy trì liên tục vượt ngưỡng; các đoạn quay đầu/liếc mắt ngắn bị triệt tiêu. Sự kiện hợp lệ ghi vào bảng `proctoring_events` thật (FK `session_id` → `exam_sessions`).

![Ablation debounce](charts/06_ai_debounce_ablation.png)

## 4. Kết luận

- Quy ước solvePnP đã được validate nhưng cần tách biệt với độ chính xác ngoài thực tế.
- Gaze đơn lẻ không đủ (AUC 0,5182) → cần đa tín hiệu.
- Debounce là thành phần quyết định: 87 cảnh báo giả → 0 trong khi vẫn giữ 12 sự kiện thật.
