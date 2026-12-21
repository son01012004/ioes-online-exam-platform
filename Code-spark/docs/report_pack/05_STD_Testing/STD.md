# STD — Software Test Document

Artifact gốc sinh tại commit `4aeafc7` (mã commit tại thời điểm sinh artifact, không phải lệch phiên bản). Kế hoạch kiểm thử tổng thể và ma trận truy vết yêu cầu (RTM) nối US/FR → test case → kết quả thật Phase 6/7.

## 1. Chiến lược kiểm thử

| Cấp | Phạm vi | Công cụ | Kết quả |
|---|---|---|---|
| White-box | AI debounce/head-pose, model wrapper, eye-tracking feature, collusion metric, graph metric | pytest | 110/110 PASS |
| White-box FE | Unit tiện ích xác thực, screenShareManager, timer, take-state, export Excel/PDF | Vitest | 66/66 PASS |
| White-box BE | Chấm điểm đáp án, seededShuffle, option IDs, result hash, screenshot hash | node:test | 34/34 PASS |
| API/Integration | 56 ô RBAC (4 actor × 14 nhóm endpoint) + 4 auth + 74 boundary | bash/curl | 134/134 PASS |
| Black-box E2E | 87 case, 4 Actor + cross-actor | Playwright Chromium 1440×900 | 87/87 PASS |
| Bảo mật | SQLi, XSS, path traversal, IDOR, JWT | Python requests + psql | 43/43 PASS |
| Hồi quy | Smoke + verify-fixes | bash/curl | 26/26, 18/18 |
| Hiệu năng | Phase 6: 4 API × 3 mức tải; Phase 7: Step/Spike/Soak + Docker stats | Python ThreadPoolExecutor | PASS (xem §4) |

Tổng: **474 case ID duy nhất** — **474 PASS / 0 FAIL / 0 SKIP**. Playwright E2E kèm **44 screenshot 1440×900**. Bug log: **6 bug Fixed**.

Nguyên tắc bộ nhớ: load test, Playwright và training chạy **tuần tự**, không đồng thời.

## 2. Tổng hợp Pass/Fail/Skip theo tầng

| Tầng | Nguồn | Case | PASS | FAIL | SKIP |
|---|---|---:|---:|---:|---:|
| White-box — pytest | [WHITE_BOX_EXTENDED_RESULTS.md](white_box/WHITE_BOX_EXTENDED_RESULTS.md) | 110 | 110 | 0 | 0 |
| White-box — Vitest | [WHITE_BOX_EXTENDED_RESULTS.md](white_box/WHITE_BOX_EXTENDED_RESULTS.md) | 66 | 66 | 0 | 0 |
| White-box — Node backend | [WHITE_BOX_EXTENDED_RESULTS.md](white_box/WHITE_BOX_EXTENDED_RESULTS.md) | 34 | 34 | 0 | 0 |
| **White-box (tổng)** | | **210** | **210** | **0** | **0** |
| API/RBAC + boundary | [API_MATRIX_RESULTS.md](black_box/API_MATRIX_RESULTS.md) | 134 | 134 | 0 | 0 |
| Bảo mật | [SECURITY_EXTENDED_REPORT.md](security_jwt_devsecops/SECURITY_EXTENDED_REPORT.md) | 43 | 43 | 0 | 0 |
| Playwright E2E | [E2E_EXPERIENCE_REPORT.md](black_box/E2E_EXPERIENCE_REPORT.md) | 87 | 87 | 0 | 0 |
| **Tổng Phase 6** | [PHASE6_SUMMARY.json](PHASE6_SUMMARY.json) | **474** | **474** | **0** | **0** |

Phân rã API/RBAC 134 case: 4 case đăng nhập (`API-AUTH-001..004`, mỗi actor một case), 56 case ma trận RBAC (4 actor × 14 nhóm endpoint: Users, Roles, Me, Questions, Exams, Analytics, Quizzes, Submissions, Blockchain, Sessions, Tokens, Copyright, Multisig, Validate), 74 case biên (`API-BND-001..074`: tham số biên, pagination, cross-role read, login boundary, filter partition).

## 3. Báo cáo thành phần

