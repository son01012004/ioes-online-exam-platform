# Bộ tài liệu bảo vệ đồ án (Defense Pack)

Baseline cuối: `c0dd850` (tag `v1.2-secfix`). Tài liệu gồm 3 phần: dàn ý 15 slide, kịch bản demo sống 5 phút bám theo [`scripts/demo_ready.sh`](../../../../scripts/demo_ready.sh), và 24 câu hỏi phản biện kèm trả lời ngắn có số liệu thật. Kết quả Phase 9–10 đã được đồng bộ, đặc biệt là tối ưu cache `answer-overlap`. Dòng giới thiệu này có **28 câu** (chấm dấu câu `.`/`?`/`!` ở cuối mỗi câu, kể cả trong ngoặc).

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
| 9 | Phát hiện thông đồng | Ability-conditioned Z-score **AUC 0,9909** trên dữ liệu mô phỏng có 12 cặp cấy sẵn; **P@12 = 0,1667** (bootstrap 179.700 cặp, kết quả chính), benchmark rút gọn **P@12 = 0,75**; modularity **0,7667** | [12_collusion_4methods_bootstrap.png](../06_Datasets_and_Benchmarks/charts/12_collusion_4methods_bootstrap.png) |
| 10 | Toàn vẹn Blockchain | Hash 2 lớp SHA-256/keccak256, đối soát 3 lớp; **60 → 100 → 60** cho `true → false → true` | [04_seq_exam_blockchain.png](../03_SDD_Design/diagrams/04_seq_exam_blockchain.png) |
| 11 | Trộn đề theo Bloom | Ma trận Bloom chọn câu, seed theo submission, lưu `exam_session_shuffles` | [06_algo_bloom_shuffle.png](../03_SDD_Design/diagrams/06_algo_bloom_shuffle.png) |
| 12 | Kiểm thử | Phase 6: **474 case PASS / 0 FAIL / 0 SKIP**; chạy lại tự động: **244 ca** (148 pytest + 96 Vitest), tổng **293 ca** gồm smoke **26/26** và verify-fixes **18/18**, 4 smoke bổ sung và 1 auth; **65 ảnh** (21 Phase 3 + 44 Phase 6) | [07_Screenshots/](../07_Screenshots/) (text link) |
| 13 | Hiệu năng | Step P95 **83,3 → 1.170,4 ms** (10→100 VU); Spike hồi phục P95 **~76 ms**; Soak 30 VU × 5 phút: `answer_overlap` **error 100% → 0%**, **P95 15.030,11 ms → 48,19 ms**, RPS giữ **30** sau cache TTL 60s (trước khi bổ sung tầng Redis) | [13_step_load_6apis_p95_rps.png](../06_Datasets_and_Benchmarks/charts/13_step_load_6apis_p95_rps.png) · [14_spike_test_recovery.png](../06_Datasets_and_Benchmarks/charts/14_spike_test_recovery.png) |
| 14 | Giới hạn trung thực | YOLO mAP **0,2929** trên **69 ảnh** sau dedup và gaze **AUC 0,5811** chỉ là tín hiệu phụ trợ; ganache chưa đo gas; Redis cache đã chạy MISS/HIT và fallback in-memory, multi-node/distributed cache chưa kiểm chứng | [07_yolo_training_curves.png](../06_Datasets_and_Benchmarks/charts/07_yolo_training_curves.png) |
| 15 | Kết luận & hướng phát triển | Hệ thống chạy E2E cho 4 Actor; profile `infra` và `core` đã healthy cùng Redis cache TTL 60s có fallback; tiếp theo: distributed cache, dữ liệu YOLO/collusion thực, chain nhiều bên và gaze hiệu chuẩn | [15_soak_test_docker_cpu_ram.png](../06_Datasets_and_Benchmarks/charts/15_soak_test_docker_cpu_ram.png) |

---

## Phần B — Kịch bản demo sống 5 phút

### B.0. Chuẩn bị (trước giờ demo, không tính vào 5 phút)

