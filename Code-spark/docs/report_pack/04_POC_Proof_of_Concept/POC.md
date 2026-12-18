# POC — Proof of Concept thực nghiệm

Baseline `b19d31a`. Mọi số liệu được đọc từ artifact Phase 1–3 trong `report_pack/`; script tái tạo nằm ở `scripts/`.

## 1. Tamper-proof Blockchain — 60 → 100 → 60

Kịch bản thật: lấy submission có bằng chứng `ExamRecord.sol`, đổi điểm trực tiếp trong `exam_db.quiz_submissions.score`, gọi API đối soát, khôi phục.

Kịch bản chuẩn báo cáo là **60 → 100 → 60** (điểm gốc 60, sửa thành 100 để giả mạo, khôi phục 60). Trong artifact J6 thực thi đã dùng chiều ngược **100 → 60 → 100** vì submission có sẵn điểm 100; cả hai chiều đều chứng minh cơ chế phát hiện sửa điểm.

| Bước (kịch bản chuẩn) | Điểm trong DB | `verified` | Checks |
|---|---:|---|---|
| Ban đầu | 60 | `true` | 3/3 passed |
| Giả mạo | 100 | `false` | hash keccak/SHA-256 lệch |
| Khôi phục | 60 | `true` | 3/3 passed |

Phát hiện bởi `GET /api/exam/submissions/:id/blockchain`; SHA-256 off-chain (`blockchain.service.js`) + keccak256 on-chain (`ExamRecord.sol:computeResultHash`). Báo cáo gốc: [JWT_SECURITY_REPORT.md](../05_STD_Testing/security_jwt_devsecops/JWT_SECURITY_REPORT.md), case J6. Script: [`scripts/test_jwt_security.sh`](../../../../scripts/test_jwt_security.sh).

## 2. Temporal Debounce Ablation — FP 87 → 0

Replay luồng 5 fps qua `TemporalDebouncer` thật (`gaze_away` 2.5s, `head_turn` 2.5s, `face_missing` 3.0s, 36 episode, có cả sự kiện thật và nhiễu ngắn).

| Chỉ số | Trước | Sau |
|---|---:|---:|
| Cảnh báo giả (FP) | 87 | **0** |
| Cảnh báo thật | 570 frame | 12 episode (= 12 sự kiện thật) |
| Giảm FP | — | **100%** |

nguồn: [`ai_debounce_ablation.json`](../06_Datasets_and_Benchmarks/ai_debounce_ablation.json); script [`scripts/measure_debounce_ablation.py`](../../../../scripts/measure_debounce_ablation.py); biểu đồ [06_ai_debounce_ablation.png](../06_Datasets_and_Benchmarks/charts/06_ai_debounce_ablation.png).

## 3. Collusion Detection — AUC & Precision/Recall@12

Dataset `mcq_collusion`: 600 sinh viên × 60 câu, 12 cặp gian lận đã biết.

| Thuật toán | ROC-AUC | P@12 | R@12 |
|---|---:|---:|---:|
| Naive Exact-Match | 0.9816 | 0.083 | 0.083 |
| Ability-Conditioned Wrong-Answer Z-score | **0.9876** | **0.75** | **0.75** |

Nguồn: [`collusion_benchmark.json`](../06_Datasets_and_Benchmarks/collusion_benchmark.json); biểu đồ [02_collusion_roc_comparison.png](../06_Datasets_and_Benchmarks/charts/02_collusion_roc_comparison.png).

Mạng lưới gian lận: 200 node, 102 cạnh (dedupe), modularity **0.7667**, thành phần lớn nhất 39 node — [03_cheating_network_graph.png](../06_Datasets_and_Benchmarks/charts/03_cheating_network_graph.png).

## 4. Load Test 4 API nóng — 155.522 mẫu, 0% lỗi

Chạy tuần tự 10/30/50 VUs, 30 giây/API (tổng 6 phút), Python `requests` + `ThreadPoolExecutor`.

| API | RPS @50 VUs | P50 | P95 | P99 | Error |
|---|---:|---:|---:|---:|---:|
| POST login | 112.77 | 414.18 ms | 717.75 ms | 879.73 ms | 0% |
| GET quizzes | 381.71 | 126.70 ms | 156.54 ms | 189.78 ms | 0% |
| GET answer-overlap | 809.05 | 52.47 ms | 140.27 ms | 192.85 ms | 0% |
| POST screenshots | 684.71 | 70.68 ms | 108.43 ms | 133.56 ms | 0% |

Điểm nghẽn: login do chi phí hash mật khẩu; đề xuất giữ nguyên để an toàn bảo mật. Nguồn: [LOAD_TEST_REPORT.md](../05_STD_Testing/performance_load/LOAD_TEST_REPORT.md), [05_load_test_latency_throughput.png](../06_Datasets_and_Benchmarks/charts/05_load_test_latency_throughput.png).

## 5. Head Pose & Gaze — trung thực về giới hạn

- `HPE-360`: 1500/1500 mẫu, MAE yaw/pitch/roll = 0.0° **theo thiết kế** vì landmark được tổng hợp từ góc GT; chỉ validate quy ước `solvePnP`, không phải độ chính xác phát hiện thực tế.
- `eye_tracking_exam`: gaze dispersion đơn lẻ **ROC-AUC = 0.5182**, Youden J = 0.0844 → gần ngẫu nhiên, cần kết hợp head pose + debounce. Ngưỡng khuyến nghị: yaw 30°, pitch 25°, roll 25°.
- Biểu đồ: [04_gaze_roc_and_threshold.png](../06_Datasets_and_Benchmarks/charts/04_gaze_roc_and_threshold.png).

## 6. E2E & White-box

- JWT 8/8 PASS; Black-box 28/28 PASS (20 E2E + 8 API); Playwright 5/5 spec, 21 ảnh PNG 1440×900.
- White-box: pytest 33, vitest 28, build:check PASS, smoke 26/26, verify-fixes 18/18.
- Chi tiết: [STD.md](../05_STD_Testing/STD.md), [BLACK_BOX_RESULTS.md](../05_STD_Testing/black_box/BLACK_BOX_RESULTS.md).

## 7. Kết luận POC

Hệ thống đã chứng minh được: (1) chống sửa điểm hoạt động end-to-end, (2) giảm giả báo động bằng debounce, (3) phát hiện trùng đáp án tốt hơn đáng kể so với exact-match, (4) chịu tải 4 API lõi không lỗi ở 50 VUs, (5) giao diện 4 Actor chạy trên Chromium thật với ảnh chụp tự động.
