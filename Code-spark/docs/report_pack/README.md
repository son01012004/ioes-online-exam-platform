# Report Pack — Bản đồ tài liệu Đồ án Tốt nghiệp IOES

Bộ tài liệu hoàn chỉnh cho Đồ án Tốt nghiệp, baseline `b19d31a` (Phase 4). Nguyên tắc: chỉ dùng công nghệ/số liệu có trong code thật; 4 Actor duy nhất xuyên suốt; mọi ảnh/sơ đồ xuất PNG 300 DPI; liên kết tương đối, không copy dữ liệu thô.

## 1. Cây thư mục

```text
docs/report_pack/
├── README.md
├── 01_US_User_Stories/
│   └── USER_STORIES.md                 13 user stories, 4 Actor, Given/When/Then
├── 02_SRS_Requirements/
│   └── SRS.md                           FR-01…FR-15, NFR-01…NFR-08, RBAC 56 ô
├── 03_SDD_Design/
│   ├── SDD.md                           Kiến trúc thật, API contract, schema, contract
│   └── diagrams/
│       ├── 01_architecture.{dot,png}
│       ├── 02_use_case_4_actors.{dot,png}
│       ├── 03_erd_real_schema.{dot,png}
│       ├── 04_seq_exam_blockchain.{dot,png}
│       ├── 05_seq_ai_proctoring_screen.{dot,png}
│       ├── 06_algo_bloom_shuffle.{dot,png}
│       └── 07_algo_headpose_collusion.{dot,png}
├── 04_POC_Proof_of_Concept/
│   └── POC.md                           Tamper 60→100→60, FP 87→0, P/R@12, 155.522 mẫu
├── 05_STD_Testing/
│   ├── STD.md                           Kế hoạch + RTM US/FR → Test → Pass/Fail
│   ├── white_box/WHITE_BOX_RESULTS.md   pytest 33, vitest 28, build:check
│   ├── black_box/BLACK_BOX_RESULTS.md   28/28 E2E + API
│   ├── security_jwt_devsecops/          JWT_SECURITY_REPORT.md + JSON (8/8)
│   ├── performance_load/                LOAD_TEST_REPORT.md + JSON/CSV
│   └── (xem 07_Screenshots/ ở cấp trên; 21 ảnh)
├── 06_Datasets_and_Benchmarks/
│   ├── DATASET_DESCRIPTIONS.md          6 dataset, nguồn, cấu trúc, streaming
│   ├── ai_evaluation.md                HPE-360, gaze AUC 0,5182, debounce 87→0
│   ├── collusion_and_graph.md          AUC 0,9876, P/R@12 0,75, modularity 0,7667
│   ├── dataset_inventory_summary.json  143.691 file / 2.461,18 MB
│   ├── exam_db_schema.json             38 bảng, PK/FK thật từ pg_constraint
│   ├── *_benchmark.json / *_metrics.json / *_eval.json / *_ablation.json
│   └── charts/                         6 biểu đồ PNG 300 DPI
└── 07_Screenshots/
    ├── 01_admin/        4 PNG
    ├── 02_teacher/      5 PNG
    ├── 03_proctor/      3 PNG
    ├── 04_student/      7 PNG
    └── 05_blockchain_devsecops/  2 PNG
```

## 2. Bảng đối chiếu nhanh Chương 1–5

| Chương ĐATN | Nội dung | File chính | Artifact bổ trợ |
|---|---|---|---|
| **Chương 1 — Tổng quan** | Bối cảnh, mục tiêu, phạm vi, 4 Actor | [USER_STORIES.md](01_US_User_Stories/USER_STORIES.md) · [SRS.md](02_SRS_Requirements/SRS.md) mục 1 | [README.md](README.md) mục này |
| **Chương 2 — Cơ sở lý thuyết & công nghệ** | Stack Java Spring Boot, Node/Express, Python FastAPI, React/Vite, PostgreSQL, Redis, Kafka, Ganache; Bloom, solvePnP, debounce, graph | [SRS.md](02_SRS_Requirements/SRS.md) mục 4 | [DATASET_DESCRIPTIONS.md](06_Datasets_and_Benchmarks/DATASET_DESCRIPTIONS.md) · [ai_evaluation.md](06_Datasets_and_Benchmarks/ai_evaluation.md) |
| **Chương 3 — Phân tích & Thiết kế hệ thống** | Use case, ERD thật, kiến trúc, API contract, luồng blockchain & proctoring, RBAC | [SDD.md](03_SDD_Design/SDD.md) · [SRS.md](02_SRS_Requirements/SRS.md) mục 5–6 | 7 sơ đồ trong [diagrams/](03_SDD_Design/diagrams/) · [exam_db_schema.json](06_Datasets_and_Benchmarks/exam_db_schema.json) |
| **Chương 4 — Cài đặt & Thử nghiệm** | POC tamper-proof, AI ablation, collusion/graph, load test, E2E 4 Actor | [POC.md](04_POC_Proof_of_Concept/POC.md) · [STD.md](05_STD_Testing/STD.md) | 4 báo cáo trong [05_STD_Testing/](05_STD_Testing/) · 6 biểu đồ [charts/](06_Datasets_and_Benchmarks/charts/) · 21 ảnh [07_Screenshots/](07_Screenshots/) |
| **Chương 5 — Kết luận & Hướng phát triển** | Kết quả đạt được, giới hạn trung thực, hướng mở rộng | [POC.md](04_POC_Proof_of_Concept/POC.md) mục 7 · [STD.md](05_STD_Testing/STD.md) mục 4 | [collusion_and_graph.md](06_Datasets_and_Benchmarks/collusion_and_graph.md) · headpose caveat trong ai_evaluation.md |

## 3. Nguyên tắc ghép vào báo cáo

- Dùng liên kết tương đối; giữ một bản duy nhất cho mỗi ảnh/JSON.
- Không commit `data/raw/**`; metadata nằm ở `dataset_inventory_summary.json`.
- Ảnh chụp theo tên `<actor>-<luong>-<stt>.png`, đúng chuẩn 1440×900.
- Sơ đồ giữ mã nguồn `.dot` cạnh PNG; PNG có metadata 300 DPI, font DejaVu Sans (hỗ trợ dấu tiếng Việt). Tái tạo bằng `python3 scripts/generate_sdd_diagrams.py` từ thư mục gốc repo.
- Contract triển khai thật là `ExamRecord.sol` (file trong `Code-spark/services/online_exam_service/contracts/`). Các tài liệu dùng tên này để khớp 100% mã nguồn.
