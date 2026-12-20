# Post-Freeze Verification — `v1.0-freeze` (`6b7aa2c`)

- Thời điểm kiểm chứng: `2026-12-20 16:52–17:03 UTC+7`.
- Trạng thái trong lúc chạy: `main` sạch, HEAD `333e952`; tag `v1.0-freeze` trỏ tới `6b7aa2c4feec099fac1db3e034c2e704eb448ef7`.
- Phạm vi code: `git diff --name-only 6b7aa2c..HEAD -- scripts Code-spark/services web-frontend package.json Code-spark/pom.xml` không trả về tệp nào. Mọi khác biệt sau freeze chỉ nằm ở `.md`; code ứng dụng kiểm chứng tương đương tag `v1.0-freeze`.

## Kết quả kiểm thử (chạy tuần tự, không song song)

| Suite | Lệnh | Bắt đầu | Kết thúc | Kết quả |
|---|---|---|---|---|
| White-box Python (AI + Phase 6 extended) | `Code-spark/services/proctoring-service/ai-service/.venv/bin/python -m pytest -q` | `2026-12-20T16:52:41+07:00` | `2026-12-20T16:53:02+07:00` | **148 PASS / 0 FAIL / 0 SKIP** |
| White-box frontend | `npx vitest run --config vitest.config.unit.ts` (từ `web-frontend/`) | `2026-12-20T16:53:06+07:00` | `2026-12-20T16:53:11+07:00` | **96 PASS / 0 FAIL / 0 SKIP** (9 file) |
| Java analytics service | `mvn -q test -Dtest='AnalyticsControllerCacheTest,AnswerOverlapCacheTest' -DfailIfNoTests=false` (từ `Code-spark/services/analytics-service`) | `2026-12-20T16:53:19+07:00` | `2026-12-20T16:53:28+07:00` | **PASS**, exit code 0 |
| Toàn vẹn report pack | `python3 scripts/verify_report_pack.py` | `2026-12-20T16:53:14+07:00` | `2026-12-20T16:53:14+07:00` | **PASS**: 272 link, 15/15 biểu đồ, 7/7 sơ đồ, 0 broken link, 0 file rỗng, 0 PNG sai DPI |
| E2E verify-fixes | `bash Code-spark/scripts/verify-fixes.sh` | `2026-12-20T17:02:47+07:00` | `2026-12-20T17:02:54+07:00` | **18 PASS / 0 FAIL** |
| E2E smoke regression | `bash Code-spark/scripts/smoke-regression.sh` | `2026-12-20T17:02:58+07:00` | `2026-12-20T17:03:01+07:00` | **26 PASS / 0 FAIL** |

Tổng số ca tự động chạy lại trực tiếp: **288 PASS / 0 FAIL / 0 SKIP** (148 pytest + 96 vitest + 18 verify-fixes + 26 smoke), cộng unit test Java analytics và kiểm tra toàn vẹn tài liệu đều PASS.

### Khởi động stack cho E2E

Lần đầu thử `docker compose -f Code-spark/docker-compose.yml -f Code-spark/docker-compose.profiles.yml --profile infra --profile core up -d` lúc `17:00:24+07:00` thất bại vì image `online-exam-service`/`eureka-server` dùng manifest `application/vnd.docker.distribution.manifest.v1+prettyjws`, không còn được containerd v2.1 hỗ trợ. Đây là vấn đề tương thích image, không phải RAM hay lỗi ứng dụng (RAM available lúc đó 8,64 GiB).

Khắc phục bằng cách khởi động riêng nhóm infra đã có image local (`docker compose -f Code-spark/docker-compose.yml --profile infra up -d postgres-db redis kafka ganache`, `17:00:44+07:00`) rồi chạy `bash Code-spark/scripts/start-all-services.sh` (`17:00:51–17:02:17+07:00`). `bash scripts/demo_ready.sh` lúc `17:02:27+07:00` xác nhận gateway `:8080`, online-exam `:9004/health`, proctoring `:8082/health` và `postgres-db` đều OK; cả 4 tài khoản mẫu đăng nhập thành công. RAM available còn 3,79 GiB, disk 225 GiB — đủ để chạy E2E.

