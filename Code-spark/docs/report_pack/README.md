# Report Pack — Bản đồ tài liệu Đồ án Tốt nghiệp IOES

Bộ tài liệu hoàn chỉnh cho Đồ án Tốt nghiệp, baseline `4aeafc7` (Phase 8). Nguyên tắc: chỉ dùng công nghệ/số liệu có trong code thật Phase 1–7; 4 Actor duy nhất — **Quản trị viên, Giảng viên, Giám thị, Thí sinh** — xuyên suốt mọi tài liệu; mọi ảnh/sơ đồ là PNG 300 DPI; liên kết tương đối, không copy dữ liệu thô.

## 1. Cây thư mục `01` → `10`

```text
Code-spark/docs/report_pack/
├── README.md                              Bản đồ này + đối chiếu Chương 1–5 + hướng dẫn demo
├── 01_US_User_Stories/
│   └── USER_STORIES.md                    13 user stories, 4 Actor, Given/When/Then
├── 02_SRS_Requirements/
│   └── SRS.md                             FR-01…FR-15, NFR-01…NFR-08, RBAC 56 ô
├── 03_SDD_Design/
│   ├── SDD.md                             Kiến trúc AI, DTO, state machine, profiles, ERD
│   └── diagrams/                          7 sơ đồ .dot + .png (300 DPI)
├── 04_POC_Proof_of_Concept/
│   └── POC.md                             Bằng chứng Phase 5–7: YOLO, ResNet18, debounce, collusion, tamper, load
├── 05_STD_Testing/
│   ├── STD.md                             474 case ID duy nhất, RTM, Pass/Fail/Skip
│   ├── white_box/                         WHITE_BOX_EXTENDED_RESULTS.md + 3 JSON case-level
│   ├── black_box/                         API_MATRIX_RESULTS.md, E2E_EXPERIENCE_REPORT.md + JSON
│   ├── security_jwt_devsecops/            SECURITY_EXTENDED_REPORT.md + JSON
│   ├── performance_load/                  PHASE7_LOAD_SPIKE_SOAK_REPORT.md + CSV/JSON + LOAD_TEST_REPORT.md
│   └── PHASE6_SUMMARY.json                474 case, 474 PASS, 0 FAIL, 0 SKIP
├── 06_Datasets_and_Benchmarks/
│   ├── DATASET_DESCRIPTIONS.md            6 dataset, pipeline A–Z, way model được nạp
│   ├── ai_evaluation.md                   YOLO/ResNet18/HPE/Eye-tracking + 15 chart
│   ├── collusion_and_graph.md             Exact/Jaccard/Cosine/Z-score/K-index + graph
│   ├── PHASE5_TRAINING_SUMMARY.md         Fine-tune thật, latency/FPS, chống rò rỉ
│   ├── charts/                            15 biểu đồ PNG 300 DPI (01_ → 15_)
│   └── *.json                             Benchmark/metrics/eval/ablation thật
├── 07_Screenshots/
│   ├── 01_admin/ … 05_blockchain_devsecops/   21 ảnh Phase 4–5
│   └── 06_phase6_{admin,teacher,proctor,student,cross_actor}/  44 ảnh Phase 6 (1440×900)
├── 08_Literature_Review/
│   └── LITERATURE_AND_LIMITATIONS.md      So sánh Proctorio/Examity/SEB, 4 hướng nghiên cứu, 4 giới hạn
├── 09_Bug_Log_and_Improvements/
│   ├── BUG_TRACKING_LOG.md                6 bug Fixed + evidence trước/sau
│   ├── IMPROVEMENTS_SUMMARY.md             Đối chiếu Trước/Sau Phase 1–7
│   └── evidence/                          Log/JSON trước sửa lỗi
└── 10_Defense_Pack/
    └── DEFENSE_GUIDE.md                   15 slide, demo 5 phút, 20 câu phản biện
```

## 2. Bảng đối chiếu nhanh Chương 1–5

