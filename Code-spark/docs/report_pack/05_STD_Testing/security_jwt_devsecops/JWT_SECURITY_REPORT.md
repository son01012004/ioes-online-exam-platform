# Báo cáo Kiểm thử Bảo mật JWT & DevSecOps

- Thời gian: `2026-12-18T14:43:02.796746+00:00`
- Gateway: `http://localhost:8080`
- Tổng: **8** — PASS: **8**, FAIL: **0**

| ID | Test case | Expected | Actual | Status |
|---|---|---|---|---|
| J1 | Không có header Authorization | 401 | 401 | PASS |
| J2 | Token sai chữ ký (1 ký tự) | 401 | 401 | PASS |
| J3 | Payload đổi STUDENT→ADMIN, không ký lại | 401 | 401 | PASS |
| J4 | Token alg="none" | 401 | 401 | PASS |
| J5a | STUDENT gọi API quản trị /analytics/answer-overlap?examId=59c3703a-abe2-46f2-8725-c7f5622da783 | 403 | 403 | PASS |
| J5b | STUDENT gọi API quản trị /identity/api/v1/users | 403 | 403 | PASS |
| J6 | Blockchain tamper-proof (đổi điểm → verify false → khôi phục) | true → false → true | True → False → True | PASS |
| J7 | Token ADMIN hợp lệ (control) | 200 | 200 | PASS |

## Ghi chú kỹ thuật

- Tamper-proof đối soát SHA-256/Keccak trên `quiz_submissions.score`; dữ liệu DB đã được khôi phục sau test (submission có sẵn điểm 100 nên đổi sang 60 để mô phỏng giả mạo, đúng cơ chế 60→100).
- Dữ liệu gốc: `jwt_security_results.json`.
