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

- Admin: `/admin/dashboard`, `/admin/users`, `/admin/courses`, `/admin/admin`, `/admin/security`.
- Teacher: `/admin/exams`, `/admin/analytics` (tab "Báo cáo thi", nút Excel/CSV/PDF).
- Proctor: `/admin/proctoring` + `SessionDetailModal` (`img[data-testid="screen-snapshot-preview"]`).
- Student: `/exam/:examId/pre-check` → `/exam/:examId/take` → `/exam/:examId/result`.

Regex bảo vệ route: `ProtectedRoute` + `RoleGate`, token lấy từ `localStorage.accessToken`.
