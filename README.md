# IOES — Online Examination System

IOES là nền tảng thi trực tuyến phục vụ đồ án tốt nghiệp, tập trung vào 4 actor chuẩn: **Quản trị viên**, **Giảng viên**, **Giám thị**, **Thí sinh**. Hệ thống ghép luồng thi thật với giám sát AI, phân tích gian lận theo cặp và đối soát kết quả trên blockchain local.

README này là bản đồ trung tâm cho lập trình viên và Hội đồng chấm: kiến trúc, số liệu chốt, Quick Start, kiểm thử và điều hướng toàn bộ tài liệu trong [`Code-spark/docs/report_pack/`](Code-spark/docs/report_pack/README.md). Baseline hiện tại: `bb045c2` (tag `v1.2-secfix`). Mọi con số trong README bám theo artifact thật trong repository; không dùng metric suy diễn.

## 1. Tổng quan dự án

| Thành phần | Công nghệ / dịch vụ thật |
|---|---|
| API Gateway & dịch vụ nghiệp vụ | Java 21, Spring Boot 3, Spring Cloud Gateway, Netflix Eureka |
| Dịch vụ Node/Express | `online_exam_service`, `proctoring-service`, `copyright-service`, `token-reward-service`, `multisig-service`, `ai-service`, `organization_service`, `leaderboard-service` |
| AI / giám sát | Python 3.11 + FastAPI, YOLOv8n, ResNet18, MediaPipe, TemporalDebouncer |
| Frontend | React 18, TypeScript 5.6, Vite 7, Redux Toolkit |
| Dữ liệu & hạ tầng | PostgreSQL 17, Redis 7, Kafka, Prometheus, Grafana, Ganache |
| Blockchain | [`ExamRecord.sol`](Code-spark/services/online_exam_service/contracts/ExamRecord.sol) trên Ganache (`networkId 5777`, cổng `7545`) để ký/hash kết quả thi; `Copyright.sol`, `Token.sol`, `MultiSigWallet.sol` là module phụ |

Luồng cốt lõi: **Quản trị viên** quản trị người dùng/cấu hình/blockchain → **Giảng viên** tạo đề, phát hành và xem phân tích `answer-overlap` → **Thí sinh** pre-check, làm bài, nộp bài → **Giám thị** theo dõi phiên, cảnh báo và xử lý vi phạm. AI proctoring và blockchain là phân hệ `<<system>>`, không phải actor người dùng.

> Lưu ý vận hành: chạy dev khởi động service theo `application.properties`/`.env` (ví dụ online-exam `:9004`, proctoring `:8082`), còn `docker-compose.profiles.yml` dùng cổng ops khác (`:3005`, `:5001`) cho bản đóng gói tài nguyên. Đây là điểm cần đối chiếu khi chuyển môi trường, không phải lỗi nghiệp vụ; không tự ý đổi code đang chạy ổn.

## 2. Điểm nổi bật & kết quả thực nghiệm chốt (Phase 1–7)

| Nhóm | Kết quả chốt | Bằng chứng |
|---|---|---|
| Dataset | 6 bộ, **143.691 file / 2.461,18 MB (~2,46 GB)** | [`DATASET_DESCRIPTIONS.md`](Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/DATASET_DESCRIPTIONS.md) |
| Phát hiện đối tượng | YOLOv8n mAP@50 **0,2929** (69 ảnh sau MD5-dedup), latency GPU **20,09 ms/frame** | [`PHASE5_TRAINING_SUMMARY.md`](Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/PHASE5_TRAINING_SUMMARY.md), [`ai_evaluation.md`](Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/ai_evaluation.md) |
| Hành vi & gaze | ResNet18 test macro-F1 **0,8818**; MediaPipe phát hiện >30° **65,07%**; Eye Tracking GroupKFold ROC-AUC **0,5811** | [`ai_evaluation.md`](Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/ai_evaluation.md) |
| Giảm báo động giả | TemporalDebouncer FP **87 → 0** | [`ai_evaluation.md`](Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/ai_evaluation.md) |
| Collusion / graph | AUC **0,9909** (method chuẩn); graph centrality + 4 phương pháp so sánh | [`collusion_and_graph.md`](Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/collusion_and_graph.md) |
| Kiểm thử | **474 case ID duy nhất, 474 PASS / 0 FAIL / 0 SKIP**; smoke **26/26**, verify-fixes **18/18**; **6 bug Fixed** | [`STD.md`](Code-spark/docs/report_pack/05_STD_Testing/STD.md), [`BUG_TRACKING_LOG.md`](Code-spark/docs/report_pack/09_Bug_Log_and_Improvements/BUG_TRACKING_LOG.md) |
| Load test & tamper | **155.522 mẫu / 0% lỗi** (Phase 6); Step P95 **83,3 → 1.170,4 ms**, Spike hồi phục ~76 ms; Soak 30 VU/5 phút ghi nhận drift `answer_overlap`; tamper blockchain **60 → 100 → 60** | [`LOAD_TEST_REPORT.md`](Code-spark/docs/report_pack/05_STD_Testing/performance_load/LOAD_TEST_REPORT.md), [`PHASE7_LOAD_SPIKE_SOAK_REPORT.md`](Code-spark/docs/report_pack/05_STD_Testing/performance_load/PHASE7_LOAD_SPIKE_SOAK_REPORT.md), [`POC.md`](Code-spark/docs/report_pack/04_POC_Proof_of_Concept/POC.md) |

