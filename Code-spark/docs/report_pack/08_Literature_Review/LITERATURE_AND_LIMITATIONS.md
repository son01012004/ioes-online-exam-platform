# Cơ sở khoa học, so sánh sản phẩm và giới hạn của IOES

Baseline `4aeafc7`. Tài liệu này đặt IOES trong bối cảnh các giải pháp giám sát thi trực tuyến hiện có, hệ thống hóa 4 hướng nghiên cứu nền tảng và công bố trung thực 4 giới hạn có bằng chứng định lượng trong repository.

Nguyên tắc: mọi con số của IOES lấy từ artifact trong `report_pack/`; mọi nhận định về sản phẩm khác dựa trên mô tả công khai của nhà cung cấp tại thời điểm viết tài liệu, **không phải kết quả kiểm thử độc lập** và có thể thay đổi theo gói dịch vụ.

---

## 1. Bảng so sánh IOES với các giải pháp tham chiếu

| Tiêu chí | **IOES** (hệ thống của đồ án) | **Proctorio** | **Examity** | **Safe Exam Browser** |
|---|---|---|---|---|
| **Giám sát bằng AI** | Có — pipeline nội bộ: YOLOv8n phát hiện hành vi, ResNet18 phân loại hành vi, MediaPipe FaceMesh + `solvePnP` ước lượng head pose, `TemporalDebouncer` lọc cảnh báo ngắn. Chạy on-prem, ảnh không rời hạ tầng tự vận hành. | Có — giám sát tự động bằng AI, phân tích webcam và hành vi trình duyệt. | Có — kết hợp AI và giám thị trực tiếp tùy gói dịch vụ. | Không — SEB không phân tích hành vi; đây là công cụ khóa môi trường thi (kiosk), không phải hệ giám sát AI. |
| **Chia sẻ toàn màn hình** | Có, bắt buộc — `getDisplayMedia({video:{displaySurface:'monitor'}})`, từ chối nếu không phải toàn màn hình; snapshot JPEG 1280×720, q=0,55 mỗi 5 giây và ngay khi mất focus; sự kiện `SCREEN_SHARE_STOPPED` khi track kết thúc. | Có — ghi và phân tích màn hình trong phạm vi trình duyệt được kiểm soát. | Có — chia sẻ/ghi màn hình tùy cấu hình kỳ thi. | Không chia sẻ màn hình; SEB khóa máy bằng kiosk và chặn ứng dụng/tab ngoài phạm vi cho phép. |
| **Phát hiện thông đồng** | Có — `answer-overlap` với ability-conditioned wrong-answer Z-score, so sánh 4 phương pháp, bootstrap 95% CI; phân tích mạng lưới gian lận bằng Louvain/PageRank. | Không công bố tính năng phân tích trùng đáp án giữa thí sinh. | Không công bố tính năng phân tích trùng đáp án giữa thí sinh. | Không. |
| **Xác thực Blockchain** | Có — hợp đồng `ExamRecord.sol`, SHA-256 off-chain và keccak256 on-chain; API đối soát 3 lớp (tx confirmed, hash on-chain, hash off-chain) trả `verified`. | Không công bố đối soát bằng blockchain. | Không công bố đối soát bằng blockchain. | Không. |
| **Chi phí / mã nguồn mở** | Mã nguồn mở trong phạm vi đồ án, tự host; chi phí vận hành là hạ tầng (PostgreSQL, Kafka, Redis, chain). Không có phí license theo ghế. | Thương mại, độc quyền; phí theo gói/ghế/kỳ thi do nhà cung cấp báo giá. | Thương mại, độc quyền; phí theo dịch vụ/gói do nhà cung cấp báo giá. | Mã nguồn mở, miễn phí; tự triển khai. |

**Đọc bảng đúng cách:**

- IOES và SEB **bổ sung** cho nhau chứ không cùng loại: SEB khóa môi trường thi, IOES giám sát hành vi và toàn vẹn kết quả. Một kỳ thi có thể dùng SEB để chặn tab/app và IOES để phân tích hành vi.
- Proctorio và Examity là sản phẩm thương mại đóng; IOES là bản tự xây, minh bạch thuật toán và dữ liệu, nhưng không có quy mô vận hành hay chứng nhận của nhà cung cấp.
- Không có giá niêm yết nào được nêu vì repository không chứa báo giá và giá thị trường thay đổi liên tục; mọi so sánh chi phí phải dùng báo giá hiện hành.

