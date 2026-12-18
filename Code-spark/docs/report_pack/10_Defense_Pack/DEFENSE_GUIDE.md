# Bộ tài liệu bảo vệ đồ án (Defense Pack)

Baseline `4aeafc7`. Tài liệu gồm 3 phần: dàn ý 15 slide, kịch bản demo sống 5 phút bám theo [`scripts/demo_ready.sh`](../../../../scripts/demo_ready.sh), và 20 câu hỏi phản biện kèm trả lời ngắn có số liệu thật.

Quy ước: 4 Actor chuẩn là **Quản trị viên**, **Giảng viên**, **Giám thị**, **Thí sinh**; thuật ngữ kỹ thuật giữ nguyên tiếng Anh.

---

## Phần A — Dàn ý 15 slide

| # | Tiêu đề | Thông điệp chính | Hình ảnh đề xuất |
|---|---|---|---|
| 1 | IOES — Nền tảng thi trực tuyến giám sát bằng AI và đối soát Blockchain | Một hệ thống lo trọn vòng đời kỳ thi cho 4 Actor, có bằng chứng toàn vẹn kết quả | [01_architecture.png](../03_SDD_Design/diagrams/01_architecture.png) |
| 2 | Vấn đề & động lực | Thi online cần chống gian lận, chống sửa điểm, và minh bạch dữ liệu; sản phẩm đóng không cho thấy thuật toán | [02_use_case_4_actors.png](../03_SDD_Design/diagrams/02_use_case_4_actors.png) |
| 3 | Mục tiêu & phạm vi | 4 Actor, 15 FR, 8 NFR; AI Proctoring và Blockchain là phân hệ nội bộ `<<system>>` | [02_SRS_Requirements/SRS.md](../02_SRS_Requirements/SRS.md) (text) |
| 4 | Kiến trúc hệ thống | Gateway Spring Boot :8080, core services Spring/Node, AI FastAPI, PostgreSQL/Kafka/Redis, Ganache | [01_architecture.png](../03_SDD_Design/diagrams/01_architecture.png) |
| 5 | Thiết kế dữ liệu thật | 38 bảng trong `exam_db`, FK thật trích từ `pg_constraint`, chỉ mục tối ưu 4 bảng nóng | [03_erd_real_schema.png](../03_SDD_Design/diagrams/03_erd_real_schema.png) |
| 6 | AI Proctoring | Đa tín hiệu: YOLO + classifier + MediaPipe head pose + `TemporalDebouncer` | [05_seq_ai_proctoring_screen.png](../03_SDD_Design/diagrams/05_seq_ai_proctoring_screen.png) |
| 7 | Giảm cảnh báo giả | FP **87 → 0** (-100%) mà vẫn giữ **12** episode sự kiện thật | [06_ai_debounce_ablation.png](../06_Datasets_and_Benchmarks/charts/06_ai_debounce_ablation.png) |
| 8 | Head pose & gaze | HPE-360: detection **82,26%**, còn **65,07%** ở >30°; eye tracking GroupKFold **AUC 0,5811** | [10_hpe360_real_mae_by_angle.png](../06_Datasets_and_Benchmarks/charts/10_hpe360_real_mae_by_angle.png) · [11_eye_tracking_groupkfold_roc_fi.png](../06_Datasets_and_Benchmarks/charts/11_eye_tracking_groupkfold_roc_fi.png) |
| 9 | Phát hiện thông đồng | Ability-conditioned Z-score **AUC 0,9909**, **P@12 = 1,0**; mạng lưới **modularity 0,7628** | [12_collusion_4methods_bootstrap.png](../06_Datasets_and_Benchmarks/charts/12_collusion_4methods_bootstrap.png) |
| 10 | Toàn vẹn Blockchain | Hash 2 lớp SHA-256/keccak256, đối soát 3 lớp; **60 → 100 → 60** cho `true → false → true` | [04_seq_exam_blockchain.png](../03_SDD_Design/diagrams/04_seq_exam_blockchain.png) |
| 11 | Trộn đề theo Bloom | Ma trận Bloom chọn câu, seed theo submission, lưu `exam_session_shuffles` | [06_algo_bloom_shuffle.png](../03_SDD_Design/diagrams/06_algo_bloom_shuffle.png) |
| 12 | Kiểm thử | **474 case PASS / 0 FAIL / 0 SKIP**, 44 screenshot; smoke **26/26**, verify-fixes **18/18** | [07_Screenshots/](../07_Screenshots/) (text link) |
| 13 | Hiệu năng | Step P95 **83,3 → 1.170,4 ms** (10→100 VU); Spike hồi phục P95 **~76 ms**; soak lộ drift `answer_overlap` | [13_step_load_6apis_p95_rps.png](../06_Datasets_and_Benchmarks/charts/13_step_load_6apis_p95_rps.png) · [14_spike_test_recovery.png](../06_Datasets_and_Benchmarks/charts/14_spike_test_recovery.png) |
| 14 | Giới hạn trung thực | YOLO mAP **0,2929** trên **69 ảnh** sau dedup; gaze **AUC 0,5811**; gas Ganache chưa đo trên Polygon/Mainnet; latency drift soak | [07_yolo_training_curves.png](../06_Datasets_and_Benchmarks/charts/07_yolo_training_curves.png) |
| 15 | Kết luận & hướng phát triển | Hệ thống chạy E2E cho 4 Actor, dữ liệu mở; tiếp theo: caching/async analytics, chain thật, gaze 3D hiệu chuẩn | [15_soak_test_docker_cpu_ram.png](../06_Datasets_and_Benchmarks/charts/15_soak_test_docker_cpu_ram.png) |