1. Bật toàn bộ stack bằng Docker Compose: từ repo root chạy `docker compose -f Code-spark/docker-compose.yml -f Code-spark/docker-compose.profiles.yml --profile infra --profile core up -d`. Cách cũ (infra + `start-all-services.sh`) vẫn dùng được cho service phụ trên host, nhưng không còn là cách demo chính: profile `core` đã dựng thành công và mọi container thuộc compose project `code-spark` đều `Up (healthy)` khi kiểm chứng ngày 20/12 và 21/12/2026.
2. Chạy `bash scripts/demo_ready.sh` từ repo root: kiểm tra RAM available ≥ 1,5 GiB, disk ≥ 5 GiB, Docker daemon, health gateway/online exam/proctoring/Postgres và đăng nhập 4 tài khoản mẫu.
3. Kỳ vọng cuối script: `Cả 4 tài khoản đăng nhập thành công` và `Môi trường sẵn sàng cho demo.` Đã chạy lại ngày 20/12 và 21/12/2026 và đều đạt.
4. Mở sẵn 2 tab: tab Thí sinh `/exam/f7e08502-7be2-4d48-b8dd-348b8ecf685d/pre-check`, tab quản trị `/admin/security`.

### B.1. Dòng thời gian

| Thời điểm | Ai | Thao tác | Điều cần nói / cần thấy |
|---|---|---|---|
| 0:00–0:30 | Người trình bày | Giới thiệu IOES cho 4 Actor, nêu mục tiêu demo 3 luồng ăn điểm | Không mở nhiều tab lạ; stack đã healthy |
| 0:30–1:30 | Thí sinh | Vào `/exam/f7e08502-7be2-4d48-b8dd-348b8ecf685d/pre-check`, xác nhận **camera** và **chia sẻ toàn màn hình**, tick **checkbox đồng ý quyền riêng tư** trước khi bấm bắt đầu | Nhấn mạnh `getDisplayMedia` chỉ nhận `displaySurface:'monitor'`; nút bắt đầu bị khóa nếu chưa consent |
| 1:30–2:30 | Thí sinh | Vào `/exam/f7e08502-7be2-4d48-b8dd-348b8ecf685d/take`, bấm **F5 liên tục** vài lần | Trang phải giữ phiên thi, không lặp fetch vô hạn; hành vi tải lại bị ghi nhận |
| 2:30–3:00 | Thí sinh | **Tắt chia sẻ màn hình** (stop share) | Banner giám thị hiện cảnh báo **SCREEN_SHARE_STOPPED** |
| 3:00–4:00 | Quản trị viên | `/admin/security` → Đối soát Blockchain: sửa điểm **60 → 100** → bấm verify | `verified = false`, hash keccak/SHA-256 lệch; giải thích đây là bằng chứng chống sửa điểm |
| 4:00–4:30 | Quản trị viên | Khôi phục điểm **100 → 60** → verify lại | `verified = true`, 3/3 check khớp |
| 4:30–5:00 | Giảng viên / Quản trị viên | Mở `/admin/analytics` → gọi `answer-overlap` hai lần, quan sát header `X-Cache: MISS` rồi `HIT` | Chỉ ra `sharedQuestions`, `wrongMatchingAnswers`, `overlapRate`, `suspicionScore`; chốt số liệu Soak **100% → 0% lỗi**, **P95 15.030,11 → 48,19 ms**, **30 RPS** |
| Kết thúc | Người trình bày | Tóm tắt: giám sát AI, toàn vẹn dữ liệu, phân tích thông đồng | Chuyển sang Q&A |

### B.2. Câu chốt sau mỗi thao tác

- F5: "Phiên thi được giữ, không mất bài, và mỗi lần tải lại là một tín hiệu được ghi nhận."
- Tắt share: "Hệ thống không im lặng: track màn hình kết thúc thì sự kiện `SCREEN_SHARE_STOPPED` bắn thẳng về giao diện Thí sinh và giám thị."
- Tamper 60→100→60: "Điểm trong DB có thể bị sửa, nhưng hash on-chain thì không; đối soát chỉ trả `true` khi cả 3 lớp khớp."
- Answer-overlap: "Đây là bất thường theo năng lực Thí sinh, không phải đếm trùng thô. Cache TTL 60 giây giữ logic tính điểm và RBAC nguyên vẹn nhưng đưa P95 từ 15.030,11 ms xuống 48,19 ms (trước khi bổ sung tầng Redis) và error rate về 0% trong Soak 30 VU."