---

## 2. Bốn hướng nghiên cứu nền tảng

### 2.1. Giám sát AI trong thi trực tuyến (AI proctoring)

**Vấn đề.** Giám sát tự động phải cân bằng ba yếu tố: bắt được vi phạm thật, không làm phiền thí sinh bằng cảnh báo giả, và giữ độ trễ đủ thấp để chạy realtime. Hệ thống càng nhạy càng nhiều false positive; càng lọc mạnh càng dễ bỏ sót.

**IOES giải quyết.** Pipeline đa tín hiệu: phát hiện đối tượng/hành vi, ước lượng góc đầu, rồi lọc thời gian bằng `TemporalDebouncer` (gaze/head 2,5 giây; face missing 3,0 giây). Ablation trên 36 episode cho thấy **FP 87 → 0 (giảm 100%)** trong khi vẫn giữ **12 episode sự kiện thật** (trước đó là 570 frame cảnh báo thô). Độ trễ đo được: YOLOv8n **20,09 ms/frame trên GPU** (49,77 FPS) và **55,2 ms/frame trên CPU**; ResNet18 **30,67 ms/frame trên CPU**.

![Ablation Temporal Debouncer](../06_Datasets_and_Benchmarks/charts/06_ai_debounce_ablation.png)

**Liên hệ tài liệu.** Face Mesh của MediaPipe [Kartynnik et al., 2019]; YOLOv8 của Ultralytics [Ultralytics, 2023].

**Hướng tiếp.** Kết hợp muộn (late fusion) có trọng số theo độ tin cậy, hiệu chỉnh ngưỡng theo ánh sáng/thiết bị, và thêm tín hiệu âm thanh nếu được phép.

### 2.2. Head pose và eye tracking (gaze)

**Vấn đề.** Góc đầu và hướng nhìn là tín hiệu rẻ, không xâm lấn, nhưng chịu ảnh hưởng lớn của góc camera, ánh sáng và đặc điểm khuôn mặt.

**IOES giải quyết.** `solvePnP` 6 điểm với ngưỡng khuyến nghị yaw 30°, pitch 25°, roll 25°. Trên HPE-360 thật với MediaPipe, tỷ lệ phát hiện mặt tổng thể **82,26%**, nhưng giảm từ **92,20%** (0–15°) xuống **65,07%** ở dải **>30°**; MAE yaw tổng **10,75°**. Với eye tracking, 145 CSV hợp lệ, 14.349 window 45 dòng, chia **GroupKFold(5) theo thí sinh**: mô hình HistGradientBoosting đạt **ROC-AUC 0,5811 ± 0,0341**, cao hơn baseline đặc trưng đơn giản **0,5182** nhưng vẫn khiêm tốn.

![MAE và tỷ lệ phát hiện HPE-360](../06_Datasets_and_Benchmarks/charts/10_hpe360_real_mae_by_angle.png)

![ROC và feature importance eye tracking](../06_Datasets_and_Benchmarks/charts/11_eye_tracking_groupkfold_roc_fi.png)

**Liên hệ tài liệu.** EPnP [Lepetit et al., 2009]; GroupKFold và scikit-learn [Pedregosa et al., 2011].

**Hướng tiếp.** Gaze 3D có hiệu chuẩn cá nhân, mô hình có khoảng tin cậy, và huấn luyện trên nhiều thiết bị/điều kiện hơn.

### 2.3. Phát hiện thông đồng (collusion)

**Vấn đề.** Hai thí sinh trùng đáp án có thể do cùng giỏi, cùng yếu, hoặc gian lận. Exact-match không phân biệt được ba khả năng này.

**IOES giải quyết.** Chuẩn hóa theo năng lực ước lượng của thí sinh rồi mới tính bất thường trên các câu **cùng sai**. Trên `mcq_collusion` (600 thí sinh × 60 câu, 12 cặp có nhãn): exact-match **AUC 0,9816, P@12 0,083**; ability-conditioned Z-score **AUC 0,9909 [CI 95% 0,9225–1,0000], P@12 1,0**. Nghĩa là phương pháp mới tìm đủ 12/12 cặp ở top-12, exact-match chỉ được 1/12. Mạng lưới 200 node, 102 cạnh có **modularity 0,7628**, cho thấy gian lận gom thành cụm.

![Bốn phương pháp collusion và bootstrap](../06_Datasets_and_Benchmarks/charts/12_collusion_4methods_bootstrap.png)

