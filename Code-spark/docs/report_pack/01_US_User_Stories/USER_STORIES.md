# User Stories — Hệ thống thi trực tuyến IOES

Phiên bản: Phase 4 (baseline `b19d31a`). Tất cả story bám sát 4 Actor chuẩn: **Quản trị viên (Admin)**, **Giảng viên (Instructor/Teacher)**, **Giám thị (Proctor)**, **Thí sinh (Student)**. AI Proctoring và Blockchain là phân hệ nội bộ `<<system>>`, không phải Actor người dùng.

## Nhóm A — Quản trị viên (Admin)

### US-ADM-01 — Quản lý người dùng (Ưu tiên: Cao)
Là Quản trị viên, tôi muốn tạo/khóa người dùng và gán vai trò để hệ thống có đúng 4 nhóm quyền.
- **Given** tôi đã đăng nhập với vai trò ADMIN.
- **When** tôi mở `/admin/users`, chọn "Thêm người dùng" và lưu bản ghi có role TEACHER.
- **Then** bản ghi xuất hiện trong danh sách, token ADMIN gọi `GET /identity/api/v1/users` trả 200; token STUDENT gọi cùng API trả 403 (đã kiểm chứng tại JWT J5b).

### US-ADM-02 — Cấu hình hệ thống (Ưu tiên: Trung bình)
Là Quản trị viên, tôi muốn chỉnh cấu hình chung và xem trạng thái module blockchain.
- **Given** tôi truy cập `/admin/admin` tab "Cài đặt".
- **When** tôi lưu một cấu hình và mở `/admin/security`.
- **Then** giá trị mới được lưu và trạng thái module `ExamRecord.sol` hiển thị kèm RPC `127.0.0.1:7545`.

### US-ADM-03 — Giám sát toàn hệ thống (Ưu tiên: Cao)
Là Quản trị viên, tôi muốn xem dashboard, danh sách khóa học và audit log để điều hành hệ thống.
- **Given** dữ liệu đã có trong `identity_db`, `course_db`, `exam_db`.
- **When** tôi mở `/admin/dashboard`, `/admin/courses`, `/admin/admin` tab "Audit Log".
- **Then** các bảng dữ liệu tải thành công, screenshot lưu tại `07_Screenshots/01_admin/`.

## Nhóm B — Giảng viên (Instructor/Teacher)

### US-TCH-01 — Quản lý đề thi (Ưu tiên: Cao)
Là Giảng viên, tôi muốn tạo đề thi, ma trận Bloom và xuất bản để thí sinh làm bài.
- **Given** tôi đăng nhập bằng `teacher@codespark.com` (token TEACHER).
- **When** tôi mở `/admin/exams` và chọn "Thêm đề thi".
- **Then** đề thi mới lưu vào bảng `exams`, câu hỏi liên kết qua `exam_questions`, ma trận qua `exam_blueprints`/`exam_blueprint_items`.

### US-TCH-02 — Xem kết quả và xuất báo cáo (Ưu tiên: Cao)
Là Giảng viên, tôi muốn xem kết quả thi và xuất Excel/CSV/PDF.
- **Given** có ít nhất một bài nộp trong `quiz_submissions`.
- **When** tôi mở `/admin/analytics` tab "Báo cáo thi" và bấm "Excel"/"CSV"/"PDF".
- **Then** dữ liệu báo cáo hiển thị và tệp được tạo; giao diện được chụp tại `07_Screenshots/02_teacher/`.

### US-TCH-03 — Phân tích trùng đáp án (Ưu tiên: Cao)
Là Giảng viên, tôi muốn gọi phân tích `answer-overlap` để phát hiện cặp bài nghi ngờ.
- **Given** token TEACHER hợp lệ và examId tồn tại.
- **When** tôi gọi `GET /analytics/answer-overlap?examId=...`.
- **Then** API trả 200 kèm `pairs[]` với `suspicionScore`; token STUDENT gọi cùng endpoint trả 403 (JWT J5a).

## Nhóm C — Giám thị (Proctor)

