# Report Pack — bản đồ tài liệu ĐATN

Khung thư mục chuẩn để ghép các artifact của dự án vào báo cáo đồ án. Phase 1 chỉ tạo cấu trúc; nội dung chi tiết sẽ bổ sung ở các phase sau.

```text
docs/report_pack/
├── 01_US_User_Stories/          User stories theo 4 actor: Admin, Teacher, Proctor, Student
├── 02_SRS_Requirements/         Yêu cầu chức năng / phi chức năng, use-case, acceptance criteria
├── 03_SDD_Design/               Thiết kế hệ thống, kiến trúc microservices, sequence diagram
│   └── diagrams/                Sơ đồ PlantUML / Mermaid / exported PNG
├── 04_POC_Proof_of_Concept/     Minh chứng ý tưởng: proctoring AI, blockchain, chống gian lận
├── 05_STD_Testing/              Chuẩn kiểm thử
│   ├── white_box/               Unit test, coverage, test plan code-level
│   ├── black_box/               API/E2E test, smoke-regression 26/26
│   ├── security_jwt_devsecops/  JWT/RBAC, Gitleaks, Trivy, báo cáo bảo mật
│   └── performance_load/        Load test, resource limits, OOM prevention
├── 06_Datasets_and_Benchmarks/  Gom dataset đã chuẩn hóa tại data/raw/, metadata, benchmark
│   └── charts/                  Biểu đồ thống kê từ dataset_inventory.json
└── 07_Screenshots/              Ảnh chụp giao diện thực tế
    ├── 01_admin/
    ├── 02_teacher/
    ├── 03_proctor/
    ├── 04_student/
    └── 05_blockchain_devsecops/
```

## Nguyên tắc khi ghép vào ĐATN

- Mỗi artifact chỉ lưu một bản duy nhất; dùng link tương đối thay vì copy ảnh/CSV nặng.
- Không commit `data/raw/**`; số liệu thống kê đã được trích ra bản nhỏ tại `06_Datasets_and_Benchmarks/dataset_inventory_summary.json`.
- Đặt tên file ảnh theo `<actor>-<luong>-<stt>.png` để tra cứu nhanh.
- Sơ đồ nên giữ nguồn `.puml`/`.mmd` trong `03_SDD_Design/diagrams/` cạnh file export.
