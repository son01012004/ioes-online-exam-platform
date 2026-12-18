# STD — Software Test Document

Baseline `b19d31a`. Kế hoạch kiểm thử tổng thể và ma trận truy vết yêu cầu (RTM) nối US/FR → test case → kết quả thật Phase 3.

## 1. Chiến lược kiểm thử

| Cấp | Phạm vi | Công cụ | Kết quả |
|---|---|---|---|
| White-box | 20 test AI debounce/head-pose; 4 JWT helper; 2 load metrics; 2 ablation; 2 chart helper | pytest | 33/33 PASS |
| White-box FE | 6 file unit (tiện ích xác thực, screenShareManager, constants, Excel helpers, admin banner) | Vitest | 28/28 PASS |
| Build | `tsc -b && vite build` | npm | PASS |
| API/Integration | 26 smoke + 18 verify-fixes | bash/curl | 26/26, 18/18 |
| Black-box E2E | 5 spec, 20 case, 4 Actor + blockchain | Playwright Chromium 1440×900 | 20/20 PASS |
| Bảo mật | 8 attack/tamper case | Python requests + psql | 8/8 PASS |
| Hiệu năng | 4 API × 3 mức tải × 30s | Python ThreadPoolExecutor | 155.522 mẫu, 0% lỗi |

Nguyên tắc bộ nhớ: Load test và Playwright chạy **tuần tự**, không đồng thời.

## 2. Báo cáo thành phần

- [White-box](../05_STD_Testing/white_box/WHITE_BOX_RESULTS.md)
- [Black-box](../05_STD_Testing/black_box/BLACK_BOX_RESULTS.md)
- [JWT/DevSecOps](../05_STD_Testing/security_jwt_devsecops/JWT_SECURITY_REPORT.md)
- [Load test](../05_STD_Testing/performance_load/LOAD_TEST_REPORT.md)
- [Screenshots 1440×900](../07_Screenshots/) — 21 PNG: Admin 4, Teacher 5, Proctor 3, Student 7, Blockchain 2.

## 3. Ma trận truy vết yêu cầu (RTM)

| US / FR | Test case | Kết quả | Artifact |
|---|---|---|---|
| US-STU-01 · FR-01 | BB-STU-01 đăng nhập Student | PASS | [01_student_login.png](../07_Screenshots/04_student/01_student_login.png) |
| US-STU-02 · FR-05 | BB-STU-02/03 pre-check camera & monitor share | PASS | [04_student_precheck_screenshare.png](../07_Screenshots/04_student/04_student_precheck_screenshare.png) |
| US-STU-03 · FR-06/FR-13 | BB-STU-04/05 `/take` + banner | PASS | [06_student_warning_banner.png](../07_Screenshots/04_student/06_student_warning_banner.png) |
| US-STU-04 · FR-07/FR-08 | BB-STU-06 nộp bài & result | PASS | [07_student_submit_result.png](../07_Screenshots/04_student/07_student_submit_result.png) |
| US-STU-04 · FR-08 | BB-BLK-02 đối soát blockchain | PASS | [02_blockchain_verification_panel.png](../07_Screenshots/05_blockchain_devsecops/02_blockchain_verification_panel.png) |
| US-ADM-01 · FR-02 | BB-ADM-02 users; J5b student → 403 | PASS | [02_admin_users.png](../07_Screenshots/01_admin/02_admin_users.png) |
| US-ADM-02 · FR-14 | BB-ADM-04 settings; BB-BLK-01 security | PASS | [01_blockchain_security_status.png](../07_Screenshots/05_blockchain_devsecops/01_blockchain_security_status.png) |
| US-ADM-03 · FR-03 | BB-ADM-01/03 dashboard & courses | PASS | [03_admin_courses.png](../07_Screenshots/01_admin/03_admin_courses.png) |
| US-TCH-01 · FR-04 | BB-TCH-02 exam management | PASS | [02_teacher_exam_management.png](../07_Screenshots/02_teacher/02_teacher_exam_management.png) |
| US-TCH-02 · FR-15 | BB-TCH-03/05 results + exports | PASS | [05_teacher_exports.png](../07_Screenshots/02_teacher/05_teacher_exports.png) |
| US-TCH-03 · FR-09 | BB-TCH-04 answer-overlap API | PASS | [04_teacher_answer_overlap.png](../07_Screenshots/02_teacher/04_teacher_answer_overlap.png) |
| US-PRC-01 · FR-10 | BB-PRC-01 session list | PASS | [01_proctor_session_list.png](../07_Screenshots/03_proctor/01_proctor_session_list.png) |
| US-PRC-02 · FR-10 | BB-PRC-02 modal webcam/snapshot | PASS | [02_proctor_session_detail.png](../07_Screenshots/03_proctor/02_proctor_session_detail.png) |
| US-PRC-03 · FR-12 | BB-PRC-03 violation log | PASS | [03_proctor_violation_logs.png](../07_Screenshots/03_proctor/03_proctor_violation_logs.png) |
| FR-01 · NFR-01 | J1/J2/J3/J4 thiếu token/sai signature/sửa payload/`alg=none` → 401 | PASS | [JWT report](../05_STD_Testing/security_jwt_devsecops/JWT_SECURITY_REPORT.md) |
| FR-02 · NFR-02 | J5a/J5b student → 403; J7 admin → 200 | PASS | [JWT report](../05_STD_Testing/security_jwt_devsecops/JWT_SECURITY_REPORT.md) |
| FR-08 · NFR-03 | J6 tamper score → false → restore true | PASS | [JWT report](../05_STD_Testing/security_jwt_devsecops/JWT_SECURITY_REPORT.md) |
| FR-06/07/09/11 · NFR-04 | Load 10/30/50 VUs (155.522 mẫu, 0% lỗi) | PASS | [LOAD_TEST_REPORT.md](../05_STD_Testing/performance_load/LOAD_TEST_REPORT.md) |
| FR-05/13 · NFR-06 | Ablation FP 87→0 (pytest + JSON) | PASS | [ai_debounce_ablation.json](../06_Datasets_and_Benchmarks/ai_debounce_ablation.json) |
| FR-04/05 · NFR-07 | 7 sơ đồ 300 DPI + 6 biểu đồ 300 DPI | PASS | [diagrams](../03_SDD_Design/diagrams/) · [charts](../06_Datasets_and_Benchmarks/charts/) |

## 4. Kết luận kiểm thử

20/20 case E2E, 28/28 case black-box (gồm 8 case JWT), 8/8 case bảo mật, 33 pytest + 28 vitest, 26/26 smoke, 18/18 verify-fixes — tất cả PASS. Không có case FAIL trong artifact Phase 3.
