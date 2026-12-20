# Post-Freeze Verification — `v1.0-freeze` (`6b7aa2c`)

- Thời điểm kiểm chứng: `2026-12-20 16:52–16:53 UTC+7`
- Trạng thái trong lúc chạy: `main` sạch, HEAD `3148f5f`; tag `v1.0-freeze` trỏ tới `6b7aa2c4feec099fac1db3e034c2e704eb448ef7`.
- Phạm vi code: `git diff --name-only 6b7aa2c..HEAD -- scripts Code-spark/services web-frontend package.json Code-spark/pom.xml` không trả về tệp nào. Mọi khác biệt sau freeze chỉ nằm ở `.md`; code ứng dụng kiểm chứng tương đương tag `v1.0-freeze`.

## Kết quả kiểm thử (chạy tuần tự, không song song)

| Suite | Lệnh | Bắt đầu | Kết thúc | Kết quả |
|---|---|---|---|---|
| White-box Python (AI + Phase 6 extended) | `Code-spark/services/proctoring-service/ai-service/.venv/bin/python -m pytest -q` | `2026-12-20T16:52:41+07:00` | `2026-12-20T16:53:02+07:00` | **148 PASS / 0 FAIL / 0 SKIP** |
| White-box frontend | `npx vitest run --config vitest.config.unit.ts` (từ `web-frontend/`) | `2026-12-20T16:53:06+07:00` | `2026-12-20T16:53:11+07:00` | **96 PASS / 0 FAIL / 0 SKIP** (9 file) |
| Java analytics service | `mvn -q test -Dtest='AnalyticsControllerCacheTest,AnswerOverlapCacheTest' -DfailIfNoTests=false` (từ `Code-spark/services/analytics-service`) | `2026-12-20T16:53:19+07:00` | `2026-12-20T16:53:28+07:00` | **PASS**, exit code 0 |
| Toàn vẹn report pack | `python3 scripts/verify_report_pack.py` | `2026-12-20T16:53:14+07:00` | `2026-12-20T16:53:14+07:00` | **PASS**: 272 link, 15/15 biểu đồ, 7/7 sơ đồ, 0 broken link, 0 file rỗng, 0 PNG sai DPI |

Tổng số ca tự động chạy lại trực tiếp: **244 PASS / 0 FAIL / 0 SKIP** (148 Python + 96 frontend), cộng 2 lớp Java và kiểm tra toàn vẹn tài liệu đều PASS.

## Suite không chạy được trong phiên kiểm chứng

| Suite | Lệnh | Thời điểm thử | Kết quả |
|---|---|---|---|
| E2E smoke / verify-fixes / verify-exam-flow | `bash scripts/demo_ready.sh` làm bước kiểm điều kiện | `2026-12-20T16:53:32+07:00` – `2026-12-20T16:53:33+07:00` | **SKIP (môi trường)**: gateway `:8080`, online-exam `:9004/health`, proctoring `:8082/health` và `postgres-db` đều DOWN. Không bật stack trong bước post-freeze để tránh làm thay đổi trạng thái demo. Báo cáo gốc ghi smoke 26/26 và verify-fixes 18/18 tại baseline freeze, nhưng không được chạy lại trong phiên này. |

Bộ `474 case ID` là tập hợp tổng hợp các suite/artifact trong `STD.md`, không có một lệnh chạy đơn nào tạo ra đúng 474 ca trong một lần; do đó không có lệnh "full 474" để gọi trực tiếp. Các suite nguồn có thể chạy lại đã được chạy tuần tự như bảng trên.

## Đối chiếu `answer-overlap` Phase 6 vs Phase 7 (`NFR-04`)

- Phase 6 (`scripts/load_test_hot_apis.py`, `LOAD_TEST_REPORT.md`): endpoint `/api/exam/quizzes`, `examId` mẫu, không truyền `minShared`/`limit`; mỗi VU giữ một `requests.Session` riêng và chạy 30 giây/API, nên 10/30/50 VU đều 0% lỗi (P95 29,0 / 97,16 / 140,27 ms).
- Phase 7 (`scripts/phase7/run_advanced_load.py`, `PHASE7_LOAD_SPIKE_SOAK_REPORT.md`): endpoint `/exam/api/v1/exams?...&limit=20`, 10 giây/API, chạy sau bước seed `exam_start`/`submission`; từ 30 VU `answer_overlap` chỉ đạt RPS 3–10 và timeout ở ~15 giây (giới hạn `timeout=15` của harness), P95 15.036,33 ms ở 30 VU và 100% lỗi ở 50–100 VU.

Kết luận 1–2 câu: Hai lần đo không cùng cấu hình: Phase 6 dùng endpoint thế hệ cũ, không có `limit`, session được giữ riêng và đo 30 giây/API; Phase 7 dùng endpoint `/exam/api/v1/exams` với `limit=20`, đo 10 giây/API sau khi seed `exam_start`/`submission`. Vì vậy timeout từ 30 VU ở Phase 7 là điểm nghẽn latency/connection-pool của analytics-service dưới harness mới (sau đó xác nhận bằng Soak 5 phút và khắc phục bằng cache TTL 60s ở Phase 9), không phải khác biệt về query `minShared` hay dữ liệu seed của `answer-overlap`.
