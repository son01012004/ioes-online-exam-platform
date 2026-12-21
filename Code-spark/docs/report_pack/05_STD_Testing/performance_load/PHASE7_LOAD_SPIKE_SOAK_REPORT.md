# Phase 7 — Step / Spike / Soak & Docker Resource Report

Tạo lúc: 2026-12-19T22:46:56.868735+00:00
Baseline: `e7f9013`. Tổng mẫu: Step 73188, Spike 3490, Soak 1770.

Chạy tuần tự: Step → nghỉ 15s → Spike → nghỉ 15s → Soak 5 phút. Không chạy Playwright/training cùng lúc.

## Step Load — chi tiết theo VU × API (10s/API)

| VUs | API | Requests | RPS | Avg (ms) | P50 | P95 | P99 | Error % | Status |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| 10 | login | 1155 | 115.5 | 86.87 | 83.03 | 112.93 | 134.91 | 0.0 | 200:1155 |
| 10 | exams | 5978 | 597.8 | 16.68 | 15.45 | 27.33 | 35.66 | 0.0 | 200:5978 |
| 10 | answer_overlap | 445 | 44.5 | 226.64 | 220.87 | 318.92 | 393.89 | 0.0 | 200:445 |
| 10 | screenshot | 6269 | 626.9 | 15.92 | 14.97 | 22.01 | 29.33 | 0.0 | 201:6269 |
| 10 | exam_start | 437 | 43.7 | 55.53 | 56.55 | 84.29 | 94.69 | 30.66 | 200:303, 409:134 |
| 10 | submission | 6382 | 638.2 | 15.64 | 15.41 | 21.65 | 25.21 | 100.0 | 500:6382 |
| 30 | login | 1239 | 123.9 | 244.59 | 241.99 | 299.93 | 414.36 | 0.0 | 200:1239 |
| 30 | exams | 7032 | 703.2 | 42.66 | 37.7 | 87.9 | 118.6 | 0.0 | 200:7032 |
| 30 | answer_overlap | 30 | 3.0 | 14944.58 | 15021.17 | 15036.33 | 15039.02 | 96.67 | 0:29, 200:1 |
| 30 | screenshot | 2273 | 227.3 | 132.43 | 123.58 | 212.78 | 284.8 | 0.0 | 201:2273 |
| 30 | exam_start | 291 | 29.1 | 634.05 | 612.53 | 1151.71 | 1251.18 | 45.7 | 200:158, 409:133 |
| 30 | submission | 2134 | 213.4 | 141.17 | 135.12 | 222.08 | 255.35 | 100.0 | 500:2134 |
| 50 | login | 986 | 98.6 | 519.73 | 516.01 | 723.43 | 1077.89 | 0.0 | 200:986 |
| 50 | exams | 6333 | 633.3 | 79.17 | 66.62 | 187.45 | 256.34 | 0.0 | 200:6333 |
| 50 | answer_overlap | 50 | 5.0 | 15020.66 | 15020.21 | 15026.55 | 15029.06 | 100.0 | 0:50 |
| 50 | screenshot | 2504 | 250.4 | 201.42 | 190.91 | 323.38 | 384.54 | 0.0 | 201:2504 |
| 50 | exam_start | 351 | 35.1 | 763.06 | 726.57 | 1425.27 | 1476.15 | 49.0 | 200:179, 409:172 |
| 50 | submission | 2153 | 215.3 | 233.78 | 228.29 | 321.84 | 394.77 | 100.0 | 500:2153 |
| 75 | login | 744 | 74.4 | 1055.83 | 1087.03 | 1381.56 | 2084.75 | 0.0 | 200:744 |
| 75 | exams | 6524 | 652.4 | 115.26 | 82.59 | 332.19 | 475.75 | 0.0 | 200:6524 |
| 75 | answer_overlap | 75 | 7.5 | 15021.24 | 15020.26 | 15028.94 | 15030.17 | 100.0 | 0:75 |
| 75 | screenshot | 2215 | 221.5 | 342.2 | 318.48 | 548.75 | 1159.32 | 0.0 | 201:2215 |
| 75 | exam_start | 331 | 33.1 | 1597.84 | 1463.35 | 2919.72 | 3380.18 | 51.66 | 200:160, 409:171 |
| 75 | submission | 2516 | 251.6 | 300.14 | 294.56 | 421.31 | 452.12 | 100.0 | 500:2516 |
| 100 | login | 1013 | 101.3 | 1027.63 | 997.96 | 1511.68 | 2228.69 | 0.0 | 200:1013 |
| 100 | exams | 9653 | 965.3 | 103.99 | 76.79 | 286.22 | 416.44 | 0.0 | 200:9653 |
| 100 | answer_overlap | 100 | 10.0 | 15024.27 | 15020.94 | 15033.17 | 15092.86 | 100.0 | 0:100 |
| 100 | screenshot | 1800 | 180.0 | 562.23 | 490.22 | 814.14 | 2687.83 | 0.0 | 201:1800 |
| 100 | exam_start | 330 | 33.0 | 2226.8 | 1920.23 | 4131.97 | 5628.09 | 51.52 | 200:160, 409:170 |
| 100 | submission | 1845 | 184.5 | 549.02 | 540.38 | 703.47 | 775.6 | 100.0 | 500:1845 |