Các giới hạn được ghi nhận trung thực tại [`LITERATURE_AND_LIMITATIONS.md`](Code-spark/docs/report_pack/08_Literature_Review/LITERATURE_AND_LIMITATIONS.md): tập YOLO sau dedup còn nhỏ, gaze AUC khiêm tốn, chưa đo gas trên Polygon/Mainnet và có latency drift ở analytics-service sau soak.

## 3. Cấu trúc thư mục

```text
ioes-online-exam-platform/
├── README.md                         # Bản đồ trung tâm (file này)
├── Code-spark/                       # Backend Spring Boot + Node + FastAPI
│   ├── docker-compose.yml            # Hạ tầng: postgres, mongo, redis, kafka, ganache, eureka, prometheus, grafana
│   ├── docker-compose.profiles.yml   # Profile infra/core/ai-cpu/ai-gpu, giới hạn RAM
│   ├── scripts/                      # start/stop-all-services.sh + smoke/verify-fixes/verify-exam-flow
│   ├── services/                     # Dịch vụ Java, Node, AI; contract ExamRecord.sol
│   └── docs/report_pack/             # Bộ tài liệu ĐATN 01 → 10 + ảnh + biểu đồ
├── web-frontend/                     # React 18 + TypeScript + Vite + Vitest
├── data/raw/                         # 6 dataset thô (không commit artifact lớn; chỉ metadata)
├── scripts/                          # check_system_resources.sh, demo_ready.sh, verify_report_pack.py
└── scripts/phase7/                   # Harness Step/Spike/Soak + docker stats
```

## 4. Cài đặt & Quick Start (ngày bảo vệ)

Yêu cầu: Docker + Docker Compose, JDK 21, Maven, Node ≥20, Python 3.11 (có `.venv` cho AI), RAM khả dụng ≥1,5 GiB và đĩa trống ≥5 GiB cho demo.

```bash
# 0. Từ root repo — kiểm tra tài nguyên (chỉ đọc)
bash scripts/check_system_resources.sh

# 1. Bật hạ tầng cần thiết (Postgres/Redis/Kafka/Ganache) theo profile infra
docker compose -f Code-spark/docker-compose.yml \
  -f Code-spark/docker-compose.profiles.yml \
  --profile infra up -d postgres-db redis kafka ganache

# 2. Khởi động dịch vụ nghiệp vụ (đã build jar/ai-service .venv) — CÁCH CHẠY DEMO CHÍNH
bash Code-spark/scripts/start-all-services.sh

# 3. Một chạm kiểm tra demo: health 4 service, login 4 actor, in URL + luồng demo
bash scripts/demo_ready.sh
```

Hệ thống có bốn Docker profile (`infra`, `core`, `ai-cpu`, `ai-gpu`). Khi kiểm tra lại sau freeze trên Docker mới (containerd 2.1), hai image `online-exam-service` (`node:22-alpine`, pull lại manifest OCI) và `eureka-server` (`springcloud/eureka:latest` schema 1, đã đổi sang build local `code-spark/eureka-server:local` từ `discovery-service/Dockerfile` với `eclipse-temurin:21-jre`) bị lỗi manifest cũ. Cả hai đã build/pull lại thành công và có thể khởi chạy riêng (`--profile core up -d online-exam-service`, `--profile infra up -d eureka-server`), nhưng `--profile core up -d` toàn phần vẫn vướng bước build của `identity-service`/`exam-service`/`api-gateway` do Dockerfile context của các service đó giả định root `Code-spark`. Vì vậy **cách chạy demo chính là `docker compose ... --profile infra up -d postgres-db redis kafka ganache` rồi `bash Code-spark/scripts/start-all-services.sh`**; đã kiểm chứng `bash scripts/demo_ready.sh` PASS ngày 20/12/2026 (gateway `:8080`, online-exam `:9004`, proctoring `:8082`, Postgres OK; 4/4 tài khoản đăng nhập). Khi triển khai thực tế sẽ build lại toàn bộ image core để tương thích hoàn toàn.