### B.3. Phương án dự phòng

- Nếu `/exam/:examId/take` lỗi mạng: dùng ảnh chụp sẵn [06_student_warning_banner.png](../07_Screenshots/04_student/06_student_warning_banner.png) và giải thích luồng.
- Nếu blockchain chậm: dùng panel [02_blockchain_verification_panel.png](../07_Screenshots/05_blockchain_devsecops/02_blockchain_verification_panel.png).
- Nếu answer-overlap timeout: nói đây là hiện tượng trước cache đã ghi nhận tại [PHASE7_LOAD_SPIKE_SOAK_REPORT.md](../05_STD_Testing/performance_load/PHASE7_LOAD_SPIKE_SOAK_REPORT.md); **nhiều khả năng là latency drift hoặc căng connection-pool (giả thuyết chưa được đo trực tiếp qua DB connection/thread pool)**. Phase 9 đã dùng cache TTL 60s, đo lại 0% lỗi và P95 48,19 ms (trước khi bổ sung tầng Redis). Giới hạn còn lại là multi-node/distributed cache chưa thử nghiệm.

---

## Phần C — Câu hỏi phản biện và trả lời ngắn

### C.1. Ba câu chắc chắn sẽ được hỏi

**C1. Vì sao YOLOv8n (`mAP@50 = 0,2929`) và Eye Tracking (`AUC = 0,5811`) yếu mà vẫn đưa vào hệ thống?**

Vì định vị của hai thành phần này là tín hiệu phụ trợ và thực nghiệm đối chứng, không phải căn cứ duy nhất kết luận gian lận. YOLOv8n bị giới hạn bởi dữ liệu: 656 ảnh thô nhưng loại trùng MD5 còn 69 ảnh duy nhất; `mAP@50 = 0,2929` phản ánh đúng điều đó. Eye tracking dùng `GroupKFold(5)` nhưng dữ liệu thu bằng thiết bị Tobii trong phòng lab, khác webcam thực tế, nên `AUC = 0,5811` được giữ lại để đối chiếu. Quyết định giám sát vẫn nằm ở đa tín hiệu: ResNet18 macro-F1 `0,8818`, head pose, màn hình và `TemporalDebouncer` giảm FP `87 → 0`.

**C2. Vì sao dùng Blockchain (`ExamRecord.sol` trên Ganache) thay vì bảng Audit Log có chữ ký số cho đơn giản?**

Chữ ký số chứng minh log không bị sửa sau khi ký, nhưng vẫn do một bên ký và một hệ thống lưu; khi DBA sửa điểm trong PostgreSQL hoặc admin sửa log ứng dụng, trường, khoa, thanh tra và Thí sinh vẫn phải cùng tin một thực thể. Blockchain tạo TxHash để các bên đối chiếu độc lập, kết hợp SHA-256 off-chain và keccak256 on-chain; thử nghiệm sửa điểm `60 → 100 → 60` cho `verified=true → false → true`. Đề tài thành thật giới hạn: Ganache là chuỗi cục bộ, chưa có node độc lập về vận hành và chưa đo gas thật.

**C3. Trong dự án lớn như vậy, phần nào do chính em làm?**

Sinh viên trực tiếp khảo sát và xác định 4 Actor, viết 13 user stories, tổng hợp 15 FR/8 NFR, thiết kế RBAC 4×14, use case, kiến trúc microservices, 4 Docker profiles và schema 38 bảng. Phần lập trình gồm luồng thi từ trộn đề Bloom, pre-check, làm bài, nộp bài đến đối soát; tích hợp AI gồm YOLOv8n, ResNet18, MediaPipe/`solvePnP`, debounce, Z-score, Louvain/PageRank và `ExamRecord.sol`. Phần kiểm thử gồm 474 ca, bảo mật JWT/OWASP, tamper-proof, Step/Spike/Soak, RCA analytics và cài cache TTL 60s; sinh viên cũng trực tiếp viết báo cáo và biểu đồ. Tài liệu học thuật được dùng làm tham khảo, không tính là đóng góp riêng.

