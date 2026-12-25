# Post-Freeze Verification — baseline `v1.1-final` (sau `v1.0-freeze` `6b7aa2c`)

- Ghi chú artifact gốc: `PHASE6_SUMMARY.json` được sinh tại commit `68759a3` — đây là mã commit tại thời điểm sinh artifact gốc, không phải lỗi lệch phiên bản.
- Thời điểm kiểm chứng v1.0-freeze: `2026-12-20 16:52–17:03 UTC+7`; thời điểm kiểm chứng bản Docker v1.1-docker: `2026-12-21 00:37–01:11 UTC+7`; thời điểm kiểm chứng baseline `v1.1-final`: `2026-12-21 06:16 UTC+7`.
- Tag `v1.0-freeze` vẫn trỏ tới `6b7aa2c4feec099fac1db3e034c2e704eb448ef7` và không bị ghi đè. Baseline cuối là commit `07522b9` với tag `v1.1-final`; commit `32b8f4e` trước đó mang tag `v1.1-docker`. Các commit tài liệu sau `07522b9` chỉ đồng bộ số liệu/hash, không thay đổi code hay Dockerfile.
- Phạm vi code: `v1.1-final` dùng lại trạng thái mã nguồn đã commit/tag `v1.1-docker` (`32b8f4e`), gồm Redis cache cho `answer-overlap` và các Dockerfile/image đã cập nhật. Không sửa thêm code ứng dụng hay Dockerfile trong bước đồng bộ tài liệu cuối.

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

## Kiểm thử lại trước khi gắn baseline `v1.1-final` (trên commit `32b8f4e`, 21/12/2026)

Chạy tuần tự trên trạng thái commit hiện tại, không build song song. RAM available sau ba lượt: **5,4 GiB**.

| Suite | Lệnh | Thời điểm kết thúc | Kết quả thực tế |
|---|---|---|---|
| Unit test Java analytics | `MAVEN_OPTS="-Xmx512m" mvn test` tại `Code-spark/services/analytics-service` | `2026-12-21T06:16:46+07:00` | **4 PASS / 0 FAIL / 0 SKIP**, `BUILD SUCCESS`, exit 0 (AnalyticsControllerCacheTest 1, AnswerOverlapCacheTest 3) |
| E2E smoke regression | `bash scripts/smoke-regression.sh` | `2026-12-21T06:16~06:17+07:00` | **26 PASS / 0 FAIL**, exit 0 |
| E2E verify-fixes | `bash scripts/verify-fixes.sh` | `2026-12-21T06:16~06:17+07:00` | **18 PASS / 0 FAIL**, exit 0 |

Bộ **244 ca tự động** (`148 pytest` + `96 vitest`) và tổng **288 ca** (`244` cộng `18 verify-fixes` + `26 smoke`) trong bảng trên là kết quả chạy từ lần `v1.0-freeze` (`6b7aa2c`) ngày 20/12/2026; không chạy lại trong đợt `v1.1-final` này. Ba suite nêu ở bảng ngay trên được chạy lại thật trên commit `32b8f4e`; các commit tài liệu sau đó chỉ ghi nhận kết quả và đồng bộ baseline, không thay đổi code/Dockerfile.

## Bản kiểm chứng Docker `v1.1-docker` (đã commit và gắn tag)

Từ 00:37 đến 01:11 UTC+7 ngày 21/12/2026, toàn bộ hạ tầng (`postgres-db`, `redis`, `kafka`, `ganache`, `eureka-server`) và profile `core` (`identity-service`, `exam-service`, `analytics-service`, `online-exam-service`, `api-gateway`) được dựng lại bằng `docker compose -f docker-compose.yml -f docker-compose.profiles.yml --profile infra --profile core`. Kết quả cuối: tất cả service thuộc compose project `code-spark` đều `Up (healthy)`; `demo_ready.sh` báo bốn health OK và 4/4 tài khoản đăng nhập thành công.

