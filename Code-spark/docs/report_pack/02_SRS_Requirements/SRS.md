# SRS — Software Requirements Specification (IOES)

Phiên bản: Phase 4, baseline `b19d31a`. Số liệu và tên bảng đối chiếu trực tiếp code/schema thật; không dùng lại thuật ngữ công nghệ không hiện diện trong repository.

## 1. Phạm vi và Actor

Hệ thống gồm đúng 4 Actor người dùng: `Quản trị viên (Admin)`, `Giảng viên (Instructor/Teacher)`, `Giám thị (Proctor)`, `Thí sinh (Student)`. `AI Proctoring` (Python FastAPI) và `Blockchain` (Ganache + `ExamRecord.sol`) là phân hệ nội bộ `<<system>>`.

## 2. Yêu cầu chức năng (FR)

| ID | Yêu cầu | Actor chính | Liên kết |
|---|---|---|---|
| FR-01 | Đăng nhập/refresh JWT, lưu `accessToken` ở localStorage | Cả 4 | US-STU-01, J1–J4 |
| FR-02 | Quản lý người dùng, vai trò, permissions | Admin | US-ADM-01 |
| FR-03 | Quản lý khóa học | Admin, Teacher | US-ADM-03 |
| FR-04 | Tạo/sửa/xuất bản đề thi, ma trận Bloom | Teacher | US-TCH-01 |
| FR-05 | Pre-check camera và toàn màn hình (`getDisplayMedia` monitor) | Student | US-STU-02 |
| FR-06 | Làm bài `/take`, trộn câu theo `exam_session_shuffles` | Student | US-STU-03 |
| FR-07 | Nộp bài, chấm điểm, lưu `answers`/`quiz_submissions.score` | Student | US-STU-04 |
| FR-08 | Xem kết quả, đối soát blockchain | Student, Teacher | US-STU-04 |
| FR-09 | API `GET /analytics/answer-overlap` | Teacher, Admin | US-TCH-03 |
| FR-10 | Danh sách phiên giám thị và modal chi tiết | Proctor | US-PRC-01/02 |
| FR-11 | Nộp ảnh màn hình `POST /sessions/:id/screenshots` | Student (owner), Proctor/Admin | US-STU-02 |
| FR-12 | Ghi/xử lý vi phạm, gửi cảnh báo, dừng phiên | Proctor | US-PRC-03 |
| FR-13 | Banner cảnh báo trong lúc làm bài | Student | US-STU-03 |
| FR-14 | Cấu hình hệ thống, trạng thái module blockchain, audit log | Admin | US-ADM-02 |
| FR-15 | Xuất Excel/PDF báo cáo | Teacher, Admin | US-TCH-02 |

## 3. Yêu cầu phi chức năng (NFR)

| ID | Yêu cầu | Kiểm chứng |
|---|---|---|
| NFR-01 | Bảo mật JWT: thiếu/sai chữ ký/sửa payload/`alg=none` → 401 | 4/4 case JWT PASS |
| NFR-02 | RBAC: STUDENT gọi API Admin → 403 | J5a, J5b PASS |
| NFR-03 | Chống sửa điểm: `verified=false` khi điểm bị đổi; khôi phục → `true` | J6 PASS |
| NFR-04 | Hiệu năng 4 API nóng ở 10/30/50 VUs, error rate 0% | 155.522 mẫu, LOAD_TEST_REPORT |
| NFR-05 | Giao diện 1440×900, 4 Actor, chụp tự động | 21 PNG, BLACK_BOX_RESULTS |
| NFR-06 | Fixture giảm cảnh báo giả: temporal debounce 2.5s/3.0s | FP 87 → 0 |
| NFR-07 | Tài liệu/sơ đồ tiếng Việt, PNG 300 DPI, font DejaVu Sans | 7 diagram PNG |
| NFR-08 | Bộ nhớ an toàn: Load test và Playwright chạy tuần tự | Log Phase 3 |

## 4. Ràng buộc hệ thống