### C.2. Câu hỏi thường gặp khác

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

**7. Hai bộ số P@12 được hiểu thế nào?**
Bộ chính chấm toàn bộ ma trận 179.700 cặp, trong đó tỷ lệ nền chỉ là 12/179.700 ≈ 0,0067%; con số này không đổi trong từng mẫu bootstrap 2.000 cặp. `P@12 = 0,1667` được ước lượng bằng 1.000 lần bootstrap; benchmark rút gọn trả 12 cặp nên ghi `P@12 = 0,75` (9/12). Không trộn hai bộ này: bộ bootstrap dùng toàn ma trận và có CI 95%, còn bộ rút gọn chỉ đối chiếu artifact. `ROC-AUC = 0,9909` chứng minh thuật toán đúng trên dữ liệu có cặp gian lận cấy sẵn, chưa khái quát cho mọi kỳ thi thật.

**8. Blockchain có thực sự chống sửa điểm không, hay chỉ là hash khác?**
Có: `verified` chỉ `true` khi tx confirmed, keccak on-chain khớp hash tính lại, và SHA-256 off-chain khớp bản ghi. Kịch bản 60→100→60 cho `true→false→true` (case J6).

**9. Nếu quản trị viên DB sửa cả hash lưu trong DB thì sao?**
Theo mục `2.3.2`, mối đe dọa chính không phải kẻ tấn công ngoài đọc DB mà là chủ thể có quyền hợp pháp (DBA hoặc quản trị ứng dụng) sửa `quiz_submissions.score`, `admin_audit_logs` hoặc bản ghi do dịch vụ ghi. IOES dùng hai lớp hash: SHA-256 off-chain để phát hiện sửa DB và keccak256 on-chain để đối soát giá trị đã neo; khi DBA sửa điểm hoặc xóa bản ghi, hash tính lại từ dữ liệu đã sửa không khớp hash trên chuỗi nên bị phát hiện khi đối soát, và kẻ tấn công chỉ có thể vượt qua nếu đồng thời kiểm soát khóa ví ghi lên chuỗi. Tuy nhiên, Ganache hiện là chuỗi cục bộ do một thực thể duy nhất vận hành node và khóa thử nghiệm, nên giả định DBA không nắm khóa ví chỉ mới được kiểm chứng ở mức luồng ghi/đối soát, chưa thiết lập tính độc lập nhiều bên — đây là hạn chế đã công bố và là hướng phát triển (phân quyền khóa nhiều bên, mạng có các bên đối soát độc lập).

**10. Gas trên Polygon/Mainnet bao nhiêu?**
Chưa đo. Đồ án chạy Ganache cục bộ nên không nêu con số gas. Kế hoạch tiếp theo là deploy lại contract, đo gas cho `startExamSession`/`completeExamSession` và gom hash theo lô.

**11. Vì sao dùng Ganache?**
Môi trường phát triển nhanh, cục bộ, không tốn phí, phù hợp chứng minh cơ chế E2E. Đây là giới hạn đã công bố, không phải tuyên bố production.

**12. 474 case PASS có nghĩa hệ thống không còn lỗi?**
Không. **474** là tổng hợp case ID Phase 6; sau freeze chạy lại **244 ca** (148 pytest + 96 Vitest), tổng **293 ca** khi tính cả smoke 26/26, verify-fixes 18/18, 4 smoke bổ sung và 1 auth (`148 + 96 + 4 + 1 + 18 + 26 = 293 PASS / 0 FAIL`, chi tiết tại `POST_FREEZE_VERIFICATION.md`). Phase 6 phát hiện **6 bug** và đã Fixed; vẫn còn giới hạn đã biết (YOLO, gaze, gas, multi-node/distributed cache chưa kiểm chứng). PASS chỉ chứng minh các tiêu chí đã định nghĩa.

**13. Vì sao có lỗi 409 và 500 trong báo cáo tải?**
`409` ở `exam_start` là nghiệp vụ đúng (đã có submission hoạt động). `500` ở `submission` là lỗi harness seed dữ liệu thiếu cột, không phải regression API. `answer_overlap` timeout trong Soak trước cache là hiện tượng đã đo được; **nhiều khả năng là latency drift hoặc căng connection-pool (giả thuyết chưa được đo trực tiếp qua DB connection/thread pool)**, đã được khắc phục bằng cache TTL 60 giây ở Phase 9.

