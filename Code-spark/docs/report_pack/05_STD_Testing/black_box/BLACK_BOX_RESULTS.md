# Kết quả Kiểm thử Black-box (E2E + API)

- Thời gian: `2026-12-18T15:12:31.620143+00:00`
- Trình duyệt: Chromium headless, viewport **1440×900**, chạy tuần tự `workers: 1`.
- Tổng test case: **28** — PASS: **28**, FAIL: **0**

| ID | Actor | Input | Expected | Actual | Status | Screenshot |
|---|---|---|---|---|---|---|
| BB-ADM-01 | Admin | Đăng nhập admin@codespark.com / Admin123! | Vào Dashboard Admin và hiển thị tên người dùng | Đã thực thi, ảnh lưu tại 01_admin/01_admin_dashboard.png | PASS | [📷 01_admin_dashboard.png](../../07_Screenshots/01_admin/01_admin_dashboard.png) |
| BB-ADM-02 | Admin | Mở /admin/users | Hiển thị danh sách người dùng kèm nút Thêm người dùng | Đã thực thi, ảnh lưu tại 01_admin/02_admin_users.png | PASS | [📷 02_admin_users.png](../../07_Screenshots/01_admin/02_admin_users.png) |
| BB-ADM-03 | Admin | Mở /admin/courses | Hiển thị danh sách khóa học kèm nút Thêm khóa học | Đã thực thi, ảnh lưu tại 01_admin/03_admin_courses.png | PASS | [📷 03_admin_courses.png](../../07_Screenshots/01_admin/03_admin_courses.png) |
| BB-ADM-04 | Admin | Mở tab Cài đặt tại /admin/admin | Hiển thị cấu hình hệ thống | Đã thực thi, ảnh lưu tại 01_admin/04_admin_settings.png | PASS | [📷 04_admin_settings.png](../../07_Screenshots/01_admin/04_admin_settings.png) |
| BB-TCH-01 | Teacher | Đăng nhập teacher@codespark.com / Teacher123! | Đăng nhập thành công, có token | Đã thực thi, ảnh lưu tại 02_teacher/01_teacher_login.png | PASS | [📷 01_teacher_login.png](../../07_Screenshots/02_teacher/01_teacher_login.png) |
| BB-TCH-02 | Teacher | Mở /admin/exams | Hiển thị danh sách đề thi kèm nút Thêm đề thi | Đã thực thi, ảnh lưu tại 02_teacher/02_teacher_exam_management.png | PASS | [📷 02_teacher_exam_management.png](../../07_Screenshots/02_teacher/02_teacher_exam_management.png) |
| BB-TCH-03 | Teacher | Mở /admin/analytics tab Báo cáo thi | Hiển thị kết quả thi và các nút Excel/CSV/PDF | Đã thực thi, ảnh lưu tại 02_teacher/03_teacher_results_analytics.png | PASS | [📷 03_teacher_results_analytics.png](../../07_Screenshots/02_teacher/03_teacher_results_analytics.png) |
| BB-TCH-04 | Teacher | GET /analytics/answer-overlap?examId=59c3703a-abe2-46f2-8725-c7f5622da783 | API trả 200 và có dữ liệu phân tích trùng đáp án | Đã thực thi, ảnh lưu tại 02_teacher/04_teacher_answer_overlap.png | PASS | [📷 04_teacher_answer_overlap.png](../../07_Screenshots/02_teacher/04_teacher_answer_overlap.png) |
| BB-TCH-05 | Teacher | Chọn xuất Excel/PDF trên báo cáo thi | Nút xuất dữ liệu hiển thị đầy đủ (Excel/CSV/PDF) | Đã thực thi, ảnh lưu tại 02_teacher/05_teacher_exports.png | PASS | [📷 05_teacher_exports.png](../../07_Screenshots/02_teacher/05_teacher_exports.png) |
| BB-PRC-01 | Proctor | Đăng nhập proctor@codespark.com / Proctor123! | Đăng nhập thành công và truy cập trang giám thị | Đã thực thi, ảnh lưu tại 03_proctor/01_proctor_session_list.png | PASS | [📷 01_proctor_session_list.png](../../07_Screenshots/03_proctor/01_proctor_session_list.png) |
| BB-PRC-02 | Proctor | Chọn phiên thi đầu tiên trong Camera wall | Mở modal chi tiết có webcam, ảnh màn hình mới nhất và log vi phạm | Đã thực thi, ảnh lưu tại 03_proctor/02_proctor_session_detail.png | PASS | [📷 02_proctor_session_detail.png](../../07_Screenshots/03_proctor/02_proctor_session_detail.png) |
| BB-PRC-03 | Proctor | Quan sát bảng điều khiển trong modal chi tiết | Các nút Gửi cảnh báo / Dừng phiên thi / Yêu cầu camera hiển thị | Đã thực thi, ảnh lưu tại 03_proctor/03_proctor_violation_logs.png | PASS | [📷 03_proctor_violation_logs.png](../../07_Screenshots/03_proctor/03_proctor_violation_logs.png) |
| BB-STU-01 | Student | Đăng nhập user@codespark.com / User123! | Đăng nhập thành công với vai trò STUDENT | Đã thực thi, ảnh lưu tại 04_student/01_student_login.png | PASS | [📷 01_student_login.png](../../07_Screenshots/04_student/01_student_login.png) |
| BB-STU-02 | Student | Mở /exam/f7e08502-7be2-4d48-b8dd-348b8ecf685d/pre-check và bấm Kiểm tra camera | Hiển thị bước kiểm tra camera | Đã thực thi, ảnh lưu tại 04_student/02_student_precheck_camera.png | PASS | [📷 02_student_precheck_camera.png](../../07_Screenshots/04_student/02_student_precheck_camera.png) |
| BB-STU-03 | Student | Tiếp tục sang bước chia sẻ màn hình, bấm Chọn toàn bộ màn hình | data-testid screen-share-precheck hiển thị và trạng thái đã chia sẻ | Đã thực thi, ảnh lưu tại 04_student/04_student_precheck_screenshare.png | PASS | [📷 04_student_precheck_screenshare.png](../../07_Screenshots/04_student/04_student_precheck_screenshare.png) |
| BB-STU-04 | Student | Bấm Tiếp tục và Bắt đầu làm bài | Vào giao diện /take với danh sách câu hỏi | Đã thực thi, ảnh lưu tại 04_student/05_student_take_exam.png | PASS | [📷 05_student_take_exam.png](../../07_Screenshots/04_student/05_student_take_exam.png) |
| BB-STU-05 | Student | Kích hoạt cảnh báo giám thị trên giao diện làm bài | Banner cảnh báo role=alert hiển thị | Đã thực thi, ảnh lưu tại 04_student/06_student_warning_banner.png | PASS | [📷 06_student_warning_banner.png](../../07_Screenshots/04_student/06_student_warning_banner.png) |
| BB-STU-06 | Student | Trả lời các câu hỏi và bấm Nộp bài / Nộp bài ngay | Nộp bài thành công, chuyển tới trang kết quả có điểm số | Đã thực thi, ảnh lưu tại 04_student/07_student_submit_result.png | PASS | [📷 07_student_submit_result.png](../../07_Screenshots/04_student/07_student_submit_result.png) |
| BB-BLK-01 | Admin | Mở /admin/security | Hiển thị trạng thái các module blockchain | Đã thực thi, ảnh lưu tại 05_blockchain_devsecops/01_blockchain_security_status.png | PASS | [📷 01_blockchain_security_status.png](../../07_Screenshots/05_blockchain_devsecops/01_blockchain_security_status.png) |
| BB-BLK-02 | Student | Mở trang kết quả kèm submissionId và bấm Đối soát | Panel xác thực blockchain hiển thị trạng thái đối soát và hash | Đã thực thi, ảnh lưu tại 05_blockchain_devsecops/02_blockchain_verification_panel.png | PASS | [📷 02_blockchain_verification_panel.png](../../07_Screenshots/05_blockchain_devsecops/02_blockchain_verification_panel.png) |
| J1 | Hệ thống/API | Không có header Authorization | 401 | 401 | PASS | [Báo cáo JWT](../../05_STD_Testing/security_jwt_devsecops/JWT_SECURITY_REPORT.md) |
| J2 | Hệ thống/API | Token sai chữ ký (1 ký tự) | 401 | 401 | PASS | [Báo cáo JWT](../../05_STD_Testing/security_jwt_devsecops/JWT_SECURITY_REPORT.md) |
| J3 | Hệ thống/API | Payload đổi STUDENT→ADMIN, không ký lại | 401 | 401 | PASS | [Báo cáo JWT](../../05_STD_Testing/security_jwt_devsecops/JWT_SECURITY_REPORT.md) |
| J4 | Hệ thống/API | Token alg="none" | 401 | 401 | PASS | [Báo cáo JWT](../../05_STD_Testing/security_jwt_devsecops/JWT_SECURITY_REPORT.md) |
| J5a | Hệ thống/API | STUDENT gọi API quản trị /analytics/answer-overlap?examId=59c3703a-abe2-46f2-8725-c7f5622da783 | 403 | 403 | PASS | [Báo cáo JWT](../../05_STD_Testing/security_jwt_devsecops/JWT_SECURITY_REPORT.md) |
| J5b | Hệ thống/API | STUDENT gọi API quản trị /identity/api/v1/users | 403 | 403 | PASS | [Báo cáo JWT](../../05_STD_Testing/security_jwt_devsecops/JWT_SECURITY_REPORT.md) |
| J6 | Hệ thống/API | Blockchain tamper-proof (đổi điểm → verify false → khôi phục) | true → false → true | True → False → True | PASS | [Báo cáo JWT](../../05_STD_Testing/security_jwt_devsecops/JWT_SECURITY_REPORT.md) |
| J7 | Hệ thống/API | Token ADMIN hợp lệ (control) | 200 | 200 | PASS | [Báo cáo JWT](../../05_STD_Testing/security_jwt_devsecops/JWT_SECURITY_REPORT.md) |

## Ghi chú

- Các case `BB-*` là luồng E2E thật trên UI; case `J*` là kiểm tra bảo mật API trực tiếp.
- Ảnh gốc nằm tại `Code-spark/docs/report_pack/07_Screenshots/` (PNG, 1440×900).
- Kết quả Playwright raw: `web-frontend/playwright-black-box-cases.json` (20 case E2E).