---

## Phần B — Kịch bản demo sống 5 phút

### B.0. Chuẩn bị (trước giờ demo, không tính vào 5 phút)

1. Chạy `bash scripts/demo_ready.sh` từ repo root: kiểm tra RAM available ≥ 1,5 GiB, disk ≥ 5 GiB, Docker daemon, health gateway/online exam/proctoring/Postgres và đăng nhập 4 tài khoản mẫu.
2. Kỳ vọng cuối script: `Cả 4 tài khoản đăng nhập thành công` và `Môi trường sẵn sàng cho demo.`
3. Mở sẵn 2 tab: tab thí sinh `/exam/f7e08502-7be2-4d48-b8dd-348b8ecf685d/take`, tab quản trị `/admin/security`.

### B.1. Dòng thời gian

| Thời điểm | Ai | Thao tác | Điều cần nói / cần thấy |
|---|---|---|---|
| 0:00–0:30 | Người trình bày | Giới thiệu IOES cho 4 Actor, nêu mục tiêu demo 3 luồng ăn điểm | Không mở nhiều tab lạ; stack đã healthy |
| 0:30–1:30 | Thí sinh | Vào `/pre-check`, xác nhận **camera** và **chia sẻ toàn màn hình** | Nhấn mạnh `getDisplayMedia` chỉ nhận `displaySurface:'monitor'` |
| 1:30–2:30 | Thí sinh | Vào `/take`, bấm **F5 liên tục** vài lần | Trang phải giữ phiên thi, không lặp fetch vô hạn; hành vi tải lại bị ghi nhận |
| 2:30–3:00 | Thí sinh | **Tắt chia sẻ màn hình** (stop share) | Banner giám thị hiện cảnh báo **SCREEN_SHARE_STOPPED** |
| 3:00–4:00 | Quản trị viên | `/admin/security` → Đối soát Blockchain: sửa điểm **60 → 100** → bấm verify | `verified = false`, hash keccak/SHA-256 lệch; giải thích đây là bằng chứng chống sửa điểm |
| 4:00–4:30 | Quản trị viên | Khôi phục điểm **100 → 60** → verify lại | `verified = true`, 3/3 check khớp |
| 4:30–5:00 | Giảng viên / Quản trị viên | Mở `/admin/analytics` → API `answer-overlap` cho một đề có nhiều bài nộp | Chỉ ra `sharedQuestions`, `wrongMatchingAnswers`, `overlapRate`, `suspicionScore` |
| Kết thúc | Người trình bày | Tóm tắt: giám sát AI, toàn vẹn dữ liệu, phân tích thông đồng | Chuyển sang Q&A |