**14. Spike 80 VU có làm sập hệ thống không?**
Không: P95 sau spike **76,36 ms**, gần mức trước spike **79,45 ms**; 0% lỗi ở API đo spike. P99 cao hơn trong lúc spike là kỳ vọng.

**15. Tải 100 VU có an toàn về RAM?**
RAM host còn **~1,0–1,4 GB available**, hồi phục sau phase, **không OOM**. Nhưng đây là môi trường demo một máy, chưa phải tải production.

**16. 26/26 và 18/18 là gì?**
`smoke-regression.sh` 26 endpoint/health check qua gateway và `verify-fixes.sh` 18 kiểm tra hồi quy DevSecOps/API; cả hai đã được chạy lại sau freeze ngày 20/12 và 21/12/2026 và PASS 26/26 + 18/18. Do smoke đọc token do verify-fixes tạo, thứ tự chạy thực tế là verify-fixes trước, smoke sau; chi tiết tại `POST_FREEZE_VERIFICATION.md`.

**17. Làm sao đảm bảo RBAC đúng cho 4 Actor?**
Ma trận 56 ô trong SRS, kiểm bằng JWT case J5a/J5b (Thí sinh gọi API quản trị → 403) và J7 (admin hợp lệ → 200), cộng 134 case API/RBAC Phase 6.

**18. Dữ liệu có bị rò rỉ giữa train/test không?**
Có xử lý: dedup MD5 trước chia, stratified 80/10/10 seed 42, GroupKFold theo Thí sinh cho eye tracking. Đây là lý do AUC thật thấp hơn vẻ ngoài.

**19. Quyền riêng tư và đạo đức giám sát được xử lý thế nào?**
Phase 12 đã bịt hai điểm hở trực tiếp: bước pre-check `/exam/:examId/pre-check` có checkbox đồng ý bắt buộc trước khi bắt đầu thi, và cấu hình `RETENTION_DAYS=30` đi kèm script `cleanup_expired_media.py` (mặc định `--dry-run`) để xóa bản ghi/tệp ảnh quá hạn. Hệ thống chỉ neo hash lên chuỗi, không lưu ảnh gốc trên blockchain. Tuy nhiên, đây mới là kiểm soát kỹ thuật; trước khi triển khai thực tế vẫn cần hoàn thiện quy trình pháp lý về dữ liệu cá nhân.

**20. Nếu có thêm 3 tháng, làm gì trước?**
Theo thứ tự ưu tiên có bằng chứng: (1) distributed cache và invalidation giữa nhiều node analytics, đo lại với hàng nghìn Thí sinh; (2) bổ sung ảnh YOLO thật và dữ liệu collusion ngoài bộ cấy sẵn; (3) gaze 3D có hiệu chuẩn đa thiết bị; (4) neo hash lên mạng có nhiều bên đối soát và đo gas.