- Java Spring Boot: Gateway `:8080`, Identity `:9000`, Course `:9001`, Profile `:9002`, Exam `:9005`, Analytics `:9036`, Notification `:9009`.
- Node.js/Express: Online Exam `:9004`, Proctoring `:8082`, AI gateway `:3002`, Organization `:8008`, Leaderboard `:9018`, Multisig `:3003`, Token reward `:3001`, Copyright `:3333`.
- Python FastAPI: AI proctoring (trong `ai-service`, `solvePnP` + `TemporalDebouncer`).
- PostgreSQL `:5433` (exam_db, identity_db, course_db, crypto_db…), Redis `:6379`, Kafka `:9092`, Ganache `:7545`.
- Smart contract tên thật trong mã nguồn là `ExamRecord.sol` (Solidity ^0.8.20). Tên `ExamResultRegistry.sol` trong đề cập dự án được hiểu là tên mô tả; mọi tài liệu dùng tên mã nguồn để khớp 100% code.

## 5. Đặc tả Use Case chính

| UC | Actor | Luồng chính | Kết quả |
|---|---|---|---|
| UC-01 Đăng nhập | Cả 4 | Nhập email/password → POST login → lưu JWT | Role gate chuyển hướng đúng |
| UC-02 Quản lý đề thi | Teacher | Tạo đề → thêm câu → ma trận Bloom → publish | `exams`, `exam_questions`, `exam_blueprints` |
| UC-03 Làm bài | Student | Pre-check → `/take` → trả lời → nộp | `quiz_submissions`, `answers`, `exam_session_shuffles` |
| UC-04 Giám thị | Proctor | Xem sessions → mở modal → xử lý event | `proctoring_events`, `exam_sessions` |
| UC-05 Answer-overlap | Teacher/Admin | Chọn examId → gọi API → xem pairs | `pairs[].suspicionScore` |
| UC-06 Blockchain | Student/Admin | Nộp bài → ghi hash → đối soát | `exam_blockchain_records.verified/checks` |

## 6. Ma trận phân quyền RBAC (4 Actor × 14 nhóm chức năng = 56 ô)

Ký hiệu: `✓` = toàn quyền, `R` = chỉ đọc, `✗` = bị từ chối (JWT trả 403).

| # | Nhóm chức năng | Quản trị viên | Giảng viên | Giám thị | Thí sinh |
|---:|---|:---:|:---:|:---:|:---:|
| 1 | Xác thực/JWT (login, refresh) | ✓ | ✓ | ✓ | ✓ |
| 2 | Quản lý người dùng, role | ✓ | ✗ | ✗ | ✗ |
| 3 | Quản lý khóa học | ✓ | ✓ | R | R |
| 4 | Quản lý đề thi, câu hỏi | ✓ | ✓ | R | R |
| 5 | Ma trận Bloom & trộn đề | ✓ | ✓ | ✗ | R |
| 6 | Bài nộp/kết quả cá nhân | R | R | R | ✓ |
| 7 | Analytics answer-overlap | ✓ | ✓ | ✗ | ✗ |
| 8 | Phiên giám thị (danh sách) | ✓ | R | ✓ | R |
| 9 | Modal webcam/snapshot | ✓ | ✗ | ✓ | ✗ |
| 10 | Nộp screenshot màn hình | ✓ | ✗ | ✓ | ✓ (chủ sở hữu) |
| 11 | Vi phạm & cảnh báo | ✓ | R | ✓ | R |
| 12 | Blockchain verify | ✓ | R | R | ✓ (bài của mình) |
| 13 | Xuất Excel/PDF | ✓ | ✓ | ✗ | ✗ |
| 14 | Cấu hình/audit log | ✓ | ✗ | ✗ | ✗ |

Đối chiếu thực tế: `GET /identity/api/v1/users` với token STUDENT → **403** (J5b); `GET /analytics/answer-overlap` với token STUDENT → **403** (J5a); token ADMIN hợp lệ → **200** (J7). Các ô `✗` ở nhóm 7 được bảo vệ bởi `ROLE_ADMIN/ROLE_TEACHER/ROLE_INSTRUCTOR` trong `AnalyticsController`.

## 7. Tiêu chí nghiệm thu

- 56 ô RBAC khớp với kiểm tra JWT 8/8 PASS.
- Mọi FR có ít nhất một test case trong [STD.md](../05_STD_Testing/STD.md) và link tới artifact Phase 3.
- Không dùng công nghệ ngoài stack thật liệt kê ở mục 4.