### B.2. Câu chốt sau mỗi thao tác

- F5: "Phiên thi được giữ, không mất bài, và mỗi lần tải lại là một tín hiệu được ghi nhận."
- Tắt share: "Hệ thống không im lặng: track màn hình kết thúc thì sự kiện `SCREEN_SHARE_STOPPED` bắn thẳng về giao diện thí sinh và giám thị."
- Tamper 60→100→60: "Điểm trong DB có thể bị sửa, nhưng hash on-chain thì không; đối soát chỉ trả `true` khi cả 3 lớp khớp."
- Answer-overlap: "Đây không phải đếm trùng đáp án đơn thuần mà là bất thường theo năng lực thí sinh."

### B.3. Phương án dự phòng

- Nếu `/take` lỗi mạng: dùng ảnh chụp sẵn [06_student_warning_banner.png](../07_Screenshots/04_student/06_student_warning_banner.png) và giải thích luồng.
- Nếu blockchain chậm: dùng panel [02_blockchain_verification_panel.png](../07_Screenshots/05_blockchain_devsecops/02_blockchain_verification_panel.png).
- Nếu answer-overlap timeout (đã biết trong soak): nói rõ đây là điểm nghẽn đã ghi nhận ở [PHASE7_LOAD_SPIKE_SOAK_REPORT.md](../05_STD_Testing/performance_load/PHASE7_LOAD_SPIKE_SOAK_REPORT.md) và đã có hướng caching/async.

---

## Phần C — 20 câu hỏi phản biện và trả lời ngắn

**1. Điểm khác biệt của IOES so với Proctorio hay Examity?**
IOES minh bạch thuật toán và dữ liệu đánh giá, tự host, có đối soát blockchain và phân tích thông đồng công khai; các sản phẩm kia là dịch vụ thương mại đóng. Đồ án không so sánh độ chính xác trực tiếp với họ vì không có dữ liệu đo độc lập.

**2. Tại sao chọn YOLOv8n mà không phải mô hình lớn hơn?**
Ràng buộc GTX 1650 4 GB và RAM khả dụng thấp; YOLOv8n đạt 20,09 ms/frame GPU (49,77 FPS) đủ realtime. Mô hình lớn hơn cần dữ liệu nhiều hơn — thứ đồ án đang thiếu.

**3. mAP 0,2929 có phải quá thấp để dùng thật?**
Đúng là thấp. Nguyên nhân là dữ liệu: 656 ảnh thô nhưng 586 trùng MD5, còn **69 ảnh duy nhất**. Đồ án dùng nó như pipeline tích hợp có fallback COCO, không tuyên bố độ chính xác production.

**4. AUC gaze 0,5811 gần như ngẫu nhiên — vậy gaze có ích gì?**
Không đủ để kết luận một mình. Đó là lý do hệ thống dùng đa tín hiệu: head pose, gaze, màn hình và debounce. Con số này được báo cáo trung thực thay vì che đi.

**5. Làm sao biết debounce không bỏ sót vi phạm?**
Ablation trên 36 episode có nhãn: sau debounce còn **12 episode sự kiện thật**, đúng bằng số sự kiện thật đã gắn nhãn, và **0 FP**. Nếu bỏ sót, số episode thật sẽ giảm.

**6. Collusion AUC 0,9909 có bị overfit vì chỉ 12 cặp nhãn?**
Có nguy cơ đó, nên báo cáo kèm **bootstrap 95% CI [0,9225–1,0000]** và so 4 phương pháp; exact-match cũng 0,9816 nhưng P@12 chỉ 0,083. CI rộng ở cận trên phản ánh đúng số cặp ít.

