# Tổng hợp cải tiến qua 7 giai đoạn (Phase 1–7)

Baseline tài liệu `4aeafc7`. Mỗi dòng dưới đây đối chiếu **trước** và **sau** một giai đoạn; chỉ dùng con số có trong artifact của repository. Chi tiết từng lỗi: [BUG_TRACKING_LOG.md](BUG_TRACKING_LOG.md).

## 1. Bảng đối chiếu Trước / Sau

| Giai đoạn (commit) | Hạng mục | Trước | Sau | Bằng chứng |
|---|---|---|---|---|
| **Phase 1** (`c4821de`) | Chuẩn hóa & kiểm kê dữ liệu | Dữ liệu thô rời rạc, chưa thống kê | **6 dataset**, **143.691 file / 2.461,18 MB**, kiểm kê bằng script | [DATASET_DESCRIPTIONS.md](../06_Datasets_and_Benchmarks/DATASET_DESCRIPTIONS.md) |
| | Tài nguyên & CSDL | Chưa chặn tài nguyên, thiếu chỉ mục | Có `check_system_resources.sh`, chỉ mục thật cho `answers`, `quiz_submissions`, `proctoring_events`, `media_captures`; CI DevSecOps | [SDD.md](../03_SDD_Design/SDD.md) mục 3 |
| **Phase 2** (`b9ceb2f`) | Giám sát màn hình | Chỉ webcam | Bắt buộc **toàn màn hình** (`displaySurface:'monitor'`), snapshot 5 giây, sự kiện `SCREEN_SHARE_STOPPED` | [SDD.md](../03_SDD_Design/SDD.md) mục 6 · [05_seq_ai_proctoring_screen.png](../03_SDD_Design/diagrams/05_seq_ai_proctoring_screen.png) |
| | Head pose 3D | Chưa có debounce thời gian | `solvePnP` + ngưỡng 30°/25°/25° + `TemporalDebouncer` 2,5s/3,0s | [ai_evaluation.md](../06_Datasets_and_Benchmarks/ai_evaluation.md) |
| | Cảnh báo giả (FP) | **87** FP trên 36 episode replay | **0** FP, vẫn giữ **12** episode sự kiện thật | [06_ai_debounce_ablation.png](../06_Datasets_and_Benchmarks/charts/06_ai_debounce_ablation.png) |
| | Collusion | Exact-match đơn giản | Ability-conditioned Z-score **AUC 0,9909**, **P@12 = 1,0**; mạng **modularity 0,7628** | [12_collusion_4methods_bootstrap.png](../06_Datasets_and_Benchmarks/charts/12_collusion_4methods_bootstrap.png) |
| **Phase 3** (`b19d31a`) | Bảo mật JWT | Chưa có bộ test tấn công | **8/8 PASS** (thiếu token, sai chữ ký, sửa payload, `alg=none`, RBAC 403, tamper-proof, control) | [JWT_SECURITY_REPORT.md](../05_STD_Testing/security_jwt_devsecops/JWT_SECURITY_REPORT.md) |
| | E2E 4 Actor | Chưa có ảnh chụp tự động | **28/28 PASS** (20 E2E + 8 API), **21 PNG 1440×900** | [BLACK_BOX_RESULTS.md](../05_STD_Testing/black_box/BLACK_BOX_RESULTS.md) |
| | Hiệu năng 4 API nóng | Chưa đo tải | **155.522 mẫu, 0% lỗi**, 10/30/50 VU | [LOAD_TEST_REPORT.md](../05_STD_Testing/performance_load/LOAD_TEST_REPORT.md) |
| | White-box | Chưa gom suite | **33 pytest + 28 vitest**, build PASS, smoke **26/26**, verify-fixes **18/18** | [WHITE_BOX_RESULTS.md](../05_STD_Testing/white_box/WHITE_BOX_RESULTS.md) |
| **Phase 4** (`9f64ee2`) | Tài liệu đồ án | Tài liệu phân tán | Report pack đầy đủ Chương 1–5, **7 sơ đồ** + **15 biểu đồ** PNG 300 DPI | [README.md](../README.md) · [diagrams/](../03_SDD_Design/diagrams/) |
| **Phase 5** (`68759a3`) | Huấn luyện thật 6 dataset | Mô hình mặc định/nhãn tổng hợp | YOLOv8n **mAP@50 0,2929** (69 ảnh sau dedup); ResNet18 **test macro-F1 0,8818**; HPE MediaPipe **82,26%** detection, **65,07%** ở >30°; eye tracking GroupKFold **AUC 0,5811** | [PHASE5_TRAINING_SUMMARY.md](../06_Datasets_and_Benchmarks/PHASE5_TRAINING_SUMMARY.md) |
| **Phase 6** (`e7f9013`) | Kiểm thử mở rộng & sửa lỗi | 28 case E2E/API Phase 3 | **474 case ID duy nhất**, 474 PASS / 0 FAIL / 0 SKIP (210 white-box, 134 API/RBAC, 43 security, 87 E2E), **44 screenshot** mới | [PHASE6_SUMMARY.json](../05_STD_Testing/PHASE6_SUMMARY.json) · [STD.md](../05_STD_Testing/STD.md) |
| | Bug log | 0 bug được ghi nhận | **6 bug Fixed** (3 Cao, 2 Trung bình, 1 Thấp) | [BUG_TRACKING_LOG.md](BUG_TRACKING_LOG.md) |
| | Hồi quy sau sửa | — | Smoke **26/26**, verify-fixes **18/18** giữ nguyên | [WHITE_BOX_RESULTS.md](../05_STD_Testing/white_box/WHITE_BOX_RESULTS.md) |
| **Phase 7** (`4aeafc7`) | Tải nâng cao | Load test 30 giây/API | **Step 10→100 VU**, **Spike 5→80 VU**, **Soak 30 VU / 300 giây**; tổng mẫu Step 73.188, Spike 3.490, Soak 1.770 | [PHASE7_LOAD_SPIKE_SOAK_REPORT.md](../05_STD_Testing/performance_load/PHASE7_LOAD_SPIKE_SOAK_REPORT.md) |
| | Hồi phục sau spike | P95 trước spike **79,45 ms** | P95 sau spike **76,36 ms** (~**76 ms**) — hồi phục về mức nền | [14_spike_test_recovery.png](../06_Datasets_and_Benchmarks/charts/14_spike_test_recovery.png) |
| | Demo readiness | Quy trình demo thủ công | Script kiểm tra tự động `demo_ready.sh` (RAM/disk/Docker/health/4 tài khoản) | [demo_ready.sh](../../../../scripts/demo_ready.sh) |