`demo_ready.sh` là script **idempotent, chỉ kiểm tra**, không xóa dữ liệu và không tự dừng stack. Bảng đăng nhập mẫu: `admin@codespark.com / Admin123!`, `teacher@codespark.com / Teacher123!`, `proctor@codespark.com / Proctor123!`, `user@codespark.com / User123!`. Frontend mặc định `http://localhost:4173`, gateway `http://localhost:8080`.

Hai luồng demo sống nên trình bày:

1. **Giám thị** — tại `/admin/proctoring`: thí sinh bấm F5 liên tục và tắt chia sẻ màn hình trong `/exam/<examId>/take`; banner `SCREEN_SHARE_STOPPED` xuất hiện ở phiên tương ứng.
2. **Quản trị viên** — tại `/admin/security`: tamper điểm **60 → 100 → 60**, bấm verify hash; hash lệch ở 100 và khớp lại ở 60. Bổ sung đối chiếu `answer-overlap` trong analytics để show phát hiện cặp bài trùng.

Dừng stack khi kết thúc: `bash Code-spark/scripts/stop-all-services.sh`.

## 5. Kiểm thử & tái tạo biểu đồ

Chạy từ **root repo** trừ khi ghi chú khác:

```bash
# White-box Python (AI + phase6 extended): 147 test collected
Code-spark/services/proctoring-service/ai-service/.venv/bin/python -m pytest -q

# White-box Frontend (Vitest): 7 file / 29 test
cd web-frontend && npx vitest run --config vitest.config.unit.ts && cd ..

# E2E sau khi stack đã chạy (cần Gateway :8080, Postgres :5433)
bash Code-spark/scripts/verify-fixes.sh          # 18/18 bug-fix checks, tạo /tmp/*.token
bash Code-spark/scripts/smoke-regression.sh      # 26/26 luồng hồi quy chính
bash Code-spark/scripts/verify-exam-flow.sh      # luồng thi trọn vẹn

# Kiểm tra tính toàn vẹn report pack (không cần stack)
python3 scripts/verify_report_pack.py
```

Kết quả mong đợi của lệnh cuối: `Markdown links checked: 259`, `Charts checked: 15/15`, `Diagrams checked: 7/7`, `Broken links: 0`, `Zero-byte files: 0`, `Wrong-DPI PNG: 0`. 15 biểu đồ và 7 sơ đồ PNG chuẩn 300 DPI nằm tại [`charts/`](Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/charts/) và [`diagrams/`](Code-spark/docs/report_pack/03_SDD_Design/diagrams/).

> `Code-spark/README.md` là tài liệu hướng dẫn nội bộ service cũ (có một số tên port/dev và dependency lỗi thời như MongoDB/RabbitMQ/S3). Khi cần số liệu chốt hoặc đường dẫn chuẩn cho bảo vệ, dùng README gốc này và `Code-spark/docs/report_pack/README.md` làm nguồn trung tâm.

## 6. Bảng điều hướng tài liệu `01` → `10`