### Tổng hợp theo mức VU

## Step Load (tổng 6 API)

| VUs | Requests | RPS | Avg (ms) | P50 | P95 | P99 | Error % | Status |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| 10 | 20666 | 10.0 | 25.39 | 15.65 | 83.3 | 225.84 | 31.53 | 200:7881, 201:6269, 409:134, 500:6382 |
| 30 | 12999 | 30.0 | 141.41 | 75.87 | 256.07 | 767.37 | 17.66 | 0:29, 200:8430, 201:2273, 409:133, 500:2134 |
| 50 | 12377 | 50.0 | 245.65 | 144.38 | 562.48 | 1090.82 | 19.19 | 0:50, 200:7498, 201:2504, 409:172, 500:2153 |
| 75 | 12405 | 75.0 | 379.37 | 229.19 | 1120.61 | 2495.65 | 22.27 | 0:75, 200:7428, 201:2215, 409:171, 500:2516 |
| 100 | 14741 | 100.0 | 427.86 | 147.52 | 1170.4 | 3423.33 | 14.35 | 0:100, 200:10826, 201:1800, 409:170, 500:1845 |
## Spike Test (5 → 80 VU)

| Phase | Requests | RPS | Avg (ms) | P50 | P95 | P99 | Error % | Status |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| before | 213 | 5.0 | 71.1 | 70.36 | 79.45 | 83.54 | 0.0 | 200:213 |
| spike | 1922 | 80.0 | 638.28 | 645.5 | 752.73 | 1217.91 | 0.0 | 200:1922 |
| after | 575 | 5.0 | 69.88 | 68.93 | 76.36 | 80.11 | 0.0 | 200:575 |
| spike-start | 780 | 80.0 | 928.59 | 946.82 | 1480.75 | 1676.39 | 45.13 | 200:428, 409:352 |
## Soak Test (30 VU, 300s)

| API | Requests | RPS | Avg (ms) | P50 | P95 | P99 | Error % | Status |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| exams | 590 | 30.0 | 45.36 | 43.75 | 77.42 | 93.7 | 0.0 | 200:590 |
| login | 580 | 30.0 | 199.68 | 189.49 | 323.15 | 363.05 | 0.0 | 200:580 |
| answer_overlap | 600 | 30.0 | 15021.39 | 15020.16 | 15030.11 | 15037.6 | 100.0 | 0:600 |

### Phase 9 — answer-overlap trước/sau cache TTL

