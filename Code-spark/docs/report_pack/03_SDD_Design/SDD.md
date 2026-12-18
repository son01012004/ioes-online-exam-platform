# SDD — Software Design Document (IOES)

Phiên bản: Phase 4, baseline `b19d31a`. Mọi thiết kế dưới đây trích từ mã nguồn/schema thật; sơ đồ được sinh bởi [`scripts/generate_sdd_diagrams.py`](../../../../scripts/generate_sdd_diagrams.py) và lưu cả mã `.dot` cạnh ảnh PNG 300 DPI.

## 1. Kiến trúc tổng thể

![Kiến trúc tổng thể IOES](diagrams/01_architecture.png)

- Client: giao diện React/Vite cho 4 Actor, chạy cổng 4173 (`npm run preview`).
- Gateway: Spring Boot `:8080`, JWT filter + route rewrite (`/identity/**`, `/api/exam/**` → `/api/**`, `/analytics/**`, `/api/proctoring/**`).
- Core services: Spring Boot (Identity, Course, Exam, Analytics, Profile, Notification) và Node.js/Express (Online Exam `:9004`, Proctoring `:8082`, Organization `:8008`, Leaderboard `:9018`,…).
- AI Proctoring: Python FastAPI `:3002`, `solvePnP` 3D + `TemporalDebouncer`; nhận frame qua proctoring-service.
- Hạ tầng: PostgreSQL `:5433`, Redis `:6379`, Kafka `:9092` (`proctoring-events`, `exam.passed`, `notifications`), Ganache `:7545`.
- Blockchain: contract `ExamRecord.sol` (Solidity ^0.8.20), ảnh hưởng đến bảng `exam_blockchain_records`.

## 2. Use Case — chuẩn 4 Actor

![Use Case 4 Actor](diagrams/02_use_case_4_actors.png)

AI Proctoring & Blockchain không xuất hiện dưới dạng Actor người dùng; chúng là luồng nội bộ trong hệ thống.

## 3. Thiết kế CSDL thật

![ERD exam_db](diagrams/03_erd_real_schema.png)

Schema JSON nguồn: [`exam_db_schema.json`](../06_Datasets_and_Benchmarks/exam_db_schema.json) (38 bảng, trích bằng `pg_constraint`). Bảng chính:

| Bảng | Cột chính | Ràng buộc |
|---|---|---|
| `exams` | id (PK), title, exam_type, status, duration_minutes, pass_score, max_attempts, start_at, end_at | — |
| `questions` | id (PK), text/content(jsonb), type, score, difficulty, cognitive_level, organization_id | — |
| `question_options` | id (PK), question_id, content, is_correct | FK → `questions(id)` |
| `exam_questions` | id (PK), exam_id, question_id, display_order, score | FK → `exams`, `questions` |
| `exam_blueprints` / `exam_blueprint_items` | id (PK), exam_id / blueprint_id, cognitive_level, difficulty_min/max, question_count | FK → `exams` / `exam_blueprints` |
| `quiz_submissions` | id (PK), quiz_id, student_id, score, answers, total_questions, is_final, submitted_at, time_spent_seconds | `student_id` là UUID từ `identity_db` (không FK chéo DB) |
| `answers` | id (PK), submission_id, question_id, selected_answer, is_correct, score | FK → `quiz_submissions(id)` |
| `exam_sessions` | id (PK), exam_id, submission_id, user_id, status, max_severity_level, violation_threshold_count, is_auto_closed | FK → `exams`, `quiz_submissions` |
| `proctoring_events` | id (PK), session_id, event_type, event_data, timestamp | FK → `exam_sessions(id)` |
| `media_captures` | id (PK), session_id, capture_type, capture_url, timestamp | FK → `exam_sessions(id)` |
| `exam_session_shuffles` | id (PK), submission_id, quiz_id, student_id, question_order, option_order, seed | — |
| `exam_blockchain_records` | id (PK), submission_id (UNIQUE), exam_id, student_id, result_hash, chain_result_hash, tx_hash, status, block_number | — |

Chỉ số hiệu năng thực tế: `answers(submission_id, question_id)`, `quiz_submissions(quiz_id, student_id, is_final, submitted_at)`, `proctoring_events(session_id, event_type, created_at)`, `media_captures(session_id, timestamp)`.

## 4. API Contract các endpoint lõi