| Hạng mục | Lệnh / cách kiểm tra | Kết quả thực tế |
|---|---|---|
| verify-fixes | `bash scripts/verify-fixes.sh` | **18 PASS / 0 FAIL**, exit 0 |
| smoke regression | `bash scripts/smoke-regression.sh` | **26 PASS / 0 FAIL**, exit 0 (chạy sau verify-fixes để có token) |
| JWT/RBAC | `curl` tới `/identity/api/v1/auth/validate`, `/analytics/answer-overlap`, `/identity/api/v1/users` | Thiếu token/sai chữ ký/`alg=none` → **401**; STUDENT → **403**; ADMIN → **200** |
| Redis cache | `GET /analytics/answer-overlap?examId=71c3703a-abe2-46f2-8725-c7f5622da783&minShared=3&limit=20` | Lần 1 **MISS** (336,9 ms), lần 2 **HIT** (16,8 ms); khóa Redis tồn tại với TTL **60 giây** |
| Fallback Redis | `docker stop redis` rồi gọi endpoint | Vẫn **200**, `MISS → HIT`; cache in-memory 64 khóa/TTL 60 giây tiếp quản; `docker start redis` → healthy lại |
| Blockchain tamper-proof | `node scripts/e2e-blockchain-test.js` với `BLOCKCHAIN_RPC_URL=http://127.0.0.1:7545` | **27/27 PASS**: verified=true → sửa điểm → verified=false → khôi phục → verified=true |
| Python pytest | `.venv/bin/python -m pytest -q` trong `services/proctoring-service/ai-service` (chỉ ba file trong thư mục `tests/`: `test_head_pose.py`, `test_model_wrappers.py`, `test_temporal.py`) | **18 PASS**, exit 0; không nhầm với 148 ca pytest ở phần trước (18 + 130 ca script Phase 6) |
| Vitest | `npx vitest run --config vitest.config.unit.ts` trong `web-frontend/` | **96 PASS / 9 file**, exit 0 |
| Java unit test | `MAVEN_OPTS="-Xmx512m" mvn -q -ntp -Dtest=... -Dsurefire.failIfNoSpecifiedTests=false test` | **4 PASS / 0 FAIL**, exit 0 (1 controller cache + 3 answer-overlap cache) |
| Demo readiness | `bash scripts/demo_ready.sh` | Bốn health OK, 4/4 tài khoản đăng nhập, exit 0 |

RAM cuối cùng: `Mem: 14Gi`, dùng 7,5 GiB, available **6,9 GiB** (cao hơn ngưỡng 1,5 GiB). Trong một lần lặp trung gian, smoke ghi 25/26 do Eureka còn instance cũ trỏ tới `localhost` từ các service Node chạy trên host; sau khi xóa đăng ký stale và làm mới gateway, hai lần chạy liên tiếp ghi nhận verify-fixes 18/18 và smoke 26/26. Đây là sự cố discovery cache, không phải regression ứng dụng.

### Cấu hình cần nhớ khi chạy bản Docker

- Các service Java trong profile `core` nhận `JWT_SECRET` từ `.env` để token do Identity ký được các service khác xác minh.
- `api-gateway` có `extra_hosts: host.docker.internal:host-gateway` và `TOKEN_REWARD_SERVICE_URL=http://host.docker.internal:3001`, vì token-reward vẫn chạy trên host.
- `online-exam-service` dùng `BLOCKCHAIN_RPC_URL=http://ganache-cli:7545`; alias `ganache:8545` không phản hồi từ container này trên Docker/containerd hiện tại.
- Cache Redis của analytics bật khi có `REDIS_HOST=redis`, `REDIS_PORT=6379`, `ANALYTICS_CACHE_REDIS_ENABLED=true`, `ANALYTICS_CACHE_TTL_SECONDS=60`.


### Khởi động stack cho E2E

Lần đầu thử trước bản Docker `v1.1-docker`, lúc `17:00:24+07:00`, lệnh `docker compose ... --profile infra --profile core up -d` thất bại vì image `online-exam-service`/`eureka-server` dùng manifest `application/vnd.docker.distribution.manifest.v1+prettyjws`, không còn được containerd v2.1 hỗ trợ. Đây là vấn đề tương thích image, không phải RAM hay lỗi ứng dụng (RAM available lúc đó 8,64 GiB).

Khi đó đã khắc phục tạm thời bằng cách khởi động riêng nhóm infra đã có image local (`docker compose -f Code-spark/docker-compose.yml --profile infra up -d postgres-db redis kafka ganache`, `17:00:44+07:00`) rồi chạy `bash Code-spark/scripts/start-all-services.sh` (`17:00:51–17:02:17+07:00`). `bash scripts/demo_ready.sh` lúc `17:02:27+07:00` xác nhận gateway `:8080`, online-exam `:9004/health`, proctoring `:8082/health` và `postgres-db` đều OK; cả 4 tài khoản mẫu đăng nhập thành công. RAM available còn 3,79 GiB, disk 225 GiB — đủ để chạy E2E.