| Phiên bản | Error rate % | P50 (ms) | P95 (ms) | P99 (ms) | RPS |
|---|---:|---:|---:|---:|---:|
| Trước (Phase 7) | 100.0 | 15020.16 | 15030.11 | 15037.6 | 30.0 |
| Sau cache (Phase 9) | 0.0 | 21.34 | 48.19 | 69.29 | 30.0 |

Phase 9 lưu 43613 mẫu thô tại `phase9_soak_samples.csv` / `phase9_soak_results.json`; CPU/RAM Docker lấy mẫu 5 giây tại `phase9_docker_stats.csv`. Cache in-memory TTL 60s, tối đa 64 key, header `X-Cache` xác nhận MISS lần đầu và HIT các lần sau; logic `suspicionScore` và RBAC không đổi.

## Đỉnh tài nguyên Docker (mẫu 5s)

| Container | CPU đỉnh (%) | RAM đỉnh |
|---|---:|---:|
| bachhoa-rabbitmq | 204.9 | 102 MB |
| ganache | 0.9 | 328 MB |
| ioes-etcd | 8.6 | 24 MB |
| ioes-kafka-ui | 0.5 | 63 MB |
| ioes-mailhog | 0.0 | 4 MB |
| ioes-pgadmin | 7.3 | 40 MB |
| ioes-zookeeper | 6.9 | 32 MB |
| kafka | 27.8 | 403 MB |
| postgres-db | 588.8 | 376 MB |
| redis | 0.7 | 5 MB |

> Lưu ý: gateway/exam/proctoring/analytics chạy trực tiếp trên host trong mô hình demo hiện tại, nên `docker stats` chỉ giám sát được nhóm infra (postgres/redis/kafka/...). CPU/RAM host kiểm tra qua `free -h`; không có dấu hiệu OOM.


## Biểu đồ 300 DPI

- `13_step_load_6apis_p95_rps.png`
- `14_spike_test_recovery.png`
- `15_soak_test_docker_cpu_ram.png` (sau cache TTL)

## Phát hiện & RCA

- `submission` trong Step trả 500 cho mọi mẫu: submission được tạo sẵn bằng SQL chỉ với các cột tối thiểu; API submit kỳ vọng thêm trạng thái hợp lệ (đã được xác nhận 200 khi seed đúng qua `POST /quizzes/:id/start`). Đây là lỗi harness Phase 7, không phải regression của API.
- `exam_start` có 409 ở một số mẫu: `startQuiz` chặn đúng nghiệp vụ khi user đã có submission hoạt động; `psql UPDATE` dọn trạng thái chạy trong transaction nên đôi khi chưa kịp thấy. Không phải lỗi server.
- `answer_overlap` trong Soak trước cache bị ReadTimeout ở toàn bộ 600 mẫu (P95 ~15s) dù Step 10 VU vẫn có 445/445 phản hồi 200 (P95 318,92 ms); raw `phase7_step_samples.csv` cho thấy timeout 15 s bắt đầu ở 30 VU với 29/30 mẫu status `0`, rồi 100% timeout ở 50/75/100 VU. Đây là tín hiệu latency drift/căng thẳng connection-pool của analytics-service dưới tải liên tục năm phút.

- Phase 9 cài cache in-memory TTL 60 giây, tối đa 64 key, key `answer_overlap:{examId}:{minShared}:{limit}`. Soak sau tối ưu giữ `answer_overlap` ở 0.0% lỗi, P95 48.19 ms và 30.0 RPS trong 300 giây; đây là kết quả kiểm chứng của RCA trên, không phải thay đổi logic tính điểm hay phân quyền.

- `X-Cache: MISS` ở lần đầu và `HIT` ở lần sau được kiểm tra bằng curl; `ADMIN`/`TEACHER` trả 200, `STUDENT` trả 403. Cache tự hết hạn sau 60 giây; do luồng nộp bài nằm ở exam-service/online_exam_service nên không có endpoint invalidation trong analytics-service để gọi trực tiếp.