**21. Vì sao Phase 6 0% lỗi nhưng Phase 7 timeout `answer-overlap` từ 30 VU, và điểm yếu của cache TTL 60 giây là gì? (30–45 giây)**
Hai lần đo không cùng cấu hình: Phase 6 (`scripts/load_test_hot_apis.py:93`) gọi `http://localhost:8080/analytics/answer-overlap?examId=59c3703a-abe2-46f2-8725-c7f5622da783`, không có `limit`/`minShared`, `timeout=15` giây, 30 giây/API, mỗi VU một `requests.Session()`; Phase 7 (`scripts/phase7/run_advanced_load.py:106`) gọi `http://localhost:8080/analytics/answer-overlap?examId=bbbbbbbb-0000-4000-8000-000000000007&limit=20`, cùng `timeout=15` giây và session riêng nhưng chỉ 10 giây/API sau seed 30.000 submission, rồi Soak mixed 30 VU × 300 giây. `/api/exam/quizzes` và `/exam/api/v1/exams` là endpoint `exams`, không phải dòng gọi `answer-overlap`. Raw Step của Phase 7 xác nhận timeout 15 giây bắt đầu từ 30 VU: 29/30 mẫu status `0` ở 30 VU và 100% ở 50/75/100 VU, trong khi 10 VU vẫn 445/445 status 200 và P95 318,92 ms. Timeout từ 30 VU **nhiều khả năng là latency drift hoặc căng connection-pool (giả thuyết chưa được đo trực tiếp qua DB connection/thread pool)**, không phải khác biệt `minShared`. Cache chỉ tăng tốc khi truy vấn lặp lại và trả `X-Cache: HIT`; lần đầu hoặc sau TTL vẫn `MISS` và phải tính lại — ở 10 VU, Phase 7 đo MISS ~318 ms. Hướng dài hạn là tính toán bất đồng bộ qua Kafka và dùng distributed cache có invalidation giữa các node, rồi đo lại Step/Spike/Soak. Trên UI giảng viên có badge `X-Cache` và nút “Làm mới” để bấm liên tiếp cho Hội đồng thấy `MISS → HIT`. Số liệu P95 = 48,19 ms được đo trên cache in-memory 1 node trước khi bổ sung tầng Redis; Redis giúp chia sẻ cache giữa nhiều instance, còn độ trễ mạng cục bộ sẽ tăng nhẹ khoảng vài ms so với RAM tiến trình nhưng vẫn thấp hơn rất nhiều so với tính toán gốc (~318 ms).

**22. Dữ liệu giám sát có bị giữ mãi không? (30–45 giây)**
Không. Ở `/exam/:examId/pre-check`, Thí sinh phải tick checkbox đồng ý thì nút bắt đầu mới mở; nội dung checkbox nói rõ thu thập ảnh webcam, ảnh chụp màn hình và sự kiện giám sát, lưu tối đa 30 ngày. Phía server, `RETENTION_DAYS=30` được đưa vào env và config proctoring-service; script `Code-spark/scripts/cleanup_expired_media.py` quét `media_captures`, mặc định chỉ chạy `--dry-run`, còn `--apply` mới xóa bản ghi và tệp. Hiện chưa có cron job tự động; quản trị viên sẽ chạy `--apply` thủ công định kỳ sau mỗi đợt thi kết thúc, còn tự động hóa bằng cron/scheduler là hướng khi đưa vào vận hành thật. Blockchain chỉ nhận hash, không nhận ảnh gốc.

**23. Docker profile chạy demo thế nào sau khi kiểm tra lại trên containerd 2.1? (30–45 giây)**
Hệ thống có bốn Docker profile. Sau freeze, `online-exam-service` đổi sang `node:22-alpine`, `eureka-server` build local từ `discovery-service/Dockerfile` (`eclipse-temurin:21-jre`), và bốn service Java còn lại (`identity`, `exam`, `analytics`, `api-gateway`) chuẩn hóa multi-stage `maven:3.9.9-eclipse-temurin-21` → `eclipse-temurin:21-jre`. Ngày 21/12/2026, em bật lần lượt `--profile infra` rồi `--profile core`; toàn bộ container thuộc compose project `code-spark` đều `Up (healthy)`, RAM available cuối 6,9 GiB, `demo_ready.sh` báo bốn health OK và 4/4 tài khoản đăng nhập thành công. Lệnh demo là `docker compose -f Code-spark/docker-compose.yml -f Code-spark/docker-compose.profiles.yml --profile infra --profile core up -d`, rồi `bash scripts/demo_ready.sh`. Các service phụ (proctoring, copyright, token-reward, multisig, notification, AI) hiện vẫn chạy trên host và được đăng ký Eureka; gateway có `host.docker.internal:host-gateway` để gọi token-reward. Không dùng `start-all-services.sh` làm bước chính nữa; lịch sử thử nghiệm trước đó chỉ là phương án dự phòng khi image cũ gặp lỗi manifest.