| Endpoint | Auth | Request | Response/ý nghĩa |
|---|---|---|---|
| `POST /identity/api/v1/auth/login` | public | `{usernameOrEmail, password}` | `{accessToken, refreshToken, tokenType:"Bearer", user:{id, roles[], permissions[]}}` |
| `GET /api/exam/quizzes` | JWT | — | `{success, data:[{id,title,status,totalQuestions}]}` (PUBLISHED/OPEN) |
| `GET /api/exam/quizzes/:id` | JWT | — | `{data:{id,title,timeLimitMinutes,questions[]}}` (giấu đáp án đúng) |
| `POST /api/exam/quizzes/:id/start` | JWT | — | tạo submission + `exam_session_shuffles` |
| `POST /api/exam/submissions/:id/submit` | JWT (chủ bài) | `{answers:[{questionId, selectedOptionId/selectedAnswer}]}` | chấm điểm, ghi `answers`, Kafka `exam.passed`, blockchain |
| `GET /api/exam/submissions/:id/blockchain` | JWT (chủ bài) | — | `{verified, status, txHash, resultHash, chainResultHash, checks[]}` |
| `GET /analytics/answer-overlap?examId=&minShared=3&limit=20` | Admin/Teacher | — | `{examId,totalSubmissions,pairs:[{submissionIdA/B,sharedQuestions,matchingAnswers,wrongMatchingAnswers,overlapRate,suspicionScore}]}` |
| `POST /api/proctoring/sessions/:id/screenshots` | JWT + ownership | `{imageData (base64 ≤2MB), label?}` | `201 {id, captureUrl, createdAt}`, ghi `media_captures` |
| `GET /api/proctoring/sessions/:id/events` | JWT + permission | — | danh sách `proctoring_events` |
| `WS /ws` | JWT | camera frame / `SCREEN_SHARE_STOPPED` | sự kiện realtime tới giao diện giám thị |

## 5. Luồng nộp bài & đối soát Blockchain

![Sequence nộp bài và blockchain](diagrams/04_seq_exam_blockchain.png)

1. `POST /submissions/:id/submit` → lưu `answers`, cập nhật `quiz_submissions.score`.
2. `BlockchainService` tính SHA-256-off-chain `studentId|examId|examTitle|score|maxScore|totalViolations|criticalViolations`.
3. Gọi `ExamRecord.startExamSession()`, `recordCheatingViolation()`, `completeExamSession()` trên Ganache; on-chain hash là `keccak256(abi.encodePacked(examId, student, score, maxScore, timeSpent, violationCount, criticalCount))`.
4. Lưu TxHash/result_hash vào `exam_blockchain_records`.
5. `GET /submissions/:id/blockchain` so sánh 3 lớp: tx confirmed, keccak on-chain khớp hash tính lại, SHA-256 khớp bản ghi → `verified`.

Thiết kế contract thật: [`ExamRecord.sol`](../../../../Code-spark/services/online_exam_service/contracts/ExamRecord.sol). (*Tên `ExamResultRegistry.sol` trong yêu cầu là cách gọi mô tả; file triển khai thực tế là `ExamRecord.sol`.*)

## 6. Luồng AI Proctoring & chụp màn hình

![Sequence AI proctoring](diagrams/05_seq_ai_proctoring_screen.png)

- `screenShareManager.start()` gọi `getDisplayMedia({video:{displaySurface:'monitor'},audio:false})`, từ chối nếu surface không phải `monitor`, nén JPEG 1280×720 q=0.55.
- `useAICameraMonitor` gửi snapshot mỗi 5 giây (`POST /screenshots`) và ngay lập tức khi blur/tab-switch.
- AI service dùng `solvePnP` để ước lượng yaw/pitch/roll, áp ngưỡng 30°/25°/25°, sau đó `TemporalDebouncer` 2.5s (gaze/head) và 3.0s (face missing).
- Khi track màn hình `ended`, sự kiện `SCREEN_SHARE_STOPPED` được emit → banner trong `/take`.

## 7. Thuật toán trộn đề theo Bloom

![Flowchart Bloom shuffle](diagrams/06_algo_bloom_shuffle.png)

`exam_blueprints` + `exam_blueprint_items` xác định `question_count` cho từng `cognitive_level`; nếu ngân hàng `questions` không đủ thì nới `difficulty_min/max`; seed ngẫu nhiên theo submission dùng để trộn câu và phương án, lưu vào `exam_session_shuffles`.

