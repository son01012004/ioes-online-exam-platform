# Phase 6 — Bug Tracking & Fix Log

Baseline `68759a3`. Mọi bug dưới đây phát hiện khi chạy 450–500 case Phase 6. Ảnh/log trước–sau được lưu trong `evidence/`; case-level evidence nằm trong `../05_STD_Testing/*/*.json`.

Format: `BUG-ID | Mức độ | Module | Cách tái hiện | Nguyên nhân gốc | Cách sửa | Trạng thái`.

| BUG-ID | Mức độ | Module | Cách tái hiện | Nguyên nhân gốc | Cách sửa | Trạng thái |
|---|---|---|---|---|---|---|
| BUG-001 | Trung bình | `online_exam_service` | `GET /api/exam/quizzes/not-a-uuid` hoặc UUID không tồn tại | `getQuizDetails` catch mọi lỗi và trả 500; lỗi DB "invalid input syntax for type uuid" / "Khong tim thay" không được phân loại | Phân loại trong controller: UUID sai → 400, không tồn tại → 404, còn lại 500 | **Fixed** — verify `API-BND-036..038` PASS |
| BUG-002 | Trung bình | `multisig-service` | `GET /api/v1/multisig/users/available` bằng token Giám thị/Thí sinh | Identity service trả 403 nhưng `asyncHandler` của controller wrap thành 500 | Bắt lỗi trong `getAvailableUsers`: `status 403` hoặc message `Access denied` → trả 403 thay vì ném tiếp | **Fixed** — verify `API-RBAC-049..052`, `API-BND-026` PASS |
| BUG-003 | Cao | `copyright-service` | `GET /api/copyrights/export?file=../../etc/passwd` | Không có route `/export`; Express khớp nhầm `/:id` với `id="export"` rồi query UUID → 500 và lộ stack | Thêm route `/export` trước `/:id`, trả 400 và không nhận tham số path | **Fixed** — verify `SEC-024..032` PASS |
| BUG-004 | Cao | `proctoring-service` | `GET /api/proctoring/sessions/session-other` | `requireSessionOwnership` query DB với sessionId không phải UUID trước khi kiểm tra ownership → lỗi Postgres lan ra 500 HTML | Kiểm tra regex UUID ở đầu middleware, trả 400 cho ID sai | **Fixed** — verify `SEC-035..037` PASS |
| BUG-005 | Cao | `identity-service` | `GET /identity/api/v1/auth/validate` không kèm token, hoặc kèm token sai chữ ký / `alg:none` / hết hạn | Controller giả định filter đã chặn token xấu nhưng filter chỉ *không gắn* authentication; endpoint vẫn trả 200. Thiếu header gây 500 do `@RequestHeader` bắt buộc | `@RequestHeader(required=false)` + tự gọi `jwtService.validateToken`; sai/thiếu → 401; rebuild jar bằng JDK 21 | **Fixed** — verify `SEC-038..043` PASS |
| BUG-006 | Thấp | `api-gateway` / E2E infra | Sau `stop-all-services.sh` + `start-all-services.sh`, gateway trả 503 cho `/api/proctoring/**`, `/api/v1/multisig/**` | Tiến trình Node cũ còn giữ port 8082/3003 (`EADDRINUSE`) nên tiến trình mới không đăng ký Eureka; gateway cache registry cũ | Dọn process theo port, khởi động lại từng service có `.env`, đợi Eureka + gateway refresh trước khi chạy matrix | **Fixed** — verify `API-RBAC-037..040`, `049..052` PASS |

## Known limitations (không phải regression)

- YOLOv8n mAP@50 = 0,2929 do dataset sau MD5-dedup chỉ còn 69 ảnh và nhãn gốc phần lớn single-class; không phải lỗi runtime. Xem `../06_Datasets_and_Benchmarks/PHASE5_TRAINING_SUMMARY.md`.
- HPE-360 MediaPipe detection rate giảm còn 65,07% ở dải góc >30°; đây là phát hiện hiệu năng có chủ đích, đã ghi nhận trong Phase 5.
- Eye-tracking GroupKFold ROC-AUC 0,5811 (mô hình mạnh hơn baseline 0,5182 nhưng vẫn khiêm tốn do đặc trưng gaze đơn giản).
- `smoke-regression.sh` và `verify-fixes.sh` vẫn giữ nguyên 26/26 và 18/18 sau các sửa trên.

## Evidence

- `evidence/BUG-001_BUG-002_before.json` — API matrix trước sửa (500).
- `evidence/BUG-003_BUG-004_before.json` — security matrix trước sửa (500).
- `evidence/BUG-005_validate_before.txt` — probe validate endpoint trước sửa (200/500).
- `../05_STD_Testing/black_box/API_MATRIX_RESULTS.json`, `../05_STD_Testing/security_jwt_devsecops/SECURITY_EXTENDED_REPORT.json` — sau sửa, tất cả PASS.
