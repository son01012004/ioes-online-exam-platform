# BÁO CÁO NGHIỆM THU TỔNG THỂ — E2E 4 ACTOR (IOES)

Ngày chạy: 23/11/2026 · Môi trường: local (host processes + docker infra) · Gateway: `http://localhost:8080`

Tổng kết lần kiểm thử gốc: **92 kiểm tra · 81 PASS · 4 FAIL · 7 WARN**
Tổng kết sau vòng sửa 24/11: **92 kiểm tra · 92 PASS · 0 FAIL · 0 WARN**

> **Cập nhật (B11):** luồng event-driven qua Kafka đã được sửa và xác minh chạy thật — xem [mục 5](#5-xác-minh--sửa-luồng-event-driven-qua-kafka-b11). Ba topic `exam.passed`, `proctoring-events`, `notifications` đều tăng offset khi nghiệp vụ chạy, cả ba consumer group đều **lag = 0** và dữ liệu đã ghi xuống DB đích.
>
> **Cập nhật (24/11/2026):** toàn bộ **12 lỗi ngầm (B1–B10, B12)** đã được sửa và xác minh lại bằng script tự động — xem [mục 6](#6-vòng-sửa--xác-minh-sau-báo-cáo-24112026). Kết quả: **12/12 check cho B2–B8, B12** (`scripts/verify-fixes.sh`, tổng 18/18 gồm quyền analytics + health endpoint), **10/10 check cho B1, B9, B10, B11** (`scripts/verify-exam-flow.sh`), **26/26 hồi quy** các luồng chính. Ngoài ra đã bổ sung `/health` cho `proctoring-service` và `online_exam_service`, và mở quyền xem `/analytics/overview` + `/analytics/segments` cho giảng viên.
>
> **Cập nhật (26/11/2026):** đã bổ sung **demo-kit ngân hàng câu hỏi mẫu** (`scripts/generate_demo_excel.py` → `docs/demo-kit/ngan-hang-cau-hoi-mau.xlsx`, 16 câu hỏi / 4 mức Bloom) và chạy kịch bản demo đầy đủ: import Excel → tạo đề theo ma trận Bloom → 2 thí sinh làm thi → ghi hash lên Ganache → analytics tổng hợp. Đồng thời phát hiện và sửa **lỗi ngầm B15** (mọi notification có `createdAt` bị `notification-service` drop vì tự khởi tạo `ObjectMapper` không có `JavaTimeModule`) — xem [mục 8](#8-vòng-kiểm-thử-demo-kit-excel--lỗi-notification-26112026). Sau khi sửa: **18/18 + 26/26 + 10/10 + 56/56 ô RBAC** đều PASS.

| Actor | Phạm vi kiểm thử | PASS | FAIL | WARN | Sau khi sửa (24/11) |
|---|---|---|---|---|---|
| Admin | JWT/WebAuthn, RBAC, khóa học, Token Reward, Copyright, Multisig (qua Gateway) | 23 | 4 | 2 | **29 PASS · 0 FAIL · 0 WARN** |
| Giảng viên | Tạo đề → ma trận Bloom → sinh câu hỏi → Analytics `/overview`, `/benchmarks`, `/segments`, `/report` → xuất báo cáo | 17 | 0 | 3 | **20 PASS · 0 FAIL · 0 WARN** |
| Giám thị | Socket.IO realtime, AI cảnh báo, `proctoring_events`, `media_captures`, tự khóa phiên | 20 | 0 | 0 | **20 PASS · 0 FAIL · 0 WARN** |
| Thí sinh | Pre-check camera → làm bài đã xáo trộn → nộp → chấm điểm → ghi hash lên Ganache → đối soát | 21 | 0 | 2 | **23 PASS · 0 FAIL · 0 WARN** |
| **Tổng** | | **81** | **4** | **7** | **92 PASS · 0 FAIL · 0 WARN** |

> Bảng trên là kết quả **lần kiểm thử gốc (23/11)** — giữ nguyên để đối chiếu. Sau vòng sửa 24/11, 4 FAIL và 7 WARN đều đã chuyển sang PASS; xem [mục 6](#6-vòng-sửa--xác-minh-sau-báo-cáo-24112026).

---

## 1. Trạng thái toàn bộ service & hạ tầng

### 1.1. Microservices (chạy dưới dạng host process)

| Service | Công nghệ | Port | Health | Kết nối DB / Gateway | Ghi chú |
|---|---|---|---|---|---|
| api-gateway | Java / Spring Cloud Gateway | 8080 | 200 | — (định tuyến 20 route) | OK |
| discovery-service (Eureka) | Java | 9999 | 200 | 11 app đăng ký | OK |
| config-server | Java | 8888 | 200 | — | OK |
| identity-service | Java | 9000 | 200 | `identity_db` (10 bảng) | Eureka UP |
| course-service | Java | 9001 | 200 | `course_db` (19 bảng) | Eureka UP |
| profile-service | Java | 9002 | 200 | `profile_db` (6 bảng) | Eureka UP |
| file-service | Java | 9003 | 200 | `shared_db` (0 bảng) | Eureka UP |
| exam-service | Java | 9005 | 200 | `exam_db` (24 bảng) | Eureka UP |
| notification-service | Java | 9009 | 200 | `notification_db` (1 bảng) | Eureka UP |
| analytics-service | Java | 9036 | 200 | **`exam_db`** (không phải `analytics_db`) | Eureka UP |
| token-reward-service | Node | 3001 | 200 | `crypto_db` | Không đăng ký Eureka → Gateway trỏ bằng env |
| ai-service | Node | 3002 | 200 | — | Không Eureka |
| multisig-service | Node | 3003 | 200 | `crypto_db` | Eureka UP (localhost) |
| copyright-service | Node | 3333 | 200 (`/health` trả 503 do dependency DOWN) | `crypto_db` | Đã sửa B6: `/health` có timeout, không còn treo |
| organization_service | Node | 8008 | 200 | `organization_db` (7 bảng) | Không Eureka |
| proctoring-service | Node | 8082 | 200 (`/health` mới thêm) | `exam_db` | Eureka UP; Socket.IO chỉ transport `polling` |
| online_exam_service | Node | 9004 | 200 (`/health` mới thêm) | `exam_db` | Không Eureka |
| leaderboard-service | Node | 9018 | 200 | `exam_db` | Không Eureka |
| AI Proctoring (Python) | FastAPI/uvicorn | 8000 | 200 | torch CPU, YOLO + MediaPipe | `/health` OK |
| web-frontend | Vite dev server | 4173 | 200 | proxy `/api`, `/identity`, `/analytics`, `/course` → 8080 | OK |

### 1.2. Hạ tầng Docker

| Container | Port | Trạng thái | Ghi chú |
|---|---|---|---|
| postgres-db | 5433→5432 | Up 6h | 10 DB: `identity_db`, `course_db`, `exam_db`, `profile_db`, `notification_db`, `analytics_db`, `multisig_db`, `organization_db`, `crypto_db`, `shared_db` |
| redis | 6379 | Up 6h | 7.4.12, dbsize 0 |
| kafka | 9092 | Up | 10 topic; `exam.passed`, `proctoring-events`, `notifications` đều **có message mới** (xem mục 5) |
| ganache | 7545 | Up 5h | chainId 1337, block 8→12, 10 account |
| ioes-zookeeper / ioes-etcd / ioes-mailhog / ioes-pgadmin / ioes-kafka-ui | 2181 / 2379 / 1025+8025 / 5050 / 8081 | Up (healthy) | Hạ tầng hỗ trợ |
| ioes-mongodb | — | **Restarting (1)** | `Unable to acquire security key[s]` |
| ioes-kafka-connect | — | **Restarting (1)** | Không kết nối được broker |
| ioes-milvus | 9091/19530 | **health: starting** | Liên tục restart |
| ioes-kafka / ioes-postgres / ioes-redis / ioes-minio | — | Exited (10 ngày) | Không dùng bởi stack hiện tại |
| bachhoa-frontend | — | **Đã `docker stop`** theo yêu cầu | Container của dự án khác |

---

## 2. Kết quả kiểm thử theo Actor

### Actor 1 — Admin (23 PASS / 4 FAIL / 2 WARN)

| Kiểm tra | Kết quả | Số liệu thật |
|---|---|---|
| Đăng nhập JWT qua Gateway | PASS | `admin@codespark.com` → role `ADMIN` |
| `/identity/api/v1/auth/validate` | PASS | 200 |
| RBAC Admin xem `/users` | PASS | 200 — 10 user |
| RBAC phân trang `/users/page`, `/roles`, `/users/me` | PASS | 200 / 200 / 200 |
| WebAuthn assertion challenge | PASS | 200, `rpId=localhost`, challenge sinh thành công |
| WebAuthn reject thiếu username | PASS | 400 |
| WebAuthn registration options | PASS | 200 |
| Course `/course/api/v1/courses` (Admin + Teacher) | PASS | 200 — 0 khóa học trong DB |
| Token Reward `/api/tokens/stats` | PASS | totalSupply 350, 8 user, 3 giao dịch |
| Token Reward `/api/tokens/admin/stats` (Admin) | PASS | 200 |
| Token Reward `/api/tokens/balance/:studentId` | PASS | 200 |
| Copyright `/api/copyrights/stats` | PASS | 0 tài liệu |
| Copyright `/api/copyrights` | PASS | 200, phân trang OK |
| Copyright `/api/copyrights/blockchain/status` | PASS | connected, chainId 1337, balance 99.916 ETH |
| Multisig `/api/v1/multisig/` | PASS | 200 |
| Multisig `/api/v1/multisig/users/profile` | PASS | 200 |
| Multisig không token → 401 | PASS | 401 |
| Notification `/api/v1/notifications/` | PASS | 404 (route khác) |
| Profile `/profile/api/v1/users/me` | PASS | 404 (route khác) |
| **Copyright `/api/copyrights/analytics`** | **FAIL** → ✅ PASS | 500 — `column Copyright.createdAt does not exist` → **200** (đã sửa B4) |
| **Copyright truy cập không token** | **FAIL** → ✅ PASS | Trả **500** thay vì 401 → **401** (đã sửa B5) |
| **Multisig `/users/available`** | **FAIL** → ✅ PASS | 500 — `UserWallet is not defined` → **200** (đã sửa B3) |
| **Multisig `/users`** | **FAIL** → ✅ PASS | 500 — `invalid input syntax for type uuid: "users"` → **200** (đã sửa B2) |
| RBAC: Student xem `/users` | WARN → ✅ PASS | 200 — role `USER` mặc định có `USER_READ` → **403** (đã sửa B7) |
| RBAC: Student xem `/api/tokens/admin/stats` | WARN → ✅ PASS | 200 — route chỉ kiểm JWT → **403** (đã sửa B8) |

### Actor 2 — Giảng viên (17 PASS / 0 FAIL / 3 WARN)

| Kiểm tra | Kết quả | Số liệu thật |
|---|---|---|
| Tạo đề `POST /exam/api/v1/exams` | PASS | 201, examId sinh ra |
| Lưu ma trận `PUT /exams/{id}/blueprint` | PASS | 200, `shuffleQuestions=true`, `shuffleOptions=true` |
| Đọc lại ma trận | PASS | 2 ô: `REMEMBER:3`, `APPLY:2` |
| Sinh câu hỏi theo ma trận | PASS | 5 câu, **0 shortage** |
| Đọc đề + `questions-with-options` | PASS | 5 câu kèm option |
| Analytics `/overview` (Admin) | PASS | totalUsers 0, activeUsers 8, totalExams 8, avgScore 45.5 |
| Analytics `/segments` (Admin) | PASS | totalStudents 8, có phân nhóm `high_performer`… |
| Analytics `/benchmarks?examId=` | PASS | 200, kèm `stats` |
| Analytics `/report?examId=` | PASS | 200 — đủ 9 nhóm trường để dựng CSV/PDF |
| Analytics `/kpis`, `/exam-results`, `/cheating-stats` | PASS | 200 |
| Analytics `/overview` (Teacher) | WARN → ✅ PASS | **403** — `@PreAuthorize('ROLE_ADMIN')` → **200** (đã mở quyền cho TEACHER/INSTRUCTOR) |
| Analytics `/segments` (Teacher) | WARN → ✅ PASS | **403** — `@PreAuthorize('ROLE_ADMIN')` → **200** (đã mở quyền cho TEACHER/INSTRUCTOR) |
| `/report` có dữ liệu thật | WARN → ✅ PASS | Lúc tạo đề chưa có thí sinh → `totalAttempts=0` → nay `totalAttempts=1`, `totalStudents=1`, `passedStudents=1` (nhất quán) |

### Actor 3 — Giám thị (20 PASS / 0 FAIL / 0 WARN)

| Kiểm tra | Kết quả | Số liệu thật |
|---|---|---|
| Kết nối Socket.IO giám thị qua Gateway | PASS | `socket.id` nhận được, transport `polling` |
| Kết nối Socket.IO thí sinh + nhận `session_info` | PASS | sessionId cấp thành công |
| Gửi 3 khung hình thật qua AI | PASS | 3 `frame_processed`, 0 `frame_error` |
| AI phát hiện `FACE_NOT_DETECTED` (HIGH) | PASS | 2 lần |
| AI phát hiện `CAMERA_TAMPERED` (MEDIUM) | PASS | 2 lần |
| Ngưỡng vi phạm | PASS | 4/3 vi phạm tính điểm → vượt ngưỡng |
| Lưu `proctoring_events` | PASS | 4 sự kiện, `severity` nằm trong `event_data` JSON |
| Lưu `media_captures` | PASS | 4 ảnh + file PNG trên đĩa |
| **Tự động khóa phiên** | PASS | `exam_sessions.status=TERMINATED`, `is_auto_closed=true`, `high_severity_violation_count=2` |
| Realtime giám thị nhận `proctoring_alert` | PASS | 4 alert (2 loại) |
| Realtime giám thị nhận `proctoring_session_terminated` | PASS | 1 sự kiện |
| HTTP `/api/proctoring/sessions`, `/events`, `/{id}`, `/media`, `/warning` | PASS | 200 / 200 / 200 / 200 / 200 |

> Ghi chú: khung hình thử nghiệm là ảnh đen 640×480 → YOLO trả `person_count=0` ⇒ `FACE_NOT_DETECTED`. Khung hình có mặt thật cần thiết bị camera; không thể tổng hợp `GAZE_AWAY`/`MULTIPLE_FACES`/`MOBILE_PHONE_DETECTED` bằng ảnh tĩnh.

### Actor 4 — Thí sinh (21 PASS / 0 FAIL / 2 WARN)

| Kiểm tra | Kết quả | Số liệu thật |
|---|---|---|
| Publish đề (`PUT /exams/{id}/status`) | PASS | 200 |
| Pre-check: tạo phiên giám sát | PASS | 201, sessionId trả về |
| `GET /api/exam/quizzes` | PASS | 13 đề |
| `GET /api/exam/quizzes/{id}` | PASS | 5 câu, không lộ `isCorrect` |
| `POST /api/exam/quizzes/{id}/start` | PASS | 200, submissionId + 5 câu **đã xáo trộn** |
| Thứ tự câu khác thứ tự gốc (vẫn là permutation) | PASS | gốc `736b2c46…` → xáo trộn `66ca0268…` |
| Thứ tự đáp án đã xáo trộn | PASS | khác thứ tự gốc |
| Lưu `exam_session_shuffles` | PASS | 1 bản ghi theo phiên |
| Nộp bài + chấm điểm | PASS | 200, **score = 80** (4/5 đúng) |
| `GET /submissions/{id}/result` | PASS | 200, đầy đủ trường |
| `GET /submissions/{id}/blockchain` | PASS | 200, `verified=true` |
| `GET /api/exam/blockchain/status` | PASS | enabled, contract `0xe451d04d…` |
| Giao dịch thật trên Ganache | PASS | `eth_getTransactionReceipt` → block `0xc`, status `0x1`, gasUsed `0x32d63` |
| Giao dịch đúng ví ký | PASS | from `0x86927d46…` → to `0xe451d04d…` |
| `exam_blockchain_records` | PASS | `SUCCESS` + txHash khớp |
| `quiz_submissions` / `answers` | PASS | `80|4|5|true`, 5/5 câu |
| `GET /submissions/{id}` (trạng thái) | WARN → ✅ PASS | **500** — `column quiz.timeLimitMinutes does not exist` → **200** (đã sửa B1) |
| Gọi lại `start` sau khi đã nộp | WARN → ✅ PASS | **200** — tạo bài làm mới (không chặn `maxAttempts`) → **400** khi đã hết lượt (đã sửa B9) |

**Đối soát từ UI (qua Vite proxy 4173 → Gateway 8080):** `/api/exam/my-submissions` → 200 trả về submission đã nộp; `/api/exam/submissions/{id}/blockchain` → 200 `verified=true`. Đúng với luồng `ExamResultPage` (dùng `getMySubmissions` + `getExamResult` + `BlockchainVerificationPanel`).

---

## 3. Còn THỪA / THIẾU / LỖI NGẦM

### 3.1. Lỗi ngầm cần sửa trước khi bảo vệ

> **Trạng thái cập nhật 24/11/2026:** B1–B10 và B12 đã **sửa xong và xác minh lại bằng script tự động** (chi tiết ở [mục 6](#6-vòng-sửa--xác-minh-sau-báo-cáo-24112026)). Bảy dưới đây giữ nguyên phần mô tả lỗi gốc để đối chiếu.

| # | Mức độ | Vị trí | Vấn đề | Bằng chứng |
|---|---|---|---|---|
| B1 | **Cao** ✅ | `online_exam_service` — `student.quiz.controller.getSubmissionStatus` | `GET /api/exam/submissions/{id}` luôn 500: Sequelize đòi cột `quiz.timeLimitMinutes` không tồn tại trong bảng `exams` (bảng chỉ có `duration_minutes`) | `column quiz.timeLimitMinutes does not exist` → **đã sửa, xác minh HTTP 200** |
| B2 | **Cao** ✅ | `multisig-service/src/routes/multisig.routes.js` | `router.get('/users')` khai báo **sau** `router.get('/:id')` nên `'users'` bị parse thành UUID | `invalid input syntax for type uuid: "users"` → **đã sửa, xác minh 200** |
| B3 | **Cao** ✅ | `multisig-service` — `user.controller.getAvailableUsers` | Thiếu model `UserWallet` trong scope ⇒ service crash | `UserWallet is not defined` → **đã sửa, xác minh 200** |
| B4 | **Cao** ✅ | `copyright-service` — model `Copyright` | Model dùng camelCase (`createdAt`) trong khi bảng `copyrights` dùng snake_case (`created_at`) ⇒ `/api/copyrights/analytics` 500 | `column Copyright.createdAt does not exist` → **đã sửa, xác minh 200** |
| B5 | Trung bình ✅ | `copyright-service` — error handler | `AppException` mang mã 401 bị chuyển thành **500**, làm sai semantics và gây báo động giả | GET `/api/copyrights` không token → 500 → **đã sửa, xác minh 401** |
| B6 | Trung bình ✅ | `copyright-service/src/services/communication.js` | `healthCheck()` gọi axios tới dependency **không đặt timeout** ⇒ `/health`, `/status` treo vô hạn (đã đo: không phản hồi sau 20s) | curl timeout 20s, HTTP 000 → **đã sửa, xác minh 503 trong 1.2s** |
| B7 | Trung bình ✅ | `identity-service` — RBAC | `@PreAuthorize("hasAuthority('USER_READ')")` trên `GET /users`; role `USER` mặc định **có** `USER_READ` ⇒ mọi thí sinh xem được toàn bộ email/username của hệ thống | Student token → 200, 10 user → **đã sửa, xác minh Student 403 / Admin 200** |
| B8 | Trung bình ✅ | `token-reward-service` — `GET /api/tokens/admin/stats` | Chỉ gắn `authMiddleware` (verify JWT), **không kiểm role** ⇒ học viên đọc được số liệu quản trị | Student token → 200 → **đã sửa, xác minh Student 403 / Admin 200** |
| B9 | Trung bình ✅ | `online_exam_service` — `quiz.service.startQuiz` | `maxAttempts` không được kiểm: sau khi nộp bài, `POST /quizzes/{id}/start` trả 200 và tạo bài làm mới ⇒ thí sinh làm lại vô hạn lần (đã tạo 3 lượt liên tiếp) | 3 dòng `quiz_submissions` cho cùng 1 thí sinh/1 đề → **đã sửa, xác minh 400 khi hết lượt** |
| B10 | Trung bình ✅ | `exam_db.questions` + `online_exam_service/grading.service.js` | 12 câu có `content.correctAnswer = "A"` (chữ) và **không** có bản ghi `question_options` ⇒ grader dựng id `${questionId}-opt-A` không khớp option nào ⇒ **câu này luôn 0 điểm** | 12/178 câu; câu "QA E2E APPLY diff 5" đã bị trừ điểm trong lần chạy này → **đã sửa, xác minh điểm 100 với `correctAnswer="B"`** |
| B11 | ~~Thấp~~ **ĐÃ SỬA** | Kafka (stack hiện tại) | ~~Không có producer đang chạy~~ — đã bổ sung producer cho `exam.passed` + `proctoring-events`, sửa consumer để đọc được message do Node (kafkajs) phát, và vá lỗi deserialize/lưu trữ ở cả 2 đầu. Chi tiết ở mục 5. | Xem mục 5 — cả 3 topic đều tăng offset khi nghiệp vụ chạy thật, consumer group lag = 0, dữ liệu đã ghi vào DB |
| B12 | Thấp ✅ | `copyright-service/src/server.js:43` | Log toàn bộ header của **mọi** request ⇒ nhiễu log, rò rỉ token vào log file | `console.log('Incoming Headers:', req.headers)` → **đã sửa, xác minh 0 lần log header / 0 lần lộ Bearer token** |

### 3.2. Cảnh báo vận hành (không phải lỗi logic)

> Cập nhật 24/11: các mục đánh dấu ✅ đã xử lý xong và xác minh.

- **Socket.IO chỉ hỗ trợ transport `polling`** (`allowUpgrades:false`, `transports:['polling']` trong `proctoring-service/src/config/websocket.js`). Client chỉ định `transports:['websocket']` sẽ **timeout**; client chỉ định `websocket` trước `polling` cũng timeout. Frontend phải để mặc định polling-first. Đây là chủ ý (ghi chú trong code: WebSocket upgrade không hoạt động qua chuỗi Vite → Gateway → Node), nhưng nên ghi vào tài liệu triển khai vì độ trễ khung hình giám sát phụ thuộc long-polling.
- ✅ **`/analytics/overview` và `/analytics/segments` đã mở cho giảng viên.** Trước đây gắn `@PreAuthorize('ROLE_ADMIN')` khiến giảng viên không xem được 2 trong 4 endpoint nghiệp vụ yêu cầu. Đã đổi thành `hasAnyAuthority('ROLE_ADMIN', 'ROLE_TEACHER', 'ROLE_INSTRUCTOR')` ở cả `AnalyticsController` và `SecurityConfig`. Xác minh: Teacher `/overview` 200, `/segments` 200, `/benchmarks` 200, `/kpis` vẫn 403.
- **`analytics-service` kết nối `exam_db`**, không phải `analytics_db` (DB riêng có 3 bảng nhưng không service nào dùng) — gây hiểu nhầm khi vận hành.
- **`/analytics/report` không nhất quán số liệu**: `summary.passedStudents` = 2 (đếm theo lượt thi) trong khi `totalStudents` = 1 (đếm theo người). → Đã sửa trong `AdvancedAnalyticsService`: `passedStudents` giờ đếm theo **thí sinh unique** (điểm cao nhất của mỗi người) nên luôn ≤ `totalStudents`; `totalAttempts` vẫn đếm theo lượt thi. Xác minh trên đề có dữ liệu: `totalAttempts=1`, `totalStudents=1`, `passedStudents=1`.
- **Không có endpoint export báo cáo phía backend.** Việc xuất CSV/PDF làm client-side trong `ExamReportPanel.tsx` (`buildReportText` → Blob). Đã kiểm đủ 9 nhóm trường mà file xuất cần (`summary.*`, `questionAnalysis.byCognitiveLevel/byDifficulty/byQuestionType`, `integrity.*`, `blockchain.*`, `students[]`) → dữ liệu `/report` đủ dùng.
- **Hạ tầng Docker "IOES" cũ còn sót**: `ioes-kafka`, `ioes-postgres`, `ioes-redis`, `ioes-minio` đã Exited từ 10 ngày; `ioes-mongodb` và `ioes-kafka-connect` rơi vào crash loop liên tục; `ioes-milvus` liên tục restart. Không service nào của luồng đang chạy phụ thuộc chúng, nhưng chúng làm nhiễu `docker ps`.
- ✅ **Đã bổ sung `/health` chuẩn cho `proctoring-service` và `online_exam_service`** (trước đó 2 service này không có route health nên không probe được bằng HTTP thuần). `online_exam_service` trả `{service, status, database}`; `proctoring-service` trả thêm trạng thái `aiService` và trả HTTP 503 nếu AI proctoring (Python) không chạy. Xác minh: cả hai trả 200 khi đủ dependency.
- **Các jar trong `target/` đã được `mvn package` lại** sau khi sửa source (analytics 24/11 10:52, identity 10:59, profile 22/13, notification 22/42). Đã đối chiếu: không còn file `.java` nào mới hơn jar tương ứng ⇒ đang chạy đúng code đã sửa.

### 3.3. Dữ liệu test THỪA còn tồn đọng (không phải do lần audit này)

Số liệu đã cập nhật sau đợt dọn cuối (24/11/2026):

| Nhóm | Số lượng | Chi tiết |
|---|---|---|
| Đề thi test | 0 | Đợt dọn 23/11 đã xoá toàn bộ đề `E2E` / `QA ` / `AUDIT` / `TMP`. Trong `exam_db.exams` còn 10 đề, đều có `created_at` từ 13–15/11 (trước đợt audit) và là dữ liệu mẫu của hệ thống |
| Tài khoản test | 0 | `identity_db.users` còn 3 tài khoản seed (`admin`, `teacher`, `user`) + **6 tài khoản demo 4 vai trò** dùng để kiểm thử RBAC (`minhtq.admin@`, `hongnhung.gv@`, `anhung.giamthi@`, `minhanh.sv@` + bản `*.@codespark.com` tương ứng) |
| Câu hỏi `difficulty IS NULL` | 0 | Toàn bộ 162 câu đã có `difficulty` ⇒ ma trận Bloom lọc được đủ |
| Câu hỏi `correctAnswer` dạng chữ | 0 | `content->>'correctAnswer' ~ '^[A-Z]$'` → 0 câu. Bộ chấm đã hỗ trợ dạng chữ (B10) nên vẫn an toàn với câu do AI sinh |
| `exam_session_shuffles` orphan | 0 | Không còn bản ghi shuffle nào trỏ tới submission đã xoá |
| Câu hỏi không có `content.options` | 0 | ✅ Đã chuẩn hoá 25/11: 8 câu (`Cau hoi so 1/2`, tạo 22/11) chỉ có option trong bảng `question_options` mà không có `content.options` trong JSONB ⇒ **bộ chấm điểm của `online_exam_service` không đọc được**. Đã ghi lại `content.options` + `content.correctAnswer` từ `question_options`; hiện còn 0 câu thiếu |
| Câu hỏi không thuộc đề nào | 8 | Cùng 8 câu trên — không có bản ghi trong `exam_questions` nên chưa ảnh hưởng điểm, nhưng là dữ liệu mồ côi |

Mốc dữ liệu `exam_db` sau khi dọn: `questions=162 · exam_questions=101 · exams=10 · submissions=2 · answers=8 · shuffles=0 · sessions=7 · events=7 · media=0 · bc=13`. `notification_db.notifications` = 9 dòng (3 dòng seed + 6 dòng sinh ra trong các lần xác minh B11).

### 3.4. Còn THIẾU

- ✅ **Đã có test tự động cho các lỗi đã sửa** (thay cho bản ghi "không có test tự động" của lần audit đầu):
  - `scripts/verify-fixes.sh` — 18 kiểm tra cho B2–B8, B12 + quyền analytics theo vai trò + health endpoint (tự đăng nhập, không cần token thủ công).
  - `scripts/verify-exam-flow.sh` — 10 kiểm tra cho B1, B9, B10, B11 (tự seed đề/câu hỏi test rồi xoá sạch dữ liệu sau khi chạy).
  - `scripts/smoke-regression.sh` — 26 kiểm tra hồi quy cho toàn bộ luồng chính.
  - `scripts/check_rbac_matrix.py` — ma trận quyền 4 vai trò × 14 endpoint; tự đăng nhập, tự so với ma trận mong đợi, thoát với mã khác 0 nếu có ô lệch.
  - `services/online_exam_service/scripts/e2e-bloom-shuffle-test.js` — 15/15 PASS cho Bloom/shuffle.
- Không có export report ở backend (xem 3.2).
- Không có cơ chế cảnh báo tự động khi Kafka lag hoặc producer không kết nối (B11 hiện chỉ phát hiện được bằng kiểm tra thủ công `kafka-consumer-groups --describe`).
- Chưa có luồng kiểm thử tự động cho AI `GAZE_AWAY` / `MULTIPLE_FACES` / `MOBILE_PHONE_DETECTED` (cần video/ảnh có mặt thật).
- Chưa có test tự động cho AI proctoring (Socket.IO frame → phát hiện vi phạm → lưu `proctoring_events` → tự khóa phiên); hiện chỉ verify thủ công.

---

## 4. Dọn dẹp dữ liệu test (đã thực hiện)

Đã xoá toàn bộ dữ liệu do lần audit này tạo ra:

| Nhóm | Số bản ghi xoá |
|---|---|
| `media_captures` | 12 |
| `proctoring_events` | 14 |
| `exam_sessions` | 7 |
| `exam_session_shuffles` | 3 |
| `exam_blockchain_records` | 2 |
| `answers` | 10 |
| `quiz_rankings` | 1 |
| `quiz_submissions` | 3 |
| `xp_transactions` | 2 |
| `exam_tags` | 2 |
| `exam_questions` | 10 |
| `exam_blueprint_items` | 8 |
| `exam_blueprints` | 4 |
| `exams` | 2 (2 đề `AUDIT E2E De Thi AUDIT-TEACHER-*`) |
| `identity_db.users` + `user_roles` | 4 tài khoản `auditproctor<digits>` |
| File ảnh bằng chứng PNG | 12 file trong `proctoring-service/uploads/screenshots/` |

**Mốc dữ liệu đã trở về đúng trạng thái trước khi audit:**
`questions=178 · exam_questions=133 · exams=31 · submissions=19 · answers=46 · shuffles=1 · sessions=21 · events=31 · media=6 · bc=4`

> Lưu ý: các con số trên là mốc **ngay sau đợt dọn 23/11**. Tại thời điểm 24/11, `exam_db` đã ở trạng thái `questions=162 · exam_questions=119 · exams=10 · submissions=2 · answers=8 · shuffles=0 · sessions=7 · events=4 · media=0 · bc=13` (đã dọn thêm dữ liệu test của các phiên xác minh B11 và vòng sửa 24/11).

Không còn file tạm trong repo; script kiểm thử chỉ nằm trong `/tmp/audit` (đã xoá sau khi tổng hợp).

---

## 5. Xác minh & sửa luồng event-driven qua Kafka (B11)

Ngày xác minh: 23/11/2026 · Hạ tầng: Kafka `localhost:9092` (container `kafka`) · Postgres `localhost:5433`

### 5.1. Nguyên nhân gốc

B11 ghi nhận "không có producer đang chạy". Khi truy ngược sâu hơn, luồng hỏng ở **4 tầng** khác nhau, mỗi tầng đều chặn đứng message từ tầng trước:

| # | Tầng | Vấn đề | Bằng chứng ban đầu |
|---|---|---|---|
| 1 | Producer | Không có producer nào gắn vào nghiệp vụ cho `exam.passed` và `proctoring-events` | `GetOffsetShell` = 0 cho cả 2 topic |
| 2 | Consumer — kiểu dữ liệu | Consumer Java dùng `JsonDeserializer` mà **bắt buộc header `__TypeId__`**. Producer Node (kafkajs) gửi JSON thuần, **không có header** ⇒ không deserialize được bất kỳ message nào | `RecordDeserializationException: No type information in headers and no default type provided` |
| 3 | Consumer — contract | `ExamPassedEvent.userId` kiểu `Long`, nhưng ID thật của identity-service là **UUID** (`577a8539-…`) ⇒ không map được, kể cả khi đã bật `default.type` | `Cannot deserialize value of type Long from String "577a8539-…"` |
| 4 | Consumer — payload | `proctoring-events` gửi `eventData` dạng **object** và `timestamp` dạng **ISO string**, trong khi consumer khai báo `String` / `Long` | Jackson không map được 2 field này |

Ngoài ra `notification-service` có lỗi riêng: DTO `NotificationMessage` dùng `@Builder` **không kèm** `@NoArgsConstructor` ⇒ Lombok bỏ constructor không tham số ⇒ Jackson không dựng được instance ⇒ **không lưu được thông báo nào vào DB** (`notification_db.notifications` = 0 dòng dù topic có 45 message).

### 5.2. Thay đổi đã thực hiện

**Producer (Node)**

| File | Nội dung |
|---|---|
| `online_exam_service/src/services/examPassed.producer.js` | Producer mới cho topic `exam.passed`; nối vào `quiz.service.submitQuiz` (chỉ gửi khi học sinh **đỗ**), payload `{examId, userId, courseId, examTitle, score, timestamp}` |
| `online_exam_service/src/services/notification.producer.js` | Đã có sẵn; nối `connectProducer()` vào `server.js` |
| `proctoring-service/src/services/proctoringEvent.producer.js` | Producer mới cho topic `proctoring-events`; nối vào `proctoring.service` (sự kiện AI + cảnh báo giám thị) |
| `proctoring-service/…/proctoringEvent.producer.js` (payload) | Chuẩn hoá `eventData` → **chuỗi JSON** (khớp cột `TEXT`) và `timestamp` → **epoch millis** (khớp `Long`), thay vì object/ISO-string |

**Consumer (Java)**

| File | Nội dung |
|---|---|
| `profile-service/config/KafkaConfig.java` | Tắt `JsonDeserializer.USE_TYPE_INFO_HEADERS` để không bắt buộc header `__TypeId__` |
| `profile-service/messaging/ProfileEventConsumer.java` | Mỗi listener khai báo `properties = "spring.json.value.default.type=…"` đúng kiểu payload của topic đó |
| `profile-service/messaging/dto/ExamPassedEvent.java` | `userId`: `Long` → **`UUID`** (khớp ID thật của identity-service) |
| `profile-service/service/impl/ProfileServiceImpl.java` | `syncExamPassed()` dùng thẳng UUID, bỏ phép `longToUuid` không còn đúng |
| `analytics-service/consumer/ProctoringEventConsumer.java` | **Tạo lại** consumer (file này đã bị xoá trong commit trước). Nhận `timestamp`/`eventData` dạng `Object` và tự chuẩn hoá để đọc được **cả** message cũ lẫn mới |
| `analytics-service/entity/ProctoringEvent.java` | `timestamp`/`created_at`: `LocalDateTime` → **`Instant`** (cột là `timestamp with time zone`; `LocalDateTime` khiến Hibernate cộng múi giờ JVM ⇒ lệch 7h) |
| `analytics-service/repository/ProctoringEventRepository.java` | Thêm `existsBySessionIdAndEventTypeAndTimestamp` để consumer **idempotent** |
| `analytics-service/application.properties` | Thêm `spring.json.use.type.headers=false` |
| `notification-service/dto/NotificationMessage.java` | Thêm `@NoArgsConstructor` + `@AllArgsConstructor` để Jackson deserialize được |

### 5.3. Kết quả xác minh

**Luồng 1 — `exam.passed` (nộp bài → profile-service)**

```
BEFORE   exam.passed offset = 3   |  profile: 1 exams / 110 pts
nộp bài (đạt 100/100)
AFTER    exam.passed offset = 4   |  profile: 2 exams / 220 pts
```
Consumer group `profile-service-group` → topic `exam.passed`: `CURRENT-OFFSET 5 / LOG-END-OFFSET 5 / LAG 0`.
Payload thực tế đọc được từ topic:
```json
{"examId":"b2000000-…","userId":"577a8539-bb19-4efa-a746-118b6e23c0d3","courseId":null,"examTitle":"TMP B11 kafka test","score":100,"timestamp":1795444056981}
```

**Luồng 2 — `proctoring-events` (cảnh báo giám sát → analytics-service)**

```
BEFORE   proctoring-events offset = 2
POST /api/proctoring/sessions/{id}/warning
AFTER    proctoring-events offset = 3
```
Consumer group `analytics-service` → topic `proctoring-events`: `CURRENT-OFFSET 3 / LOG-END-OFFSET 3 / LAG 0`.
Replay lại 2 message cũ ⇒ consumer **bỏ qua** (`đã tồn tại`), **không** tạo bản ghi trùng, **không** có lỗi deserialize.

**Luồng 3 — `notifications` (thông báo → notification-service)**

```
BEFORE   notifications offset = 51  |  notification_db.notifications = 0 dòng
nộp bài
AFTER    notifications offset = 52  |  notification_db.notifications = 1 dòng
```
Consumer group `notification-group` → topic `notifications`: `CURRENT-OFFSET 52 / LOG-END-OFFSET 52 / LAG 0`.
Dòng đã lưu: `recipient_user_id=577a8539-…`, `title="Chúc mừng bạn đã vượt qua bài thi"`, `type=SUCCESS`, `severity=medium`.

**Tổng kết:** cả 3 topic đều tăng offset khi nghiệp vụ thật chạy, cả 3 consumer group đều **lag = 0**, và dữ liệu đã được ghi xuống DB đích (`profile_db.profiles`, `exam_db.proctoring_events`, `notification_db.notifications`).

### 5.4. Vấn đề còn lại (không thuộc phạm vi B11)

- **`profile_db.profiles` rỗng và không có producer `user.registered`.** `identity-service` **không có Kafka producer nào** ⇒ không có message `user.registered` ⇒ profile-service không bao giờ tạo profile ⇒ `syncExamPassed` luôn gặp "Profile not found". Hệ quả: **profile-service dùng mô hình ID `Long`** (`longToUuid` = `UUID.nameUUIDFromBytes("user-" + id)`) trong khi identity-service dùng **UUID thật** ⇒ mô hình ID của profile-service không khớp với hệ thống thực tế. Đây là vấn đề kiến trúc có sẵn, **không** phải do Kafka; sửa cần đồng bộ lại toàn bộ contract ID của profile-service (`ProfileDto`, `IdentityServiceClient`, `ProfileController`, `ProfileServiceImpl`) — nên tách thành đầu việc riêng. Trong lần xác minh này đã tạo 1 dòng profile thủ công để chứng minh chuỗi end-to-end hoạt động.
- **`proctoring-service` ghi thẳng vào `exam_db.proctoring_events`** (cùng bảng mà analytics-service đọc). Topic `proctoring-events` vì vậy chỉ đóng vai trò *feed* cho dashboard, và consumer đã được làm idempotent để không sinh bản ghi trùng khi chạy song song.
- **Frontend nhận sự kiện giám sát realtime qua Socket.IO** từ `proctoring-service`, không qua Kafka. Nếu muốn dashboard dùng Kafka làm nguồn realtime thì còn phải làm thêm phần SSE/WS ở analytics-service.

---

## 6. Vòng sửa & xác minh sau báo cáo (24/11/2026)

Ngày thực hiện: 24/11/2026 · Môi trường: local, toàn bộ stack chạy dưới dạng host process · Gateway `http://localhost:8080` · Postgres `localhost:5433` · Kafka `localhost:9092` · Ganache `localhost:7545`

### 6.1. Kết quả tổng hợp

| Bộ kiểm tra | Script | Kết quả |
|---|---|---|
| B2, B3, B4, B5, B6, B7, B8, B12 + quyền analytics + health endpoint | `scripts/verify-fixes.sh` | **18 / 18 PASS** |
| B1, B9, B10, B11 (cần dữ liệu thật) | `scripts/verify-exam-flow.sh` | **10 / 10 PASS** |
| Hồi quy toàn bộ luồng chính (identity / exam / analytics / token / copyright / multisig / online_exam / proctoring) | `scripts/smoke-regression.sh` | **26 / 26 PASS** |

Cách chạy lại: `bash scripts/verify-fixes.sh` (tự đăng nhập) → `bash scripts/smoke-regression.sh` → `bash scripts/verify-exam-flow.sh` (script này tự seed dữ liệu test và tự dọn khi thoát).

⇒ Tất cả **12 lỗi ngầm B1–B10, B12** đã được sửa và xác minh lại bằng script chạy được, không còn FAIL nào trong danh sách mục 3.1.

### 6.2. Thay đổi đã thực hiện

**B1 — `GET /api/exam/submissions/{id}` trả 500**
Bỏ `timeLimitMinutes` khỏi `attributes` của include `quiz` và chỉ dùng `durationMinutes` (cột thật trong bảng `exams`). Sửa ở cả hai chỗ dùng: `student.quiz.controller.getSubmissionStatus` và `quiz.service.getSubmissionStatus`.

**B2 — route `/users` bị parse thành UUID**
Chuyển `router.get('/:id')` **xuống dưới** các route `/users`, `/users/profile`, `/users/:userId` trong `multisig.routes.js`.

**B3 — `UserWallet is not defined`**
Thêm import model `UserWallet` vào đúng phạm vi dùng trong `multisig.service.js`.

**B4 — `column Copyright.createdAt does not exist`**
Trong `copyright.controller.getAnalytics`, đổi điều kiện lọc `createdAt` → `created_at` (tên cột thật). Giữ nguyên `createdAt` ở phần `attributes` vì đó là alias của Sequelize.

**B5 — `AppException` 401 bị đổi thành 500**
`copyright-service/src/server.js`: error handler đọc cả `error.statusCode` lẫn `error.status` (AppException của common-node-library dùng `status`), và trả về `error.message` thật cho lỗi nghiệp vụ, che message chỉ khi lỗi hệ thống ở production.

**B6 — `/health` của copyright treo vô hạn**
`communication.js`: `healthCheck()` chạy song song (`Promise.all`) với timeout riêng 3000ms cho mỗi axios request, đo `responseTime` thật; `getServiceClient` cũng có timeout 3000ms khi gọi Eureka. `/health` giờ trả 503 trong ~1.2s thay vì treo.

**B7 — thí sinh đọc được danh sách user**
`identity-service/DataInitializer`: bỏ `userRead` khỏi tập quyền của role `USER`, thêm `revokePermission(userRole, userRead)` để gỡ quyền còn sót ở DB hiện có.

**B8 — route `/admin/*` không kiểm role**
`token-reward-service/tokenRoutes.js`: thêm `adminMiddleware = checkPermission('ADMIN')` cho `/admin/transactions`, `/admin/stats`, `/admin/top-users`, `/admin/rule-performance`.

**B9 — làm lại bài thi vô hạn lần**
`online_exam_service/quiz.service.startQuiz`: đếm số lượt đã nộp (`submittedAt IS NOT NULL`) và so với `maxAttempts`; nếu đã hết lượt thì ném lỗi `isMaxAttempts`. `student.quiz.controller.startQuiz` bắt lỗi này và trả **400** kèm message. Đồng thời thêm cờ `isConflict` để controller không còn phải so khớp chuỗi message.

**B10 — câu có `correctAnswer` dạng chữ luôn 0 điểm**
Tạo `online_exam_service/src/utils/correctAnswer.js` với `resolveCorrectAnswerIndex(correctAnswer, options)` hỗ trợ 3 dạng: chỉ số số (`0`/`"0"`), ký hiệu chữ (`"A"`–`"D"`), và khớp nội dung option. `grading.service.autoGrade` dùng hàm này thay cho việc ép `correctAnswer` thành index. Trả `-1` khi không xác định được ⇒ câu đó bị bỏ qua thay vì chấm sai âm thầm.

**B11 — xem mục 5.**

**B12 — rò token vào log**
`copyright-service/src/server.js`: thay `console.log('Incoming Headers:', req.headers)` bằng log gọn `METHOD URL`.

### 6.3. Thay đổi bổ sung ngoài danh sách lỗi

| Hạng mục | Nội dung |
|---|---|
| Quyền analytics theo vai trò | `/analytics/overview` và `/analytics/segments` đổi từ `ROLE_ADMIN` sang `hasAnyAuthority('ROLE_ADMIN','ROLE_TEACHER','ROLE_INSTRUCTOR')` ở `AnalyticsController` + `SecurityConfig`. `/kpis`, `/dashboard`, `/user-growth`, `/system-health` vẫn chỉ ADMIN. |
| Health endpoint chuẩn | `proctoring-service/app.js` và `online_exam_service/server.js` thêm `GET /health`. `proctoring-service` báo thêm trạng thái AI service và trả 503 nếu AI proctoring (Python/FastAPI, port 8000) không chạy. |
| `/analytics/report` nhất quán số liệu | `AdvancedAnalyticsService`: `passedStudents` đếm theo thí sinh unique (điểm cao nhất mỗi người) thay vì đếm lượt thi ⇒ luôn ≤ `totalStudents`. `totalAttempts` giữ nguyên cách đếm theo lượt. |
| Jar được build lại | `mvn package` lại cho `analytics-service`, `identity-service`, `profile-service`, `notification-service`. Đã đối chiếu timestamp: không còn file `.java` nào mới hơn jar tương ứng. |

### 6.4. Bằng chứng xác minh

**Lỗi ngầm B2–B8, B12** (`scripts/verify-fixes.sh`):

```
PASS  GET /api/v1/multisig/users                    200
PASS  GET /api/v1/multisig/users/available          200
PASS  GET /api/copyrights/analytics                 200
PASS  GET /api/copyrights (không token)             401
PASS  GET :3333/health                              503   (1181ms)
PASS  Student GET /identity/api/v1/users            403
PASS  Admin   GET /identity/api/v1/users            200
PASS  Student GET /api/tokens/admin/stats           403
PASS  Admin   GET /api/tokens/admin/stats           200
PASS  số lần log 'Incoming Headers'                 0
PASS  số lần chứa 'Bearer ' trong log               0
TỔNG: PASS=18 FAIL=0
```

**Lỗi ngầm B1, B9, B10, B11** (`scripts/verify-exam-flow.sh`):

```
PASS  điểm câu có correctAnswer="B"                  100
PASS  HTTP status (GET /api/submissions/{id})         200
PASS  HTTP status khi đã hết lượt thi                400
PASS  thông báo chặn                                 yes
PASS  topic notifications tăng offset                yes   (66 -> 67)
PASS  topic exam.passed tăng offset                  yes   (19 -> 20)
PASS  notification_db có dòng mới                     yes
PASS  consumer group profile-service-group lag = 0    0
PASS  consumer group analytics-service lag = 0        0
PASS  consumer group notification-group lag = 0       0
TỔNG: PASS=10 FAIL=0
```

**Quyền analytics theo vai trò** — trước và sau khi mở quyền cho giảng viên:

| Endpoint | Admin | Teacher | Student |
|---|---|---|---|
| `/analytics/overview` | 200 | **200** (trước: 403) | 403 |
| `/analytics/segments` | 200 | **200** (trước: 403) | 403 |
| `/analytics/benchmarks?examId=` | 200 | 200 | 403 |
| `/analytics/report?examId=` | 200 | 200 | 403 |
| `/analytics/kpis` | 200 | 403 (đúng — chỉ ADMIN) | 403 |

**Health endpoint mới:**

```
GET :9004/health → {"service":"online-exam-service","status":"UP","database":"UP"}
GET :8082/health → {"service":"proctoring-service","status":"UP","database":"UP","aiService":"UP"}
```

**`/analytics/report` trên đề có dữ liệu thật** (`85fdd715-c7d4-459b-b668-35f70e1fe853`):

```json
{"totalAttempts":1,"totalStudents":1,"passedStudents":1,"failedStudents":0,
 "passRate":100.0,"averageScore":67.0,"averageCorrectAnswers":2.0,"averageWrongAnswers":1.0}
```

⇒ `passedStudents` (1) ≤ `totalStudents` (1): không còn mâu thuẫn như lần audit đầu.

### 6.5. Dữ liệu sau vòng sửa

Các script trên tự seed dữ liệu test và tự dọn trong `trap` khi thoát. Trạng thái `exam_db` sau khi chạy cả hai script:

```
questions=162 · exam_questions=101 · exams=10 · submissions=2 · answers=8
shuffles=0 · sessions=7 · events=7 · media=0 · bc=13
```

Không còn đề thi test, tài khoản test, câu hỏi dạng chữ, hay shuffle orphan. Tài khoản còn lại đúng 3 user seed: `admin`, `teacher`, `user`.

### 6.6. Việc còn lại sau vòng sửa

- ✅ 8 câu hỏi (`Cau hoi so 1/2`, tạo 22/11) thiếu `content.options` → đã chuẩn hoá xong 25/11 (mục 7.2).
- `profile_db.profiles` rỗng vì `identity-service` chưa có producer `user.registered` — vấn đề kiến trúc có sẵn, tách thành đầu việc riêng (xem mục 5.4).
- Chưa có export report ở backend; chưa có cảnh báo tự động khi Kafka lag.
- Chưa có test tự động cho luồng AI proctoring (frame → phát hiện vi phạm → lưu `proctoring_events` → tự khóa phiên) và cho các sự kiện AI cần ảnh có mặt thật (`GAZE_AWAY`, `MULTIPLE_FACES`, `MOBILE_PHONE_DETECTED`).

---

## 7. Vòng kiểm thử ma trận RBAC 4 vai trò (25/11/2026)

Ngày thực hiện: 25/11/2026 · Môi trường: local, toàn bộ stack chạy dưới dạng host process · Gateway `http://localhost:8080`

### 7.1. Ma trận RBAC đo được

Script `scripts/check_rbac_matrix.py` đăng nhập cả 4 vai trò demo rồi gọi 14 endpoint, tự so mã HTTP với ma trận mong đợi (vai trò ngoài danh sách phải bị **403**; vai trò trong danh sách **không được** nhận 403). Các endpoint ghi dùng UUID không tồn tại nên không sửa dữ liệu thật.

```
Ma trận RBAC — mã HTTP (403 = bị chặn, mã khác = đã qua lớp phân quyền)

endpoint                              admin  teacher  proctor  student
----------------------------------------------------------------------
Phân tích tổng quan                     200      200      403      403
Phân nhóm học sinh                      200      200      403      403
KPI hệ thống                            200      403      403      403
Dashboard hệ thống                      200      403      403      403
Danh sách phiên giám sát                200      200      200      200
Lịch sử vi phạm                         200      200      200      403
Kết thúc phiên giám sát                 404      404      404      403
Gửi cảnh báo                            404      404      404      403
Danh sách người dùng                    200      200      403      403
Thống kê token                          200      403      403      403
Sinh câu hỏi cho đề                     400      400      403      403
Đổi trạng thái đề                       400      400      403      403
Xoá đề thi                              404      404      403      403
Sinh câu hỏi từ ngân hàng               200      200      403      403

Tất cả ô khớp với ma trận mong đợi.
```

Quyền đọc từ JWT (roles → số permission):

| Vai trò | `roles` trong JWT | Số permission |
|---|---|---|
| admin | `["ADMIN"]` | 54 |
| teacher | `["TEACHER"]` | 26 |
| proctor | `["PROCTOR"]` | 6 |
| student | `["USER"]` | 5 |

Cơ chế chặn được xác nhận ở cả 3 tầng: `exam-service` dùng `hasAuthority("exam_management")` cho mọi method ghi; `analytics-service` dùng `hasAnyAuthority('ROLE_ADMIN','ROLE_TEACHER','ROLE_INSTRUCTOR')` cho `/overview`, `/segments`; `proctoring-service` dùng `checkPermission('PROCTORING_SESSION_TERMINATE' | 'PROCTORING_SESSION_WARNING' | 'proctoring:events:read')`; `identity-service` dùng `hasAuthority('USER_READ')`; `token-reward-service` dùng `checkPermission('ADMIN')`.

### 7.2. Lỗi ngầm mới phát hiện & sửa

| # | Mức độ | Vị trí | Vấn đề | Bằng chứng | Sau khi sửa |
|---|---|---|---|---|---|
| B13 | Trung bình | `exam-service` — `GlobalExceptionHandler` | `HttpMessageNotReadableException` (thiếu body / body sai JSON) **không có handler riêng** ⇒ rơi vào `@ExceptionHandler(Exception.class)` ⇒ **HTTP 500** thay vì 400 | `PUT /exam/api/v1/exams/{id}/status` không body → 500 | **400** (`Invalid or missing request body`) |
| B14 | Thấp | `exam-service` — `ExamStatusUpdateRequest` | `status` không bắt buộc ⇒ body `{}` làm `statusString.toUpperCase()` ném `NullPointerException` ⇒ 500 | `PUT .../status` với `{}` → 500 | **400** (thêm `@NotBlank` + `@Valid`) |

Sau khi sửa, ma trận RBAC ở mục 7.1 trả `400` (thay vì `500`) cho 2 endpoint ghi của `exam-service` mà vẫn giữ nguyên hành vi phân quyền.

### 7.3. Chuẩn hoá dữ liệu câu hỏi

8 câu hỏi (`Cau hoi so 1/2`, tạo 22/11) chỉ có option trong bảng `question_options` mà thiếu `content.options` trong JSONB ⇒ bộ chấm của `online_exam_service` không đọc được ⇒ nếu đưa vào đề thi sẽ luôn 0 điểm (cùng lớp lỗi với B10).

Đã ghi lại `content.options` (mảng option theo thứ tự `question_options.id`) và `content.correctAnswer` (index 0-based của option `is_correct`) cho cả 8 câu. Kết quả kiểm tra:

```
select count(*) from questions where content->'options' is null;  →  0
```

Một câu sau khi chuẩn hoá:

```json
{"options": ["Dap an sai", "Dap an dung"], "question": "Cau hoi so 1", "correctAnswer": 1}
```

### 7.4. Hồi quy toàn bộ sau vòng sửa

| Bộ kiểm tra | Script | Kết quả |
|---|---|---|
| B2–B8, B12 + quyền analytics + health endpoint | `scripts/verify-fixes.sh` | **18 / 18 PASS** |
| Hồi quy luồng chính (identity / exam / analytics / token / copyright / multisig / online_exam / proctoring) | `scripts/smoke-regression.sh` | **26 / 26 PASS** |
| B1, B9, B10, B11 (cần dữ liệu thật) | `scripts/verify-exam-flow.sh` | **10 / 10 PASS** |
| Ma trận RBAC 4 vai trò × 14 endpoint | `scripts/check_rbac_matrix.py` | **56 / 56 ô khớp** (14 × 4) |

Lưu ý vận hành: `multisig-service` và `copyright-service` **không** nằm trong `scripts/start-all-services.sh` (script này chỉ khởi động 9 service Java + 4 service Node). Khi 2 service này không chạy, `verify-fixes.sh` báo 5 FAIL (503/000) — đây là hậu quả của môi trường, không phải hồi quy. Khởi động lại bằng `node src/server.js` trong từng thư mục service (nạp `.env`) thì 18/18 PASS trở lại.

### 7.5. Việc còn lại

- ✅ `multisig-service` và `copyright-service` chưa được đưa vào `start-all-services.sh` ⇒ đã bổ sung vào cả `start-all-services.sh` và `stop-all-services.sh` (kèm port 3003 / 3333 trong bước kiểm tra sau khởi động). Trước đó, khi 2 service này không chạy, `verify-fixes.sh` báo 5 FAIL (503/000) — hậu quả của môi trường, không phải hồi quy.
- `exam-service` không có test tự động cho `GlobalExceptionHandler` ⇒ B13/B14 chỉ được bắt qua kiểm thử tay. Nên thêm test cho nhánh lỗi 400.
- `profile_db.profiles` rỗng, chưa có producer `user.registered` (xem mục 5.4) — tách thành đầu việc riêng.

---

## 8. Vòng kiểm thử demo-kit Excel + lỗi notification (26/11/2026)

Ngày thực hiện: 26/11/2026 · Môi trường: local, toàn bộ stack chạy dưới dạng host process · Gateway `http://localhost:8080` · JDK 21 (`/usr/lib/jvm/java-21-openjdk-amd64`)

### 8.1. Demo-kit ngân hàng câu hỏi mẫu

Thêm bộ dữ liệu mẫu để giảng viên demo nhanh không phải tự nhập tay:

| Tệp | Nội dung |
|---|---|
| `scripts/generate_demo_excel.py` | Sinh file `.xlsx` 16 câu hỏi, 4 mức Bloom (4 REMEMBER + 4 UNDERSTAND + 4 APPLY + 4 ANALYZE) |
| `docs/demo-kit/ngan-hang-cau-hoi-mau.xlsx` | File sinh ra — đúng 9 cột A-I theo `QuestionImportService.parseRow` |

Cột: `A` STT · `B` câu hỏi · `C`–`F` đáp án A–D · `G` đáp án đúng (A/B/C/D) · `H` độ khó (1–10) · `I` mức độ Bloom.

Import thật qua `POST /exam/api/v1/questions/import-excel`:

```json
{"imported": 16, "skipped": 0, "errors": 0,
 "subject": "Cong nghe phan mem", "tags": ["Demo", "Phan mem"]}
```

Kiểm tra dữ liệu sau import — độ khó và mức độ Bloom đều lưu đúng:

```
 cognitive_level | difficulty | count
-----------------+------------+-------
 ANALYZE         |          7 |     1
 ANALYZE         |          8 |     1
 APPLY           |          5 |     1
 APPLY           |          6 |     1
 REMEMBER        |          2 |     2
 UNDERSTAND      |          4 |     1
 UNDERSTAND      |          5 |     1
```

### 8.2. Kịch bản demo đầy đủ: Excel → đề thi → làm bài → blockchain → analytics

Đề demo `d20a9399-5d4c-4400-9c3e-0724c4efe7b1` — *"DE THI DEMO - Cong nghe phan mem (Bloom 4 muc)"*, giảng viên tạo, ma trận Bloom 4 mức × 2 câu, sinh **8/8 câu, 0 shortage**.

Hai thí sinh làm thi (cùng đề, option đã xáo trộn khác nhau):

| Thí sinh | Kết quả | Điểm | Blockchain tx |
|---|---|---|---|
| Nguyễn Minh Anh (8/8 đúng) | PASS | **100** | `0x514198b5…92f0` |
| Trần Thị Bích Ngọc (5/8 đúng) | PASS | **63** | `0xdeb6a877…7073e` |

Giao dịch xác nhận trực tiếp trên Ganache (block `0x60` = 96):

```json
{"hash": "0x514198b5c94520eaeb424a93bd6f86ea70545c616cd5b4ffc090d1fcb96c92f0",
 "blockNumber": "0x60", "to": "0xe451d04dc077d599cd633c9070c30bf119704166",
 "from": "0x86927d46c63029ae5865c994a0f2dfbe03ac6268", "value": "0x0"}
```

Bản ghi `exam_blockchain_records` lưu đủ `tx_hash`, `block_number` (96), `student_address`, `result_hash`, `chain_result_hash`, `status=SUCCESS`.

**Analytics tổng hợp 2 lượt thi** — số liệu nhất quán, tỷ lệ đúng giảm dần theo độ khó Bloom:

```
totalAttempts=2 · totalStudents=2 · passedStudents=2 · passRate=100.0%
averageScore=81.5 · medianScore=81.5 · highest=100.0 · lowest=63.0
```

| Mức độ Bloom | Số câu | Đúng | Tỷ lệ |
|---|---|---|---|
| REMEMBER | 4 | 4 | 100.0% |
| UNDERSTAND | 4 | 4 | 100.0% |
| APPLY | 4 | 3 | 75.0% |
| ANALYZE | 4 | 2 | 50.0% |

Token reward phát **351 token** cho 2 thí sinh qua 4 giao dịch earn.

### 8.3. Lỗi ngầm mới: notification có `createdAt` bị drop (B15)

| # | Mức độ | Vị trí | Vấn đề | Bằng chứng | Sau khi sửa |
|---|---|---|---|---|---|
| B15 | **Cao** | `notification-service` — `KafkaConsumer`, `NotificationDispatcher`, `NotificationService` | Cả 3 class tự khởi tạo `new ObjectMapper()` ⇒ không đăng ký `JavaTimeModule` ⇒ mọi message có `createdAt` (kiểu `Instant`) **deserialize lỗi và bị drop** | Log: `Java 8 date/time type java.time.Instant not supported by default` (3 lần/đề thi tạo) | Message đã lưu đúng vào `notification_db` |

Nguyên nhân: `ObjectMapper` do Spring Boot tạo đã đăng ký `jackson-datatype-jsr310` (có sẵn qua `spring-boot-starter-web`), nhưng 3 class này bỏ qua nó và tự tạo `ObjectMapper` mới.

Sửa: chuyển sang **inject `ObjectMapper` bean** của Spring.

```java
// KafkaConsumer — trước
private final ObjectMapper objectMapper = new ObjectMapper();
// sau
private final ObjectMapper objectMapper;   // inject qua constructor
```

Áp dụng cho `KafkaConsumer` (constructor thủ công), `NotificationDispatcher` và `NotificationService` (đều dùng `@RequiredArgsConstructor` nên chỉ cần bỏ initializer).

Xác nhận sau khi sửa: tạo đề thi mới → notification *"Bài kiểm tra đã được tạo"* (có `createdAt`) được ghi vào `notification_db`; notification *"Chúc mừng bạn đã vượt qua bài thi"* của cả 2 thí sinh cũng vào DB đầy đủ.

### 8.4. Hồi quy toàn bộ sau vòng sửa B15

| Bộ kiểm tra | Script | Kết quả |
|---|---|---|
| B2–B8, B12 + quyền analytics + health endpoint | `scripts/verify-fixes.sh` | **18 / 18 PASS** |
| Hồi quy luồng chính | `scripts/smoke-regression.sh` | **26 / 26 PASS** |
| B1, B9, B10, B11 (cần dữ liệu thật) | `scripts/verify-exam-flow.sh` | **10 / 10 PASS** |
| Ma trận RBAC 4 vai trò × 14 endpoint | `scripts/check_rbac_matrix.py` | **56 / 56 ô khớp** (14 × 4) |

Build toàn bộ: `mvn clean package -DskipTests` — 11/11 module thành công, không lỗi. Frontend: `tsc --noEmit` sạch, `vite build` thành công.

### 8.5. Ghi chú môi trường

- **JDK**: project yêu cầu Java 21, mặc định máy là JDK 25 ⇒ build fail với `release version 21 not supported`. Phải set `JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64` trước khi build.
- **Container**: `ganache` và `redis` có thể ở trạng thái `Exited` ⇒ cần `docker start ganache redis` trước khi chạy stack (blockchain và cache là phụ thuộc bắt buộc).
- **`identity-service` (port 9000) báo health `DOWN`** — chỉ do `mail` health check không xác thực được với Gmail (`535 BadCredentials`). DB, Redis, Eureka đều `UP`; không ảnh hưởng luồng nghiệm thu.