## 8. Thuật toán Head Pose & Collusion

![Flowchart headpose và collusion](diagrams/07_algo_headpose_collusion.png)

- Head pose: landmark → solvePnP → ngưỡng góc → debounce → `proctoring_events`.
- Collusion: `quiz_submissions` + `answers` → ước lượng năng lực → wrong-answer z-score → `suspicionScore` → `GET /analytics/answer-overlap`.

## 9. Giao diện & điều hướng

- Quản trị viên (Admin): `/admin/dashboard`, `/admin/users`, `/admin/courses`, `/admin/admin`, `/admin/security`.
- Giảng viên (Teacher): `/admin/exams`, `/admin/analytics` (tab "Báo cáo thi", nút Excel/CSV/PDF).
- Giám thị (Proctor): `/admin/proctoring` + `SessionDetailModal` (`img[data-testid="screen-snapshot-preview"]`).
- Thí sinh (Student): `/exam/:examId/pre-check` → `/exam/:examId/take` → `/exam/:examId/result`.

Regex bảo vệ route: `ProtectedRoute` + `RoleGate`, token lấy từ `localStorage.accessToken`.

## 10. Kiến trúc nạp model AI

YOLO và bộ phân loại hành vi được nạp theo cơ chế "tùy chọn có kiểm soát": trọng số tùy chỉnh chỉ được dùng khi tệp tồn tại, ngược lại hệ thống rơi về model nền an toàn.

- **YOLO phát hiện hành vi thi.** `yoloModelConfig.js` (`Code-spark/services/proctoring-service/src/services/yoloModelConfig.js`) đọc biến `YOLO_CUSTOM_WEIGHTS` và trả cấu hình `{enabled, weights, fallback, baseWeights}`; `ai.service.js` gửi trường `yoloWeights` kèm frame sang AI service. Phía Python, `model_wrappers.resolve_weights(custom_path, base_path)` chỉ trả `fallback: false` khi `Path(custom_path).is_file()`, còn lại trả đường dẫn `yolov8n.pt` với `fallback: true` (COCO). `main.py` đọc `AI_YOLO_WEIGHTS` hoặc `YOLO_CUSTOM_WEIGHTS` khi khởi động và gọi `_apply_request_yolo()` nếu request có trọng số; response trả `yolo_weights` để truy vết lý do (`weights_not_found`, `applied`).
- **ResNet18 phân loại hành vi.** `TorchBehaviorClassifier` (`Code-spark/services/proctoring-service/ai-service/behavior_classifier.py`) nạp checkpoint torchvision, nhận diện backbone theo tiền tố khóa (`classifier.` → MobileNetV3-Small, ngược lại → ResNet18), đọc class map từ `ckpt["classes"]` (mặc định 5 nhãn `cheating`, `giving code`, `giving object`, `looking friend`, `normal act`), tiền xử lý 224×224 với chuẩn hóa ImageNet và trả `{label, confidence, fallback, classes}`. Khi thiếu weight, wrapper trả `normal act` với `confidence 0.0`, `fallback: true` thay vì ném lỗi.

Bằng chứng huấn luyện và checksum trọng số nằm ở [`../06_Datasets_and_Benchmarks/PHASE5_TRAINING_SUMMARY.md`](../06_Datasets_and_Benchmarks/PHASE5_TRAINING_SUMMARY.md); trọng số không được commit vào kho.

## 11. Luồng chụp snapshot màn hình định kỳ 5 giây

`screenShareManager.start()` gọi `getDisplayMedia({video:{displaySurface:'monitor'}, audio:false})`, từ chối nếu surface không phải `monitor`, khung hình được vẽ lên canvas và nén bằng `toDataURL('image/jpeg', 0.55)` (1280×720). Trong `useAICameraMonitor`, `setInterval(5000)` gọi `captureScreenSnapshot('SCREEN_PERIODIC')`; snapshot cũng được chụp ngay khi đổi tab (`TAB_SWITCH`), mất focus (`BLUR`) và khi track màn hình kết thúc (`SCREEN_SHARE_STOPPED`).