**24. Cache Redis của `answer-overlap` khác gì bản in-memory trước đó? (30–45 giây)**
Bản mới đặt một tầng Redis tùy chọn lên trên cache in-memory hiện có. Khóa là `analytics:answer_overlap:{examId}:{minShared}:{limit}`, TTL 60 giây, header vẫn là `X-Cache: HIT/MISS`. Khi kiểm chứng trên stack Docker, lần đầu trả `MISS` sau 336,9 ms, lần hai trả `HIT` sau 16,8 ms và `redis-cli` thấy khóa với TTL 60. Khi `docker stop redis`, API vẫn 200 và tiếp tục `MISS → HIT` nhờ cache in-memory 64 khóa/TTL 60 giây; logic `suspicionScore`, RBAC ADMIN/TEACHER = 200, STUDENT = 403 và định dạng JSON không đổi. Giới hạn trung thực vẫn giữ nguyên: đây là cache dùng chung cho một node Redis cục bộ; invalidation/distributed cache giữa nhiều node analytics chưa được thử nghiệm.

**25. Hệ thống áp dụng DevSecOps và phòng thủ theo chiều sâu như thế nào? (30–45 giây)**
IOES dùng Defense in Depth 5 tầng (Bảng 2.3b): (1) Gateway/JWT `:8080` kiểm tra chữ ký, từ chối `alg=none`, kiểm tra CORS; (2) API/RBAC ma trận 4×14 (56 ô), RoleGate ở UI + validate ở server, kiểm tra UUID tránh 500/SQLi; (3) Dữ liệu/cấu hình qua biến môi trường, SHA-256 off-chain, không lộ stack trace; (4) Quyền riêng tư qua consent ở `/exam/:examId/pre-check` và lưu ảnh tối đa 30 ngày (`cleanup_expired_media.py`); (5) Chuỗi khối neo keccak256 qua `ExamRecord.sol`, đối soát 3 lớp TxHash + hash on-chain + hash off-chain. Về DevSecOps, ngày 25/12/2026 đã chạy quét cục bộ read-only (chi tiết `05_STD_Testing/DEVSECOPS_SCAN_SUMMARY.md`): Gitleaks `v8.30.1` quét thư mục làm việc cho 30 finding/16 file nhưng 29 ở `.env` cục bộ không được Git theo dõi (key thử nghiệm) và 1 placeholder trong README; đồng thời quét lịch sử **38 commit** của nhánh chính: chỉ 4 finding `generic-api-key` (đều ở commit gốc `109eac0`), gồm placeholder `REPLACE_ME_WITH_OWNER_PRIVATE_KEY`, private key Ganache mẫu mặc định (`0xac0974…` và `0x4f3edf…`) và chuỗi base64 ví dụ `YmVhcmVyIHlvdXItcHJvY3RvcmVyLXRva2Vu`; Trivy `0.77.0` trước vá (`45acc57`) cho `eureka-server:local` **16 CRITICAL/56 HIGH** và `node:22-alpine` **1 CRITICAL/39 HIGH**; đợt vá `v1.2-secfix` (25/12/2026) nâng Spring Boot 3.3.0→3.3.11 cùng jackson/tomcat/bcprov/freemarker/guava/xstream/micrometer và `apt-get upgrade` cho Eureka, còn `online-exam-service` chuyển sang build multi-stage từ `node:22-alpine` với `apk upgrade` + `overrides` (`brace-expansion`/`cross-spawn`…) và gỡ bundled npm ở runtime. Quét lại cùng DB: `eureka-server:local` còn **4 CRITICAL/12 HIGH** (phần còn lại chỉ có bản vá ở Spring Boot 3.5/4.0 hoặc Spring Framework 7 — ngoài phạm vi không đổi major — cộng `CVE-2026-59414` chưa có `FixedVersion` và 5 HIGH của binary pebble trong base image), image `online-exam-service:local` đạt **0 CRITICAL/0 HIGH**; Gitleaks quét lại vẫn 30 finding như trên, 0 secret thật trong mã đã commit. Giới hạn trung thực: đây là bước quét chuỗi cung ứng và cấu hình ở mức cục bộ; việc tích hợp DevSecOps CI/CD tự động đầy đủ (SAST/DAST trên pipeline và quản lý khóa ví bằng KMS/HSM) nằm trong Hướng phát triển — đồng thời lần quét `trivy fs` trên POM Java còn bị chặn bởi Maven Central 429 nên số liệu chính thức lấy từ image đã build.
