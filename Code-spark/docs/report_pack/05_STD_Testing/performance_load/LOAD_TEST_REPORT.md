# Báo cáo Load Test các API nóng

- Thời gian chạy: `2026-12-18T14:50:27.168108+00:00`
- Công cụ: Python `requests` + `ThreadPoolExecutor` (k6 không cài đặt; nhẹ, không overload RAM).
- Mức tải: 10 / 30 / 50 VUs, mỗi mức **30 giây/API**, chạy **tuần tự** (không song song với Playwright).
- Tổng mẫu: 155522

| VUs | API | RPS | Avg (ms) | P50 | P95 | P99 | Error % | Status |
|---:|---|---:|---:|---:|---:|---:|---:|---|
| 10 | login | 95.83 | 104.14 | 95.45 | 159.51 | 235.66 | 0.0 | 200:2882 |
| 10 | exams | 317.09 | 31.49 | 29.95 | 42.56 | 50.49 | 0.0 | 200:9518 |
| 10 | answer_overlap | 670.73 | 14.87 | 13.28 | 29.0 | 38.69 | 0.0 | 200:20127 |
| 10 | screenshot | 470.82 | 21.2 | 20.38 | 29.73 | 40.47 | 0.0 | 201:14131 |
| 30 | login | 110.1 | 271.11 | 265.81 | 384.93 | 473.22 | 0.0 | 200:3331 |
| 30 | exams | 264.91 | 113.03 | 107.68 | 169.46 | 225.46 | 0.0 | 200:7961 |
| 30 | answer_overlap | 687.49 | 43.44 | 37.15 | 97.16 | 133.3 | 0.0 | 200:20635 |
| 30 | screenshot | 570.04 | 52.48 | 49.91 | 76.92 | 109.05 | 0.0 | 201:17147 |
| 50 | login | 112.77 | 439.09 | 414.18 | 717.75 | 879.73 | 0.0 | 200:3433 |
| 50 | exams | 381.71 | 130.66 | 126.7 | 156.54 | 189.78 | 0.0 | 200:11484 |
| 50 | answer_overlap | 809.05 | 61.13 | 52.47 | 140.27 | 192.85 | 0.0 | 200:24308 |
| 50 | screenshot | 684.71 | 72.86 | 70.68 | 108.43 | 133.56 | 0.0 | 201:20565 |

## Ghi chú

- `login` gọi đăng nhập thật; `exams`, `answer-overlap`, `screenshot` dùng token ADMIN hợp lệ.
- Ảnh screenshot gửi lên là JPEG 1×1 để đo đúng luồng lưu ảnh mà không làm đầy đĩa.
- Dữ liệu gốc: `load_test_samples.csv`, `load_test_results.json`.
- 52.120 tệp JPEG 1×1 và bản ghi `media_captures` tương ứng do load test tạo đã được dọn dẹp sau khi đo; không ảnh hưởng dữ liệu có sẵn.