### Thứ tự chạy E2E thực tế

Đề xuất ban đầu là smoke → verify-fixes, nhưng `smoke-regression.sh` đọc `/tmp/admin.token`, `/tmp/teacher.token`, `/tmp/user.token` do `verify-fixes.sh` tạo; chạy smoke trước lúc `17:02:37+07:00` trả lỗi `Thiếu token. Chạy scripts/verify-fixes.sh trước để đăng nhập.` và exit 1. Sau khi chạy `verify-fixes.sh` để tạo token, `smoke-regression.sh` chạy PASS 26/26. Đây là dependency thứ tự có ghi rõ trong header của `smoke-regression.sh`, không phải FAIL của ứng dụng.

Bộ `474 case ID` là tập hợp tổng hợp từ Phase 6 trong `STD.md`, không có một lệnh chạy đơn nào tạo ra đúng 474 ca trong một lần; do đó không có lệnh "full 474" để gọi trực tiếp.

## Đối chiếu đúng dòng gọi `answer-overlap` Phase 6 vs Phase 7

| Phase | Dòng code gọi `answer-overlap` | `examId` | `minShared` | `limit` | `timeout` | Thời gian đo | Session |
|---|---|---|---|---|---|---|---|
| 6 (`scripts/load_test_hot_apis.py:93`) | `"url": f"{GATEWAY}/analytics/answer-overlap?examId={EXAMPLE_EXAM_ID}"` với `EXAMPLE_EXAM_ID = "59c3703a-abe2-46f2-8725-c7f5622da783"` → `http://localhost:8080/analytics/answer-overlap?examId=59c3703a-abe2-46f2-8725-c7f5622da783` | có | không gửi | không gửi | `15` giây (`:117`) | 30 giây/API ở 10/30/50 VU (`:178`, mặc định `:178`) | Mỗi VU tạo một `requests.Session()` riêng trong `drive()` (`:111`) |
| 7 (`scripts/phase7/run_advanced_load.py:106`) | `"answer_overlap": ("GET", f"{G}/analytics/answer-overlap?examId={EXAM_ID}&limit=20", ah, None, None)` với `EXAM_ID = "bbbbbbbb-0000-4000-8000-000000000007"` → `http://localhost:8080/analytics/answer-overlap?examId=bbbbbbbb-0000-4000-8000-000000000007&limit=20` | có | không gửi | `20` | `15` giây (`:133`) | Step 10 giây/API ở 10/30/50/75/100 VU (`:214`); Soak mixed 30 VU × 300 giây (`:249`) | Mỗi VU tạo một `requests.Session()` riêng trong `drive()` (`:141`) và `drive_mixed()` (`:229`) |

Lưu ý: `/api/exam/quizzes` và `/exam/api/v1/exams` là endpoint `exams`, **không phải** dòng gọi `answer-overlap`. Hai script cùng gọi một endpoint analytics `/analytics/answer-overlap`; khác biệt nằm ở query (`limit=20` ở Phase 7), giá trị `examId`/dữ liệu seed, thời gian đo và bối cảnh chạy, không phải ở endpoint `exams`.

Kết luận đã hiệu chỉnh: Phase 6 đo 30 giây/API ở 10/30/50 VU với `examId=59c3703a-...`, không `limit`, đều 0% lỗi (P95 29,0/97,16/140,27 ms); Phase 7 thêm `limit=20`, đổi `examId` sang `bbbbbbbb-...`, đo 10 giây/API sau bước seed 30.000 submission và chịu thêm tải mixed 30 VU/5 phút, nên từ 30 VU xuất hiện timeout 15 giây với P95 ~15.036 ms. Nguyên nhân **nhiều khả năng là latency drift hoặc căng connection-pool (giả thuyết chưa được đo trực tiếp qua DB connection/thread pool)**; cache TTL 60 giây ở Phase 9 làm Soak sau đó về 0% lỗi/P95 48,19 ms nhưng tự nó không chứng minh cơ chế gốc. Không có bằng chứng cho thấy khác biệt `minShared` — tham số này không xuất hiện ở cả hai dòng gọi.