| Chương ĐATN | Nội dung | File chính | Artifact bổ trợ |
|---|---|---|---|
| **Chương 1 — Tổng quan** | Bối cảnh, mục tiêu, phạm vi, 4 Actor | [USER_STORIES.md](01_US_User_Stories/USER_STORIES.md) · [SRS.md](02_SRS_Requirements/SRS.md) | [README.md](README.md) mục này |
| **Chương 2 — Cơ sở lý thuyết & công nghệ** | Stack Spring Boot, Node/Express, Python FastAPI, React/Vite, PostgreSQL, Redis, Kafka, Ganache; Bloom, solvePnP, debounce, graph, JWT/SHA-256 | [LITERATURE_AND_LIMITATIONS.md](08_Literature_Review/LITERATURE_AND_LIMITATIONS.md) · [DATASET_DESCRIPTIONS.md](06_Datasets_and_Benchmarks/DATASET_DESCRIPTIONS.md) | [ai_evaluation.md](06_Datasets_and_Benchmarks/ai_evaluation.md) · 15 chart trong [charts/](06_Datasets_and_Benchmarks/charts/) |
| **Chương 3 — Phân tích & Thiết kế hệ thống** | Use case, ERD thật, kiến trúc AI, API contract, state machine phiên thi, RBAC 56 ô, profiles Docker | [SDD.md](03_SDD_Design/SDD.md) · [SRS.md](02_SRS_Requirements/SRS.md) | 7 sơ đồ [diagrams/](03_SDD_Design/diagrams/) · [exam_db_schema.json](06_Datasets_and_Benchmarks/exam_db_schema.json) |
| **Chương 4 — Cài đặt & Thử nghiệm** | POC tamper-proof, fine-tune 6 dataset, 474 case Phase 6, Step/Spike/Soak Phase 7, E2E 4 Actor | [POC.md](04_POC_Proof_of_Concept/POC.md) · [STD.md](05_STD_Testing/STD.md) | 4 báo cáo Phase 6 trong [05_STD_Testing/](05_STD_Testing/) · [PHASE7_LOAD_SPIKE_SOAK_REPORT.md](05_STD_Testing/performance_load/PHASE7_LOAD_SPIKE_SOAK_REPORT.md) · 44 ảnh [07_Screenshots/](07_Screenshots/) |
| **Chương 5 — Kết luận & Hướng phát triển** | Kết quả đạt được, giới hạn trung thực, hướng mở rộng, tài liệu bảo vệ | [IMPROVEMENTS_SUMMARY.md](09_Bug_Log_and_Improvements/IMPROVEMENTS_SUMMARY.md) · [LITERATURE_AND_LIMITATIONS.md](08_Literature_Review/LITERATURE_AND_LIMITATIONS.md) mục Limitations | [DEFENSE_GUIDE.md](10_Defense_Pack/DEFENSE_GUIDE.md) · [BUG_TRACKING_LOG.md](09_Bug_Log_and_Improvements/BUG_TRACKING_LOG.md) |

## 3. Số liệu chốt dùng trong báo cáo

- Phát hiện/giám sát: YOLOv8n mAP@50 = **0,2929** (69 ảnh sau MD5-dedup), latency GPU **20,09 ms/frame**; ResNet18 test macro-F1 **0,8818**; MediaPipe >30° detection **65,07%**; Eye Tracking GroupKFold ROC-AUC **0,5811**; collusion AUC **0,9909**; TemporalDebouncer FP **87 → 0**.
- Kiểm thử: **474 case ID duy nhất**, 474 PASS / 0 FAIL / 0 SKIP (210 white-box, 134 API/RBAC, 43 security, 87 E2E), 44 screenshot mới; smoke **26/26**, verify-fixes **18/18**; **6 bug** đã Fixed.
- Hiệu năng Phase 7: Step P95 **83,3 → 1.170,4 ms** (10→100 VU); Spike 5→80 VU hồi phục P95 **~76 ms**; Soak 30 VU/5 phút có latency drift ở `analytics/answer-overlap`; `exam_start` có `409` nghiệp vụ đúng quy định.

## 4. Hướng dẫn demo một chạm

Từ thư mục gốc repo:

```bash
bash scripts/demo_ready.sh
```

Script kiểm tra RAM ≥ 1,5 GiB, đĩa ≥ 5 GiB, Docker daemon; đợi health gateway/online-exam/proctoring/Postgres; thử đăng nhập 4 Actor; in bảng tài khoản và URL demo; nhắc 2 luồng ăn điểm:

1. Thí sinh F5 liên tục tại `/take` + tắt chia sẻ màn hình → banner `SCREEN_SHARE_STOPPED` ở Giám thị.
2. Quản trị viên `/admin/security` tamper **60 → 100 → 60**, verify hash blockchain; bổ sung `answer-overlap` để đối chiếu trùng đáp án.

## 5. Kiểm tra tính toàn vẹn tài liệu

```bash
python3 scripts/verify_report_pack.py
```

Kết quả mong đợi: `Charts checked: 15/15`, `Diagrams checked: 7/7`, `Broken links: 0`, `Zero-byte files: 0`, `Wrong-DPI PNG: 0`.

## 6. Nguyên tắc ghép vào báo cáo

- Dùng liên kết tương đối; giữ một bản duy nhất cho mỗi ảnh/JSON.
- Không commit `data/raw/**`; metadata nằm ở `dataset_inventory_summary.json`.
- Ảnh E2E 1440×900; sơ đồ/biểu đồ giữ `.dot` hoặc script sinh cạnh PNG, metadata 300 DPI, font DejaVu Sans.
- Contract triển khai thật là `ExamRecord.sol` (`Code-spark/services/online_exam_service/contracts/`). Mọi tài liệu dùng đúng tên này.