### US-PRC-01 — Danh sách phiên thi trực tuyến (Ưu tiên: Cao)
Là Giám thị, tôi muốn thấy các phiên đang hoạt động để theo dõi thí sinh.
- **Given** có bản ghi `exam_sessions` trạng thái ACTIVE.
- **When** tôi mở `/admin/proctoring`.
- **Then** camera wall và danh sách thí sinh hiển thị từ `GET /api/proctoring/sessions`.

### US-PRC-02 — Chi tiết phiên: webcam + ảnh màn hình + log (Ưu tiên: Cao)
Là Giám thị, tôi muốn mở modal chi tiết để xem webcam, ảnh chụp màn hình mới nhất và log vi phạm.
- **Given** phiên có `media_captures` loại `SCREENSHOT` và `proctoring_events`.
- **When** tôi click vào ô camera của phiên đó.
- **Then** modal hiển thị `img[data-testid="screen-snapshot-preview"]`, các nút "Gửi cảnh báo", "Dừng phiên thi" (E2E BB-PRC-02/03).

### US-PRC-03 — Xử lý vi phạm (Ưu tiên: Trung bình)
Là Giám thị, tôi muốn gửi cảnh báo/kết thúc phiên khi có vi phạm.
- **Given** một sự kiện vi phạm đã được `TemporalDebouncer` xác nhận.
- **When** tôi bấm "Gửi cảnh báo" hoặc "Dừng phiên thi".
- **Then** sự kiện được ghi vào `proctoring_events` và cập nhật `exam_sessions.status`.

## Nhóm D — Thí sinh (Student)

### US-STU-01 — Đăng nhập và xem danh sách bài thi (Ưu tiên: Cao)
Là Thí sinh, tôi muốn đăng nhập và thấy bài thi được xuất bản.
- **Given** tài khoản `user@codespark.com` hợp lệ.
- **When** tôi đăng nhập tại `/auth/login` và mở `/api/exam/quizzes`.
- **Then** JWT được lưu trong `localStorage`, danh sách quiz PUBLISHED/OPEN hiển thị (E2E BB-STU-01).

### US-STU-02 — Pre-check camera & toàn màn hình (Ưu tiên: Cao)
Là Thí sinh, tôi muốn kiểm tra camera và chia sẻ toàn bộ màn hình trước khi thi.
- **Given** trình duyệt cấp quyền camera.
- **When** tôi bấm "Kiểm tra camera", "Tiếp tục", "Chọn toàn bộ màn hình" và chọn Entire Screen.
- **Then** `screenShareManager` xác nhận `displaySurface === 'monitor'`; bước `screen-check` hoàn tất (E2E BB-STU-02/03).

### US-STU-03 — Làm bài có banner cảnh báo (Ưu tiên: Cao)
Là Thí sinh, tôi muốn làm bài trên `/take` và nhận banner khi giám thị cảnh báo hoặc mất chia sẻ màn hình.
- **Given** phiên thi đã bắt đầu.
- **When** giám thị gửi cảnh báo hoặc track `getDisplayMedia` kết thúc (`SCREEN_SHARE_STOPPED`).
- **Then** banner `role="alert"` hiển thị trên giao diện làm bài (E2E BB-STU-04/05).

### US-STU-04 — Nộp bài, xem kết quả và đối soát blockchain (Ưu tiên: Cao)
Là Thí sinh, tôi muốn nộp bài, xem điểm và đối soát bằng chứng blockchain.
- **Given** tôi đã trả lời ít nhất một câu.
- **When** tôi bấm "Nộp bài" rồi mở trang `/result` và bấm "Đối soát".
- **Then** điểm được lưu trong `quiz_submissions.score`, panel hiển thị `verified=true` kèm TxHash/SHA-256/keccak256 (E2E BB-STU-06, BB-BLK-02).

## Ma trận độ ưu tiên

| Nhóm | Story | Ưu tiên |
|---|---|---|
| Admin | US-ADM-01/03 | Cao |
| Admin | US-ADM-02 | Trung bình |
| Teacher | US-TCH-01/02/03 | Cao |
| Proctor | US-PRC-01/02 | Cao |
| Proctor | US-PRC-03 | Trung bình |
| Student | US-STU-01/02/03/04 | Cao |