### Thứ tự chạy E2E thực tế

Đề xuất ban đầu là smoke → verify-fixes, nhưng `smoke-regression.sh` đọc `/tmp/admin.token`, `/tmp/teacher.token`, `/tmp/user.token` do `verify-fixes.sh` tạo; chạy smoke trước lúc `17:02:37+07:00` trả lỗi `Thiếu token. Chạy scripts/verify-fixes.sh trước để đăng nhập.` và exit 1. Sau khi chạy `verify-fixes.sh` để tạo token, `smoke-regression.sh` chạy PASS 26/26. Đây là dependency thứ tự có ghi rõ trong header của `smoke-regression.sh`, không phải FAIL của ứng dụng.

### Ghi chú lịch sử trước bản Docker `v1.1-docker`

Bộ `474 case ID` là tập hợp tổng hợp từ Phase 6 trong `STD.md`, không có một lệnh chạy đơn nào tạo ra đúng 474 ca trong một lần; do đó không có lệnh "full 474" để gọi trực tiếp.

## Đối chiếu đúng dòng gọi `answer-overlap` Phase 6 vs Phase 7

| Phase | Dòng code gọi `answer-overlap` | `examId` | `minShared` | `limit` | `timeout` | Thời gian đo | Session |
|---|---|---|---|---|---|---|---|
| 6 (`scripts/load_test_hot_apis.py:93`) | `"url": f"{GATEWAY}/analytics/answer-overlap?examId={EXAMPLE_EXAM_ID}"` với `EXAMPLE_EXAM_ID = "59c3703a-abe2-46f2-8725-c7f5622da783"` → `http://localhost:8080/analytics/answer-overlap?examId=59c3703a-abe2-46f2-8725-c7f5622da783` | có | không gửi | không gửi | `15` giây (`:117`) | 30 giây/API ở 10/30/50 VU (`:178`, mặc định `:178`) | Mỗi VU tạo một `requests.Session()` riêng trong `drive()` (`:111`) |
| 7 (`scripts/phase7/run_advanced_load.py:106`) | `"answer_overlap": ("GET", f"{G}/analytics/answer-overlap?examId={EXAM_ID}&limit=20", ah, None, None)` với `EXAM_ID = "bbbbbbbb-0000-4000-8000-000000000007"` → `http://localhost:8080/analytics/answer-overlap?examId=bbbbbbbb-0000-4000-8000-000000000007&limit=20` | có | không gửi | `20` | `15` giây (`:133`) | Step 10 giây/API ở 10/30/50/75/100 VU (`:214`); Soak mixed 30 VU × 300 giây (`:249`) | Mỗi VU tạo một `requests.Session()` riêng trong `drive()` (`:141`) và `drive_mixed()` (`:229`) |

Lưu ý: `/api/exam/quizzes` và `/exam/api/v1/exams` là endpoint `exams`, **không phải** dòng gọi `answer-overlap`. Hai script cùng gọi một endpoint analytics `/analytics/answer-overlap`; khác biệt nằm ở query (`limit=20` ở Phase 7), giá trị `examId`/dữ liệu seed, thời gian đo và bối cảnh chạy, không phải ở endpoint `exams`.

Kết luận đã hiệu chỉnh: Phase 6 đo 30 giây/API ở 10/30/50 VU với `examId=59c3703a-...`, không `limit`, đều 0% lỗi (P95 29,0/97,16/140,27 ms); Phase 7 thêm `limit=20`, đổi `examId` sang `bbbbbbbb-...`, đo 10 giây/API sau bước seed 30.000 submission và chịu thêm tải mixed 30 VU/5 phút, nên từ 30 VU xuất hiện timeout 15 giây: 29/30 mẫu status `0` (P95 15.036,33 ms); 50/75/100 VU timeout 100% (theo `phase7_step_samples.csv`). Nguyên nhân **nhiều khả năng là latency drift hoặc căng connection-pool (giả thuyết chưa được đo trực tiếp qua DB connection/thread pool)**; cache TTL 60 giây ở Phase 9 làm Soak sau đó về 0% lỗi/P95 48,19 ms nhưng tự nó không chứng minh cơ chế gốc. Không có bằng chứng cho thấy khác biệt `minShared` — tham số này không xuất hiện ở cả hai dòng gọi.