![Mạng lưới gian lận](../06_Datasets_and_Benchmarks/charts/03_cheating_network_graph.png)

**Liên hệ tài liệu.** Louvain [Blondel et al., 2008].

**Hướng tiếp.** Kiểm định giả thuyết thay vì chỉ xếp hạng, mô hình chuỗi thời gian theo thứ tự câu, graph neural network, và giao thức bảo vệ dữ liệu giữa các trường.

### 2.4. Toàn vẹn kết quả bằng Blockchain (blockchain integrity)

**Vấn đề.** Điểm trong cơ sở dữ liệu quan hệ có thể bị sửa bởi quản trị viên DB hoặc kẻ tấn công; cần một bằng chứng bất biến để đối soát.

**IOES giải quyết.** Khi nộp bài, hệ thống tính SHA-256 off-chain trên `studentId|examId|examTitle|score|maxScore|totalViolations|criticalViolations` và ghi keccak256 on-chain qua `ExamRecord.sol` (`startExamSession`, `recordCheatingViolation`, `completeExamSession`). API đối soát so 3 lớp và trả `verified`. Kịch bản **60 → 100 → 60** cho kết quả `true → false → true` (case J6 PASS). Sơ đồ luồng: [04_seq_exam_blockchain.png](../03_SDD_Design/diagrams/04_seq_exam_blockchain.png).

![Sequence nộp bài và đối soát blockchain](../03_SDD_Design/diagrams/04_seq_exam_blockchain.png)

**Liên hệ tài liệu.** Ethereum và Solidity [Buterin, 2014]; keccak256 trong [Ethereum Foundation, 2023].

**Hướng tiếp.** Neo bằng chứng lên Polygon/Mainnet, quản lý khóa bằng KMS/HSM, gom nhiều hash vào Merkle root để giảm gas, và lưu evidence (ảnh, log) trên IPFS kèm CID.

---

## 3. Giới hạn của IOES (4 điểm, có số liệu)

### L1. Dữ liệu YOLO nhỏ sau khi loại trùng

`yolo_exam_cheating` có **656 ảnh thô** nhưng **586 ảnh trùng MD5**, 1 ảnh thiếu nhãn và 2 nhãn mồ côi; sau dedup và chia stratified 80/20 chỉ còn **69 ảnh duy nhất** (56 train / 13 val). Nhãn gốc phần lớn là single-class. Hệ quả: YOLOv8n đạt **mAP@50 = 0,2929**, mAP@50-95 = 0,1165, Precision/Recall = 0,4123/0,2040. Đây là giới hạn dữ liệu, không phải lỗi runtime; F1 theo class: leaning 0,6509, using mobile 0,4405, còn looking around và sharing answers bằng 0 vì gần như không có mẫu dương.

![Đường cong huấn luyện YOLO](../06_Datasets_and_Benchmarks/charts/07_yolo_training_curves.png)

![Confusion matrix và PR YOLO](../06_Datasets_and_Benchmarks/charts/08_yolo_confusion_matrix_pr.png)

**Không được nói:** "YOLO hoạt động tốt trên mọi hành vi". **Có thể nói:** pipeline tích hợp và chạy thật; độ chính xác phát hiện bị giới hạn bởi dữ liệu.

### L2. Eye tracking trong phòng lab còn yếu

AUC tốt nhất **0,5811** (GroupKFold theo thí sinh) so với baseline **0,5182** chỉ nhỉnh hơn ngẫu nhiên. 150 CSV ban đầu, 145 file hợp lệ, 14.349 window; dữ liệu thu trong điều kiện lab với thiết bị Tobii, chưa kiểm chứng trên webcam phổ thông. Không thể kết luận gian lận chỉ từ gaze; kiến trúc phải dùng đa tín hiệu (head pose + gaze + màn hình + debounce).

### L3. Gas và triển khai chain thật chưa được đo

Toàn bộ thử nghiệm blockchain chạy trên **Ganache cục bộ** (`:7545`), nơi gas gần như không có chi phí kinh tế. Đồ án **chưa đo gas** khi triển khai lên **Polygon/Mainnet**, chưa có benchmark chi phí giao dịch, chưa có quy trình quản lý khóa và RPC cho môi trường thật. Vì vậy không có bất kỳ con số chi phí nào được nêu trong tài liệu này. Việc chuyển chain cần: deploy lại `ExamRecord.sol`, cấu hình RPC/chain ID, quản lý khóa, đo gas cho `startExamSession`/`completeExamSession`, và tính toán chi phí neo hash theo lô.