```text
getDisplayMedia (monitor, ~5 fps)
  └─ canvas 1280×720 → toDataURL('image/jpeg', 0.55)  → chuỗi base64
       └─ POST /api/proctoring/sessions/:id/screenshots  { imageData, label }
            └─ authenticateToken → requireSessionOwnership
                 └─ uploadScreenSnapshot → proctoringService.saveScreenSnapshot
                      ├─ giới hạn payload ≤ 2 MB, ghi tệp uploads/screenshots/
                      └─ INSERT media_captures (session_id, capture_type='SCREENSHOT', capture_url, timestamp)
                           └─ khi vi phạm được ghi nhận: examBlockchain.service
                                └─ computeScreenshotHash(screenshotPath) = SHA-256 hex
                                     └─ ExamRecord.sol recordCheatingViolation(..., screenshotHash)
```

Chỉ **hash SHA-256** của ảnh được lưu on-chain trong struct `Violation.screenshotHash`; ảnh gốc ở lại hệ thống tệp/DB ngoài chuỗi. Hàm `computeScreenshotHash` nằm ở `Code-spark/services/online_exam_service/src/services/blockchain.service.js`.

## 12. DTO request/response mẫu (JSON)

**Đăng nhập** — `POST /identity/api/v1/auth/login`

```json
// Request
{ "usernameOrEmail": "user@codespark.com", "password": "••••••" }
// Response 200 (AuthResponse)
{
  "accessToken": "eyJhbGciOi...",
  "refreshToken": "eyJhbGciOi...",
  "tokenType": "Bearer",
  "user": { "id": "uuid", "roles": ["STUDENT"], "permissions": [] }
}
```

**Danh sách đề** — `GET /api/exam/quizzes`

```json
{ "success": true, "data": [{ "id": "uuid", "title": "Kiểm tra giữa kỳ", "status": "OPEN", "totalQuestions": 40 }] }
```

**Chi tiết đề** — `GET /api/exam/quizzes/:id` (đáp án đúng bị lược bỏ bởi `toQuizDetailResponse`)

```json
{
  "success": true,
  "data": {
    "id": "uuid", "title": "Kiểm tra giữa kỳ", "description": "...", "timeLimitMinutes": 60,
    "questions": [{
      "id": "uuid", "content": "Nội dung câu hỏi", "type": "MULTIPLE_CHOICE", "displayOrder": 1,
      "options": [{ "id": "uuid-opt-0", "content": "Phương án A" }, { "id": "uuid-opt-1", "content": "Phương án B" }]
    }]
  }
}
```

**Snapshot màn hình** — `POST /api/proctoring/sessions/:id/screenshots`

```json
// Request (JWT Bearer, imageData ≤ 2 MB)
{ "imageData": "data:image/jpeg;base64,/9j/4AAQ...", "label": "SCREEN_PERIODIC" }
// Response 201
{ "id": "uuid", "captureUrl": "/uploads/screenshots/<uuid>.jpg", "createdAt": "2026-12-19T06:00:00.000Z" }
```

**Trùng đáp án** — `GET /analytics/answer-overlap?examId=&minShared=3&limit=20` (`AnswerOverlapResponse`)

```json
{
  "examId": "uuid", "totalSubmissions": 120,
  "pairs": [{
    "submissionIdA": "uuid-a", "submissionIdB": "uuid-b",
    "studentIdA": "uuid-sa", "studentIdB": "uuid-sb",
    "sharedQuestions": 40, "matchingAnswers": 36, "wrongMatchingAnswers": 20,
    "overlapRate": 0.9, "suspicionScore": 0.87,
    "submittedAtA": "2026-12-19T05:40:00", "submittedAtB": "2026-12-19T05:41:30"
  }]
}
```

## 13. Sơ đồ trạng thái phiên thi

Trạng thái phiên thi là góc nhìn tổng hợp từ nhiều tầng lưu trữ thật: `exam_sessions.status` (`ACTIVE`, `COMPLETED`, `TERMINATED`, `ABANDONED`), trạng thái chia sẻ màn hình ở giao diện (`IDLE`, `SHARING`, `STOPPED`, `RECOVERING`), trạng thái bản ghi blockchain (`PENDING`, `SUCCESS`, `FAILED`, `NOT_RECORDED`) và `exams.status` (`DRAFT`, `SCHEDULED`, `OPEN`/`PUBLISHED`, `CLOSED`).

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Giảng viên tạo đề (exams.status=DRAFT)
    DRAFT --> SHARING: Thí sinh pre-check xong, getDisplayMedia(monitor)=OK
    SHARING --> EXAMINING: POST /quizzes/:id/start → exam_sessions ACTIVE
    EXAMINING --> SCREEN_SHARE_STOPPED: track ended / tab-switch / blur
    SCREEN_SHARE_STOPPED --> SHARING: chia sẻ lại (RECOVERING → SHARING)
    EXAMINING --> SUBMITTED: POST /submissions/:id/submit
    SCREEN_SHARE_STOPPED --> SUBMITTED: nộp bài / hết giờ
    EXAMINING --> TERMINATED: Giám thị dừng phiên / vượt ngưỡng vi phạm
    SUBMITTED --> VERIFIED: blockchain record SUCCESS + đối soát hash khớp