## Đợt Security Patch & Full Verification `v1.2-secfix` (25/12/2026)

Mở đóng băng có kiểm soát từ baseline quét trước vá `45acc57` để vá CRITICAL/HIGH của Trivy (chi tiết trước→sau trong `DEVSECOPS_SCAN_SUMMARY.md` mục 4), rồi chạy lại toàn bộ kiểm thử **tuần tự** (không song song). RAM available trước lượt pytest: **7,9 GiB** (`free -h`, Mem 14Gi); sau E2E (stack + service host vẫn chạy): **4,6 GiB**. Swap 4,0 GiB đã dùng gần hết trong suốt lượt chạy của máy dev.

| Suite | Lệnh | Kết quả thực tế |
|---|---|---|
| pytest (AI + Phase 6) | `Code-spark/services/proctoring-service/ai-service/.venv/bin/python -m pytest -q` | **148 PASS / 0 FAIL**, 21,29 s, 11:02:40–11:03:04+07:00 |
| vitest (frontend) | `NODE_OPTIONS=--max-old-space-size=1024 npx vitest run --config vitest.config.unit.ts` (`web-frontend/`) | **96 PASS / 0 FAIL** (9 file), 11:03:07–11:03:13+07:00 |
| mvn test analytics | `mvn test` tại `services/analytics-service` (qua container `maven:3.9.9-eclipse-temurin-21`) | **4 PASS / 0 FAIL**, `BUILD SUCCESS` |
| mvn test discovery-service | `mvn test` tại `services/discovery-service` | **1 PASS / 0 FAIL**, `BUILD SUCCESS` (Eureka khởi động thật trong test) |
| Stack E2E | `docker compose -f Code-spark/docker-compose.yml -f Code-spark/docker-compose.profiles.yml --profile infra --profile core up -d`, chờ healthy | `eureka-server`, `postgres-db`, `redis`, `kafka`, `ganache`, identity/exam/analytics/online-exam/api-gateway đều **healthy**; gateway được restart một lần để đăng ký lại với Eureka sau khi stack cũ có instance stale |
| verify-fixes (E2E 18 ca) | `bash Code-spark/scripts/verify-fixes.sh` | **18 PASS / 0 FAIL** — ca B6 kỳ vọng đúng bản chất: `copyright :3333/health` trả **503 DEGRADED** nhưng phản hồi trong 1.191 ms (< 5 s) nên PASS |
| smoke-regression (E2E 26 ca) | `bash Code-spark/scripts/smoke-regression.sh` (chạy sau verify-fixes để có token) | **26 PASS / 0 FAIL** ở lượt chạy cuối 11:11:40+07:00 |
| demo readiness | `bash scripts/demo_ready.sh` | 4/4 tài khoản mẫu đăng nhập OK qua gateway |
| Dọn dữ liệu test | `python3 Code-spark/scripts/cleanup_expired_media.py --dry-run` (DB qua `Code-spark/.env`, cổng 5433) | `DRY-RUN:RETENTION_DAYS=30:...:ROWS=0` — không còn bản ghi `media_captures` quá 30 ngày, không có rác tích tụ phải xoá |

Ghi chú trung thực: hai lượt smoke đầu cho 24/26 rồi 25/26 vì Eureka còn instance `localhost` cũ của proctoring-service (đăng ký khi service chạy như tiến trình host ở chế độ development) khiến gateway Docker thỉnh thoảng trỏ nhầm — sau khi restart `eureka-server` (xoá instance stale; proctoring đăng ký lại bằng IP LAN) và restart gateway, lượt chạy tuần tự cuối đạt 26/26 và sáu lần gọi thử liên tiếp tới `/api/proctoring/sessions` đều 200. Đây là lỗi trạng thái discovery của môi trường chạy lẫn host/Docker, không phải regression của bản vá; không sửa logic ứng dụng trong đợt này. Tổng ca tự động lượt cuối: 148 + 96 + 4 + 1 + 18 + 26 = **293 PASS / 0 FAIL**.