- [White-box mở rộng](white_box/WHITE_BOX_EXTENDED_RESULTS.md) · [White-box tóm tắt](white_box/WHITE_BOX_RESULTS.md)
- [API Matrix](black_box/API_MATRIX_RESULTS.md) · [Black-box tóm tắt](black_box/BLACK_BOX_RESULTS.md) · [E2E Experience](black_box/E2E_EXPERIENCE_REPORT.md)
- [JWT/DevSecOps](security_jwt_devsecops/JWT_SECURITY_REPORT.md) · [Security mở rộng](security_jwt_devsecops/SECURITY_EXTENDED_REPORT.md)
- [Load test Phase 6](performance_load/LOAD_TEST_REPORT.md) · [Step/Spike/Soak Phase 7](performance_load/PHASE7_LOAD_SPIKE_SOAK_REPORT.md)
- [Bug Tracking Log](../09_Bug_Log_and_Improvements/BUG_TRACKING_LOG.md)
- [Screenshots 1440×900](../07_Screenshots/) — 21 PNG baseline (Admin 4, Teacher 5, Proctor 3, Student 7, Blockchain 2) + 44 PNG Phase 6 (Admin 8, Teacher 8, Proctor 8, Student 14, Cross-actor 6).

## 4. Hiệu năng

**Phase 6** ([LOAD_TEST_REPORT.md](performance_load/LOAD_TEST_REPORT.md)): 10/30/50 VUs × 30 s/API trên `login`, `exams`, `answer_overlap`, `screenshot`; tổng 155.522 mẫu, 0% lỗi ở cả 4 API.

**Phase 7** ([PHASE7_LOAD_SPIKE_SOAK_REPORT.md](performance_load/PHASE7_LOAD_SPIKE_SOAK_REPORT.md)), chạy tuần tự Step → Spike → Soak:

| Kịch bản | Mẫu | Quan sát chính |
|---|---:|---|
| Step 10→100 VU, 6 API | 73.188 | P95 toàn cụm tăng 83,3 → 1170,4 ms; từ 30 VU `answer_overlap` bắt đầu vượt 15 s (29/30 mẫu timeout ở 30 VU) |
| Spike 5 → 80 VU | 3.490 | P95 lúc spike 752,73 ms; pha sau hồi phục P95 76,36 ms (≈76 ms, thấp hơn 79,45 ms trước spike) |
| Soak 30 VU / 300 s | 1.770 | `login`/`exams` 0% lỗi, RPS ổn định; `answer_overlap` drift latency (P95 ≈15 s) |

RCA: `submission` 500 và `exam_start` 409 trong Step là lỗi harness/seed và nghiệp vụ chặn đúng, không phải regression API (xem mục "Phát hiện & RCA" của báo cáo Phase 7). Docker stats chỉ phủ nhóm infra vì gateway/exam/proctoring/analytics chạy trực tiếp trên host trong mô hình demo; không có dấu hiệu OOM.

## 5. Ma trận truy vết yêu cầu (RTM)