```

| Trạng thái | Nguồn dữ liệu thật | Ý nghĩa |
|---|---|---|
| `DRAFT` | `exams.status` | Đề đang soạn, chưa mở cho thí sinh |
| `SHARING` | `screenShareManager` (client) | Đã chia sẻ toàn màn hình, chưa bắt đầu làm bài |
| `EXAMINING` | `exam_sessions.status = ACTIVE` | Phiên thi đang hoạt động |
| `SCREEN_SHARE_STOPPED` | sự kiện `proctoring_events` | Mất chia sẻ màn hình, banner cảnh báo ở Giám thị |
| `SUBMITTED` | `quiz_submissions.is_final` | Đã nộp, đang chờ ghi chuỗi |
| `VERIFIED` | `exam_blockchain_records.status = SUCCESS` | Hash SHA-256/keccak256 khớp, đối soát thành công |

## 14. Cấu hình `docker-compose.profiles.yml`

Tệp `Code-spark/docker-compose.profiles.yml` bổ sung giới hạn tài nguyên cho stack gốc (`docker-compose.yml` giữ nguyên) theo 4 profile; chạy từ thư mục `Code-spark`:

```bash
docker compose -f docker-compose.yml -f docker-compose.profiles.yml --profile infra up -d
docker compose -f docker-compose.yml -f docker-compose.profiles.yml --profile infra --profile core up -d
docker compose -f docker-compose.yml -f docker-compose.profiles.yml --profile infra --profile ai-cpu up -d
docker compose -f docker-compose.yml -f docker-compose.profiles.yml --profile infra --profile ai-gpu up -d
```

| Profile | Dịch vụ | Giới hạn RAM chính | Cổng |
|---|---|---|---|
| `infra` | postgres-db, redis, kafka, ganache, mongo-db, eureka-server, prometheus, grafana | PostgreSQL 1G, Kafka 768M, MongoDB 640M, Ganache/Redis/Prometheus 512M/256M/384M | `5433`, `6379`, `9092`, `7545` |
| `core` | api-gateway, identity-service, exam-service, online-exam-service | Mỗi Java service 512M (JVM `-Xmx384m`); Node 384M | `8080`, `8081`, `8083`, `3005` |
| `ai-cpu` | proctoring-service-cpu | 512M (`PROCTORING_DEVICE=cpu`) | `5001` |
| `ai-gpu` | proctoring-service-gpu (CUDA 12.4 runtime) | 1G + 1 GPU (`nvidia` driver) | `5001` |

Khuyến nghị cho máy 8–16 GB RAM: bật từng nhóm profile, không bật `ai-cpu` và `ai-gpu` đồng thời.

## 15. Danh mục sơ đồ thiết kế

Bảy sơ đồ 300 DPI (kèm mã `.dot` cùng thư mục) được sinh bởi [`scripts/generate_sdd_diagrams.py`](../../../../scripts/generate_sdd_diagrams.py):

- [01_architecture.png](diagrams/01_architecture.png) — kiến trúc tổng thể (§1)
- [02_use_case_4_actors.png](diagrams/02_use_case_4_actors.png) — use case 4 Actor (§2)
- [03_erd_real_schema.png](diagrams/03_erd_real_schema.png) — ERD schema thật (§3)
- [04_seq_exam_blockchain.png](diagrams/04_seq_exam_blockchain.png) — tuần tự nộp bài & blockchain (§5)
- [05_seq_ai_proctoring_screen.png](diagrams/05_seq_ai_proctoring_screen.png) — tuần tự AI proctoring & chụp màn hình (§6, §11)
- [06_algo_bloom_shuffle.png](diagrams/06_algo_bloom_shuffle.png) — thuật toán trộn đề theo Bloom (§7)
- [07_algo_headpose_collusion.png](diagrams/07_algo_headpose_collusion.png) — head pose & collusion (§8)