## 2. Tóm tắt chất lượng sau Phase 1–7

- **474/474 case PASS**, không FAIL, không SKIP; bổ sung **44 screenshot** Phase 6 bên cạnh 21 ảnh Phase 3.
- **6/6 bug đã Fixed** và được xác minh lại bằng case hồi quy; smoke **26/26** và verify-fixes **18/18** giữ nguyên.
- **FP 87 → 0** nhờ `TemporalDebouncer`, không mất sự kiện thật đã gắn nhãn.
- **Spike 5→80 VU** chịu được và hồi phục P95 ~**76 ms**; soak không lỗi ở `login`/`exams`, còn **latency drift ở `analytics/answer-overlap`** cần caching/async (xem [LITERATURE_AND_LIMITATIONS.md](../08_Literature_Review/LITERATURE_AND_LIMITATIONS.md) mục L4).

## 3. Điều không tuyên bố

Không có phép đo RAM "5,9 GB → 6,9 GB" hay bất kỳ con số tài nguyên nào không nằm trong artifact. Báo cáo Phase 7 chỉ ghi RAM host còn **~1,0–1,4 GB available** ở 100 VU, hồi phục sau mỗi phase và **không OOM**; `docker stats` chỉ theo dõi nhóm infra vì các service chính chạy trên host. Chi tiết đầy đủ ở [PHASE7_LOAD_SPIKE_SOAK_REPORT.md](../05_STD_Testing/performance_load/PHASE7_LOAD_SPIKE_SOAK_REPORT.md).