| US / FR | Test case ID | Kết quả | Artifact |
|---|---|---|---|
| US-STU-01 · FR-01 | E2E-STU-002; API-AUTH-004; WB-FE-001..008 | PASS | [01_student_login.png](../07_Screenshots/04_student/01_student_login.png) |
| US-STU-02 · FR-05 | E2E-STU-003/004/005/006; WB-PY-015..022 | PASS | [04_student_precheck_screenshare.png](../07_Screenshots/04_student/04_student_precheck_screenshare.png) |
| US-STU-03 · FR-06/FR-13 | E2E-STU-007/014/023/025/027; WB-PY-001..014 | PASS | [06_student_warning_banner.png](../07_Screenshots/04_student/06_student_warning_banner.png) |
| US-STU-04 · FR-07/FR-08 | E2E-STU-011/012/013; API-BND-035..038; WB-FE-029..036 | PASS | [07_student_submit_result.png](../07_Screenshots/04_student/07_student_submit_result.png) |
| US-STU-04 · FR-08 (blockchain) | E2E-ADM-007/008; API-RBAC-033..036; WB-BE-025..034 | PASS | [02_blockchain_verification_panel.png](../07_Screenshots/05_blockchain_devsecops/02_blockchain_verification_panel.png) |
| US-ADM-01 · FR-02 | E2E-ADM-003/004/005; API-RBAC-001..004; WB-FE-045..051 | PASS | [02_admin_users.png](../07_Screenshots/01_admin/02_admin_users.png) |
| US-ADM-02 · FR-14 | E2E-ADM-013/015; API-RBAC-005..008; API-BND-015/016 | PASS | [01_blockchain_security_status.png](../07_Screenshots/05_blockchain_devsecops/01_blockchain_security_status.png) |
| US-ADM-03 · FR-03 | E2E-ADM-002/012; API-RBAC-017..020; API-BND-039..074 | PASS | [03_admin_courses.png](../07_Screenshots/01_admin/03_admin_courses.png) |
| US-TCH-01 · FR-04 | E2E-TCH-002/003/004; API-RBAC-013..016; WB-FE-009..018 | PASS | [02_teacher_exam_management.png](../07_Screenshots/02_teacher/02_teacher_exam_management.png) |
| US-TCH-02 · FR-15 | E2E-TCH-007/008/009; WB-FE-057..066 | PASS | [05_teacher_exports.png](../07_Screenshots/02_teacher/05_teacher_exports.png) |
| US-TCH-03 · FR-09 | E2E-TCH-006; API-RBAC-021..024; WB-PY-073..097 | PASS | [04_teacher_answer_overlap.png](../07_Screenshots/02_teacher/04_teacher_answer_overlap.png) |
| US-PRC-01 · FR-10 | E2E-PRC-001/002; API-RBAC-037..040 | PASS | [01_proctor_session_list.png](../07_Screenshots/03_proctor/01_proctor_session_list.png) |
| US-PRC-02 · FR-10 | E2E-PRC-006/015; WB-FE-037..044 | PASS | [02_proctor_session_detail.png](../07_Screenshots/03_proctor/02_proctor_session_detail.png) |
| US-PRC-03 · FR-12 | E2E-PRC-003/004/005/007/013; API-BND-027 | PASS | [03_proctor_violation_logs.png](../07_Screenshots/03_proctor/03_proctor_violation_logs.png) |
| FR-01 · NFR-01 | SEC-038..043; API-RBAC-053..056 | PASS | [SECURITY_EXTENDED_REPORT.md](security_jwt_devsecops/SECURITY_EXTENDED_REPORT.md) |
| FR-02 · NFR-02 | API-RBAC-001..056 (56 ô); E2E-XAC-003..006; WB-FE-045..051 | PASS | [API_MATRIX_RESULTS.md](black_box/API_MATRIX_RESULTS.md) |
| FR-08 · NFR-03 | E2E-ADM-008; WB-BE-025..028 | PASS | [JWT_SECURITY_REPORT.md](security_jwt_devsecops/JWT_SECURITY_REPORT.md) |
| FR-06/07/09/11 · NFR-04 | Phase 6 load (155.522 mẫu); Phase 7 Step/Spike/Soak | PASS | [PHASE7_LOAD_SPIKE_SOAK_REPORT.md](performance_load/PHASE7_LOAD_SPIKE_SOAK_REPORT.md) |
| FR-05/13 · NFR-06 | WB-PY-001..014; debounce ablation FP 87→0 | PASS | [ai_debounce_ablation.json](../06_Datasets_and_Benchmarks/ai_debounce_ablation.json) |
| FR-04/05 · NFR-07 | 7 sơ đồ 300 DPI + 15 biểu đồ 300 DPI | PASS | [diagrams](../03_SDD_Design/diagrams/) · [charts](../06_Datasets_and_Benchmarks/charts/) |

## 6. Kết luận kiểm thử

474/474 case ID duy nhất PASS (0 FAIL, 0 SKIP): White-box 210, API/RBAC 134, Security 43, Playwright E2E 87. Smoke 26/26 và verify-fixes 18/18 giữ nguyên. 6 bug được sửa và tái kiểm chứng trong [BUG_TRACKING_LOG.md](../09_Bug_Log_and_Improvements/BUG_TRACKING_LOG.md). Hạn chế hiệu năng đã biết: `answer_overlap` drift dưới tải liên tục (Soak), mAP@50 YOLO thấp do dataset nhỏ sau dedup, face detection giảm ở góc >30°.