| Thư mục | File chính | Nội dung / đối chiếu chương ĐATN |
|---|---|---|
| [`01_US_User_Stories/`](Code-spark/docs/report_pack/01_US_User_Stories/) | [`USER_STORIES.md`](Code-spark/docs/report_pack/01_US_User_Stories/USER_STORIES.md) | 13 story, 4 actor chuẩn — Chương 1 |
| [`02_SRS_Requirements/`](Code-spark/docs/report_pack/02_SRS_Requirements/) | [`SRS.md`](Code-spark/docs/report_pack/02_SRS_Requirements/SRS.md) | FR-01…FR-15, NFR-01…NFR-08, RBAC 56 ô — Chương 1/3 |
| [`03_SDD_Design/`](Code-spark/docs/report_pack/03_SDD_Design/) | [`SDD.md`](Code-spark/docs/report_pack/03_SDD_Design/SDD.md) | Kiến trúc AI, DTO, state machine, Docker profile, 7 sơ đồ — Chương 3 |
| [`04_POC_Proof_of_Concept/`](Code-spark/docs/report_pack/04_POC_Proof_of_Concept/) | [`POC.md`](Code-spark/docs/report_pack/04_POC_Proof_of_Concept/POC.md) | Bằng chứng Phase 5–7: YOLO, ResNet18, debounce, collusion, tamper, load — Chương 4 |
| [`05_STD_Testing/`](Code-spark/docs/report_pack/05_STD_Testing/) | [`STD.md`](Code-spark/docs/report_pack/05_STD_Testing/STD.md) | 474 case ID, RTM. **Baseline Phase 3**: [`WHITE_BOX_RESULTS.md`](Code-spark/docs/report_pack/05_STD_Testing/white_box/WHITE_BOX_RESULTS.md), [`BLACK_BOX_RESULTS.md`](Code-spark/docs/report_pack/05_STD_Testing/black_box/BLACK_BOX_RESULTS.md), [`JWT_SECURITY_REPORT.md`](Code-spark/docs/report_pack/05_STD_Testing/security_jwt_devsecops/JWT_SECURITY_REPORT.md), [`LOAD_TEST_REPORT.md`](Code-spark/docs/report_pack/05_STD_Testing/performance_load/LOAD_TEST_REPORT.md). **Mở rộng chốt Phase 6–7**: [`WHITE_BOX_EXTENDED_RESULTS.md`](Code-spark/docs/report_pack/05_STD_Testing/white_box/WHITE_BOX_EXTENDED_RESULTS.md), [`API_MATRIX_RESULTS.md`](Code-spark/docs/report_pack/05_STD_Testing/black_box/API_MATRIX_RESULTS.md), [`E2E_EXPERIENCE_REPORT.md`](Code-spark/docs/report_pack/05_STD_Testing/black_box/E2E_EXPERIENCE_REPORT.md), [`SECURITY_EXTENDED_REPORT.md`](Code-spark/docs/report_pack/05_STD_Testing/security_jwt_devsecops/SECURITY_EXTENDED_REPORT.md), [`PHASE7_LOAD_SPIKE_SOAK_REPORT.md`](Code-spark/docs/report_pack/05_STD_Testing/performance_load/PHASE7_LOAD_SPIKE_SOAK_REPORT.md), [`PHASE6_SUMMARY.json`](Code-spark/docs/report_pack/05_STD_Testing/PHASE6_SUMMARY.json) — Chương 4 |
| [`06_Datasets_and_Benchmarks/`](Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/) | [`DATASET_DESCRIPTIONS.md`](Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/DATASET_DESCRIPTIONS.md) · [`ai_evaluation.md`](Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/ai_evaluation.md) · [`collusion_and_graph.md`](Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/collusion_and_graph.md) · [`PHASE5_TRAINING_SUMMARY.md`](Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/PHASE5_TRAINING_SUMMARY.md) | 6 dataset, pipeline A–Z, 15 biểu đồ 300 DPI — Chương 2/4 |
| [`07_Screenshots/`](Code-spark/docs/report_pack/07_Screenshots/) | [`README.md`](Code-spark/docs/report_pack/07_Screenshots/README.md) | 21 ảnh Phase 4–5 + 44 ảnh Phase 6 theo 4 actor & blockchain — Chương 4 |
| [`08_Literature_Review/`](Code-spark/docs/report_pack/08_Literature_Review/) | [`LITERATURE_AND_LIMITATIONS.md`](Code-spark/docs/report_pack/08_Literature_Review/LITERATURE_AND_LIMITATIONS.md) | So sánh Proctorio/Examity/SEB, hướng nghiên cứu, 4 giới hạn — Chương 2/5 |
| [`09_Bug_Log_and_Improvements/`](Code-spark/docs/report_pack/09_Bug_Log_and_Improvements/) | [`BUG_TRACKING_LOG.md`](Code-spark/docs/report_pack/09_Bug_Log_and_Improvements/BUG_TRACKING_LOG.md) · [`IMPROVEMENTS_SUMMARY.md`](Code-spark/docs/report_pack/09_Bug_Log_and_Improvements/IMPROVEMENTS_SUMMARY.md) | 6 bug Fixed và đối chiếu Trước/Sau Phase 1–7 — Chương 5 |
| [`10_Defense_Pack/`](Code-spark/docs/report_pack/10_Defense_Pack/) | [`DEFENSE_GUIDE.md`](Code-spark/docs/report_pack/10_Defense_Pack/DEFENSE_GUIDE.md) | 15 slide, demo 5 phút, 20 câu phản biện — Chương 5 |

Bản đồ chi tiết, đối chiếu Chương 1–5 và nguyên tắc ghép báo cáo: [`Code-spark/docs/report_pack/README.md`](Code-spark/docs/report_pack/README.md).

---

MIT License · Maintainer: [@son01012004](https://github.com/son01012004) · [GitHub Issues](https://github.com/son01012004/ioes-online-exam-platform/issues)