**7. P@12 = 1,0 nghĩa là gì?**
Trong top-12 cặp nghi vấn nhất, cả 12 đều là cặp gian lận thật (trên 12 cặp có nhãn). Với exact-match chỉ 1/12.

**8. Blockchain có thực sự chống sửa điểm không, hay chỉ là hash khác?**
Có: `verified` chỉ `true` khi tx confirmed, keccak on-chain khớp hash tính lại, và SHA-256 off-chain khớp bản ghi. Kịch bản 60→100→60 cho `true→false→true` (case J6).

**9. Nếu quản trị viên DB sửa cả hash lưu trong DB thì sao?**
Hash on-chain không sửa được; đối soát sẽ lệch ở lớp on-chain. Kẻ tấn công phải sửa cả chain, không chỉ DB.

**10. Gas trên Polygon/Mainnet bao nhiêu?**
Chưa đo. Đồ án chạy Ganache cục bộ nên không nêu con số gas. Kế hoạch tiếp theo là deploy lại contract, đo gas cho `startExamSession`/`completeExamSession` và gom hash theo lô.

**11. Vì sao dùng Ganache?**
Môi trường phát triển nhanh, cục bộ, không tốn phí, phù hợp chứng minh cơ chế E2E. Đây là giới hạn đã công bố, không phải tuyên bố production.

**12. 474 case PASS có nghĩa hệ thống không còn lỗi?**
Không. Phase 6 phát hiện **6 bug** và đã Fixed; vẫn còn giới hạn đã biết (YOLO, gaze, gas, latency drift soak). PASS chỉ chứng minh các tiêu chí đã định nghĩa.

**13. Vì sao có lỗi 409 và 500 trong báo cáo tải?**
`409` ở `exam_start` là nghiệp vụ đúng (đã có submission hoạt động). `500` ở `submission` là lỗi harness seed dữ liệu thiếu cột, không phải regression API. `answer_overlap` timeout trong soak là drift thật.

**14. Spike 80 VU có làm sập hệ thống không?**
Không: P95 sau spike **76,36 ms**, gần mức trước spike **79,45 ms**; 0% lỗi ở API đo spike. P99 cao hơn trong lúc spike là kỳ vọng.

**15. Tải 100 VU có an toàn về RAM?**
RAM host còn **~1,0–1,4 GB available**, hồi phục sau phase, **không OOM**. Nhưng đây là môi trường demo một máy, chưa phải tải production.

**16. 26/26 và 18/18 là gì?**
`smoke-regression.sh` 26 endpoint/health check qua gateway và `verify-fixes.sh` 18 kiểm tra hồi quy DevSecOps/API; cả hai PASS và vẫn giữ sau các sửa Phase 6.

**17. Làm sao đảm bảo RBAC đúng cho 4 Actor?**
Ma trận 56 ô trong SRS, kiểm bằng JWT case J5a/J5b (thí sinh gọi API quản trị → 403) và J7 (admin hợp lệ → 200), cộng 134 case API/RBAC Phase 6.

**18. Dữ liệu có bị rò rỉ giữa train/test không?**
Có xử lý: dedup MD5 trước chia, stratified 80/10/10 seed 42, GroupKFold theo thí sinh cho eye tracking. Đây là lý do AUC thật thấp hơn vẻ ngoài.

**19. Quyền riêng tư và đạo đức giám sát được xử lý thế nào?**
Chưa đủ sâu. Hiện hệ thống lưu snapshot màn hình và sự kiện giám sát có thời hạn; trước khi triển khai thật cần chính sách đồng ý, thời hạn lưu, phân quyền truy cập và tuân thủ quy định bảo vệ dữ liệu cá nhân.

**20. Nếu có thêm 3 tháng, làm gì trước?**
Theo thứ tự ưu tiên có bằng chứng: (1) caching + async cho `analytics-service` để hết latency drift soak; (2) bổ sung dữ liệu YOLO đa class và đo lại mAP; (3) gaze 3D có hiệu chuẩn; (4) neo hash lên Polygon testnet và đo gas.