### L4. Latency drift của analytics-service trong soak test

Trong Phase 7, Soak 30 VU trong 300 giây: `login` và `exams` giữ **0% lỗi**, RPS ổn định 30; nhưng `answer_overlap` có **P95 ≈ 15.030 ms** và **100% timeout** ở các mẫu cuối, dù ở Step 10 VU API này từng trả 200 với P95 318,92 ms. Đây là tín hiệu latency drift/connection-pool stress dưới tải liên tục 5 phút. Hướng khắc phục đã xác định: **caching kết quả answer-overlap** và **xử lý bất đồng bộ (async job + trả kết quả)** cho analytics-service, sau đó chạy lại soak để chứng minh drift biến mất. Chưa có bằng chứng memory leak ở gateway/identity (0% lỗi, RPS ổn định); RAM host giảm còn ~1,0–1,4 GB available ở 100 VU nhưng hồi phục và không OOM.

![Step load 6 API](../06_Datasets_and_Benchmarks/charts/13_step_load_6apis_p95_rps.png)

![Hồi phục sau spike](../06_Datasets_and_Benchmarks/charts/14_spike_test_recovery.png)

---

## 4. Kết luận

IOES không vượt các sản phẩm thương mại về quy mô vận hành hay chứng nhận, nhưng có ba điểm khác biệt được chứng minh bằng artifact: (1) minh bạch thuật toán và dữ liệu đánh giá, kể cả kết quả yếu; (2) phát hiện thông đồng theo năng lực thí sinh với P@12 = 1,0 trên bộ có nhãn; (3) đối soát toàn vẹn kết quả bằng blockchain end-to-end trên môi trường phát triển. Bốn giới hạn L1–L4 là chương trình nghị sự cho giai đoạn tiếp theo, không bị che giấu.

---

## 5. Tài liệu tham khảo

- Anderson, L. W., & Krathwohl, D. R. (2001). *A Taxonomy for Learning, Teaching, and Assessing: A Revision of Bloom's Taxonomy of Educational Objectives*. Longman.
- Blondel, V. D., Guillaume, J.-L., Lambiotte, R., & Lefebvre, E. (2008). Fast unfolding of communities in large networks. *Journal of Statistical Mechanics: Theory and Experiment*, 2008(10), P10008.
- Buterin, V. (2014). *Ethereum White Paper: A Next-Generation Smart Contract and Decentralized Application Platform*.
- Kartynnik, Y., Ablavatski, A., Grishchenko, I., & Grundmann, M. (2019). Real-time facial surface geometry from monocular video on mobile GPUs. *arXiv:1907.06724*.
- Ke, G., Meng, Q., Finley, T., Wang, T., Chen, W., Ma, W., Ye, Q., & Liu, T.-Y. (2017). LightGBM: A highly efficient gradient boosting decision tree. *Advances in Neural Information Processing Systems*, 30.
- Lepetit, V., Moreno-Noguer, F., & Fua, P. (2009). EPnP: An accurate O(n) solution to the PnP problem. *International Journal of Computer Vision*, 81(2), 155–166.
- Li, Zhang, Huang, Xian, Li, & Lee (2024). HPE-360: A large-scale dataset for 360° head pose estimation. *arXiv:2402.18320*. (Tên tác giả và năm theo metadata ghi trong [DATASET_DESCRIPTIONS.md](../06_Datasets_and_Benchmarks/DATASET_DESCRIPTIONS.md).)
- Pedregosa, F., et al. (2011). Scikit-learn: Machine learning in Python. *Journal of Machine Learning Research*, 12, 2825–2830.
- Ultralytics (2023). *YOLOv8 Documentation*. https://docs.ultralytics.com

Tài liệu nội bộ được trích dẫn trong bài: [POC.md](../04_POC_Proof_of_Concept/POC.md), [STD.md](../05_STD_Testing/STD.md), [PHASE5_TRAINING_SUMMARY.md](../06_Datasets_and_Benchmarks/PHASE5_TRAINING_SUMMARY.md), [PHASE7_LOAD_SPIKE_SOAK_REPORT.md](../05_STD_Testing/performance_load/PHASE7_LOAD_SPIKE_SOAK_REPORT.md), [BUG_TRACKING_LOG.md](../09_Bug_Log_and_Improvements/BUG_TRACKING_LOG.md).
