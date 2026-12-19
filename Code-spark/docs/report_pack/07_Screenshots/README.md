# 07_Screenshots — Bằng chứng hình ảnh E2E

Thư mục này lưu ảnh chụp màn hình nghiệm thu (1440×900). Có 2 nhóm: ảnh Phase 4–5 (21 tấm) và ảnh Phase 6 (44 tấm) theo đúng 4 actor chuẩn **Quản trị viên, Giảng viên, Giám thị, Thí sinh** cộng luồng cross-actor và blockchain. Không lưu ảnh thô từ dataset vào đây.

| Thư mục | Số ảnh | Actor / nội dung |
|---|---:|---|
| [`01_admin/`](01_admin/) | 4 | Quản trị viên — dashboard, quản trị người dùng, cấu hình |
| [`02_teacher/`](02_teacher/) | 5 | Giảng viên — tạo đề, xuất Excel/PDF, báo cáo |
| [`03_proctor/`](03_proctor/) | 3 | Giám thị — phiên thi, vi phạm, snapshot màn hình |
| [`04_student/`](04_student/) | 7 | Thí sinh — login, pre-check, làm bài, nộp bài, kết quả |
| [`05_blockchain_devsecops/`](05_blockchain_devsecops/) | 2 | Tamper `60 → 100 → 60`, verify hash `ExamRecord.sol`, DevSecOps |
| [`06_phase6_admin/`](06_phase6_admin/) | 8 | Quản trị viên — Phase 6: login, users, organization, system, audit log, blockchain |
| [`06_phase6_teacher/`](06_phase6_teacher/) | 8 | Giảng viên — Phase 6: tạo đề, báo cáo, Excel/PDF, Unicode tiếng Việt, kiểm tra RBAC |
| [`06_phase6_proctor/`](06_phase6_proctor/) | 8 | Giám thị — Phase 6: lọc vi phạm LOW/HIGH, banner cảnh báo trực tiếp, snapshot |
| [`06_phase6_student/`](06_phase6_student/) | 14 | Thí sinh — Phase 6: sai mật khẩu, pre-check, F5/đổi tab, radio, double-click, kết quả, RBAC |
| [`06_phase6_cross_actor/`](06_phase6_cross_actor/) | 6 | Cross-actor — guest chặn `/admin/*`, role path, JWT validate, API copyright không token, reload trang login |

Tổng: **65 ảnh**. 44 ảnh Phase 6 được tạo trong Phase 6 (đối chiếu [`STD.md`](../05_STD_Testing/STD.md) và [`E2E_EXPERIENCE_REPORT.md`](../05_STD_Testing/black_box/E2E_EXPERIENCE_REPORT.md)); 21 ảnh còn lại là baseline Phase 4–5, đối chiếu [`POC.md`](../04_POC_Proof_of_Concept/POC.md).

Quy ước đặt tên: prefix `phase6_{adm,tch,prc,stu}` theo actor, số thứ tự tăng dần, mô tả tiếng Việt không dấu để filesystem ổn định. Khi nhúng vào báo cáo, dùng liên kết tương đối tới file PNG cụ thể, không copy ảnh sang thư mục khác.
