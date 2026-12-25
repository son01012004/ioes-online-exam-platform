# Chương 3 — Xây dựng hệ thống, thực nghiệm dữ liệu và đánh giá

## 3.1. Môi trường thực nghiệm và cài đặt hệ thống

### 3.1.1. Cấu hình phần cứng, phần mềm và khả năng tái tạo

Thực nghiệm chạy trên máy Linux x86_64 với 12 luồng CPU, RAM 14 GB và card NVIDIA GeForce GTX 1650 4 GB. Môi trường Python dùng Python 3.11.16 với torch 2.15.0+cu132, torchvision 0.29.2+cu132, Ultralytics 8.4.218 [7], MediaPipe 0.10.21 [9], OpenCV 4.11.0, scikit-learn 1.9.1 và NumPy 1.26.4. Gói protobuf được cố định ở phiên bản 4.25.8 để MediaPipe vận hành ổn định; LightGBM không được cài, nên thí nghiệm eye tracking dùng `HistGradientBoostingClassifier` như phương án thay thế được phép. Do giới hạn RAM khả dụng khoảng 1,9 GB trong lúc huấn luyện, các tác vụ nặng được chạy tuần tự, không chạy đồng thời với Playwright hay kiểm thử tải.

Seed 42 được dùng thống nhất cho chia tập, augmentation, huấn luyện, bootstrap và phân cụm đồ thị. Cấu hình này giúp tái tạo số liệu bằng các script trong `Code-spark/scripts/phase5/`. Trọng số mô hình không được commit; bản thảo chỉ ghi nhận kết quả, đường dẫn tái tạo và checksum trong artifact gốc.

### 3.1.2. Tích hợp các phân hệ chính và cơ chế nạp model linh hoạt

Frontend React/Vite gọi gateway Spring Boot, gateway chuyển tiếp đến các dịch vụ nghiệp vụ và dịch vụ AI. Java Spring Boot đảm nhiệm Identity, Course, Exam, Analytics, Profile và Notification; Node.js/Express đảm nhiệm Online Exam và Proctoring; Python FastAPI thực hiện suy luận. PostgreSQL lưu dữ liệu `exam_db`, Redis và Kafka hỗ trợ bộ nhớ đệm và sự kiện, còn Ganache chạy hợp đồng `ExamRecord.sol`.

Cơ chế nạp trọng số được thiết kế theo nguyên tắc "tùy chọn có kiểm soát". Biến `YOLO_CUSTOM_WEIGHTS` được đọc bởi `yoloModelConfig.js`; nếu tệp tồn tại, `ai.service.js` gửi trường `yoloWeights` kèm frame tới AI service, ngược lại hệ thống dùng `yolov8n.pt` nền và trả lý do `weights_not_found` trong response. Phía Python, `model_wrappers.resolve_weights(custom_path, base_path)` chỉ bật trọng số tùy chỉnh khi `Path(custom_path).is_file()` đúng; `main.py` cũng chấp nhận `AI_YOLO_WEIGHTS` lúc khởi động. Với bộ phân loại, `TorchBehaviorClassifier` tự nhận backbone từ tiền tố khóa: `classifier.*` tương ứng MobileNetV3-Small, ngược lại là ResNet18; nhãn được đọc từ `ckpt["classes"]`. Khi thiếu trọng số, wrapper trả nhãn `normal act` với confidence 0,0 thay vì làm gián đoạn phiên thi. Cơ chế fallback này giúp hệ thống vận hành ổn định ngay cả khi artifact huấn luyện chưa được triển khai.

## 3.2. Dữ liệu và quy trình huấn luyện mô hình AI

### 3.2.1. Tổng quan chọn lọc sáu bộ dataset

Sáu bộ dữ liệu có tổng quy mô 143.691 tệp và 2.461,18 MB (~2,46 GB). Bảng 3.1 chỉ giữ thông tin phục vụ giải thích kết quả; danh sách tệp và metadata đầy đủ nằm trong `DATASET_DESCRIPTIONS.md`.

**Bảng 3.1. Sáu bộ dữ liệu dùng trong thực nghiệm**

| Dataset | Quy mô | Vai trò trong đề tài |
|---|---:|---|
| `hpe_360` | 140.156 tệp / 1.944,69 MB | Đánh giá MediaPipe FaceMesh + `solvePnP` theo ba dải góc; lấy mẫu 4.002 ảnh |
| `eye_tracking_exam` | 150 CSV / 430,66 MB | Phân loại cheating/non-cheating từ 18 đặc trưng gaze; 145 tệp hợp lệ |
| `exam_cheating_dataset` | 2.058 tệp / 57,83 MB | Huấn luyện bộ phân loại hành vi năm lớp |
| `yolo_exam_cheating` | 1.314 tệp / 26,55 MB | Huấn luyện YOLOv8n bốn lớp hành vi thi |
| `mcq_collusion` | 3 CSV / 0,07 MB | 600 Thí sinh × 60 câu, 12 cặp gian lận có nhãn |
| `cheating_networks` | 10 tệp / 1,38 MB | 200 node và các cạnh quan hệ gian lận cho phân tích mạng lưới |

[CHÈN HÌNH 3.1: Phân bố số tệp và dung lượng của sáu bộ dataset — File: images/3_1.png]

`hpe_360` chiếm gần như toàn bộ dung lượng, trong khi năm bộ còn lại nhỏ và có thể xử lý trực tiếp. Sự chênh lệch này giải thích vì sao hệ thống chỉ lấy mẫu stratified từ HPE-360 và stream từng ảnh thay vì nạp toàn bộ vào RAM. Nguồn HPE-360 [11] là phiên bản méo fisheye của ba bộ BIWI, 300W-LP và AFLW2000 do Li và cộng sự xây dựng.

### 3.2.2. Tiền xử lý và chống rò rỉ dữ liệu

Quy trình dùng chung gồm nguồn dữ liệu, chuẩn hóa cấu trúc, làm sạch và loại trùng MD5, chia tập có kiểm soát, augmentation có điều kiện, huấn luyện rồi nạp trọng số vào IOES. Với YOLO, 656 ảnh thô còn 69 ảnh duy nhất sau khi loại 586 ảnh trùng MD5, một ảnh thiếu nhãn và hai nhãn mồ côi; tập cuối gồm 56 ảnh huấn luyện và 13 ảnh kiểm tra theo stratified 80/20. Với bộ phân loại hành vi, 1.562 ảnh có nhãn bị loại 11 ảnh trùng, sau đó chia stratified 80/10/10 thành 1.239/154/158 ảnh; 496 ảnh test không nhãn chỉ được báo cáo số lượng và không dùng để tính metric.

Eye tracking gồm 150 CSV nhưng chỉ 145 tệp có dữ liệu gaze hợp lệ, tạo 14.349 cửa sổ 45 dòng với 18 đặc trưng. Dữ liệu được chia bằng `GroupKFold(5)` theo tên tệp/Thí sinh, không chia ngẫu nhiên theo dòng; nhờ đó cùng một Thí sinh không xuất hiện đồng thời ở tập huấn luyện và kiểm tra. Đối với collusion, 179.700 cặp được chấm điểm và khoảng tin cậy 95% được ước lượng bằng 1.000 lần bootstrap, mỗi lần 2.000 cặp. Augmentation bị tắt cho YOLO vì tập sau dedup quá nhỏ; bộ phân loại dùng resize 224×224, chuẩn hóa ImageNet và biến đổi nhẹ.

### 3.2.3. Kết quả huấn luyện và đánh giá

**YOLOv8n — tín hiệu phụ trợ.** Mô hình huấn luyện 50 epoch, batch 8, kích thước 640, patience 15 và CUDA. Kết quả cuối đạt mAP@50 = 0,2929, mAP@50-95 = 0,1165, Precision 0,4123 và Recall 0,2040. F1 theo lớp là leaning to copy 0,6509, using mobile 0,4405, còn looking around và sharing answers bằng 0 do gần như không có mẫu dương. Độ trễ đo được là 20,09 ms/frame trên GPU và 55,2 ms/frame trên CPU. Con số mAP thấp phản ánh giới hạn dữ liệu sau khi loại trùng, không phải lỗi runtime; YOLOv8n được dùng như một tín hiệu phụ trợ, không phải căn cứ độc lập để kết luận vi phạm.

[CHÈN HÌNH 3.2: Đường cong loss và mAP của YOLOv8n trong 50 epoch — File: images/3_2.png]

[CHÈN HÌNH 3.3: Ma trận nhầm lẫn và đường cong Precision–Recall của YOLOv8n — File: images/3_3.png]

**ResNet18 và MobileNetV3-Small.** Bảng 3.2 so sánh hai backbone trên cùng tập kiểm tra 158 ảnh. MobileNetV3-Small [20] được chọn làm phương án nhẹ nhờ kiến trúc tìm kiếm theo phần cứng di động, còn ResNet18 [8] đạt macro-F1 0,8818 và accuracy 0,9747, cao hơn MobileNetV3-Small nhưng độ trễ CPU lớn hơn đáng kể. Đây là đánh đổi giữa chất lượng và tốc độ trong pipeline realtime.

**Bảng 3.2. So sánh bộ phân loại hành vi**

| Backbone | Val macro-F1 | Test accuracy | Test macro-F1 | Độ trễ CPU | Độ trễ GPU |
|---|---:|---:|---:|---:|---:|
| MobileNetV3-Small | 0,5888 | 0,9684 | 0,7854 | 6,76 ms | 6,43 ms |
| ResNet18 | 0,7772 | 0,9747 | 0,8818 | 30,67 ms | 31,53 ms |

[CHÈN HÌNH 3.4: So sánh hiệu năng và độ trễ của hai backbone phân loại — File: images/3_4.png]

**MediaPipe HPE.** Trên 4.002 ảnh lấy mẫu stratified, tỷ lệ phát hiện mặt tổng là 82,26% và MAE yaw tổng là 10,75°. Tỷ lệ phát hiện giảm từ 92,20% ở dải 0–15° xuống 89,51% ở 15–30° và còn 65,07% ở dải lớn hơn 30°. Kết quả này là bằng chứng thực nghiệm cho việc đặt ngưỡng 30°/25°/25° và dùng `TemporalDebouncer`; đồng thời là một giới hạn cần công bố rõ ràng.

[CHÈN HÌNH 3.5: MAE và tỷ lệ phát hiện mặt theo dải góc trên HPE-360 — File: images/3_5.png]

**Eye tracking theo GroupKFold — thực nghiệm đối chứng.** Thuật toán tương đương LightGBM [18] là `HistGradientBoostingClassifier` trong scikit-learn [17], đạt ROC-AUC 0,5811 ± 0,0341, cao hơn baseline đặc trưng đơn giản 0,5182 nhưng vẫn khiêm tốn. Logistic Regression gần như không phân loại được (AUC 0,4989), trong khi Random Forest đạt 0,5672. Dữ liệu gaze được thu với thiết bị Tobii trong phòng lab, khác với webcam phổ thông dùng trong IOES; sự khác biệt thiết bị và điều kiện thu là một giải thích có căn cứ cho kết quả thấp, dù chưa được đo trực tiếp. Vì vậy gaze được định vị là tín hiệu phụ trợ/thực nghiệm đối chứng, không phải căn cứ duy nhất để kết luận gian lận.

[CHÈN HÌNH 3.6: ROC năm fold GroupKFold và độ quan trọng đặc trưng eye tracking — File: images/3_6.png]

**TemporalDebouncer.** Phép thử replay 36 episode ở 5 fps cho thấy số cảnh báo giả giảm từ 87 xuống 0, tương ứng giảm 100%, trong khi vẫn giữ lại 12 episode sự kiện thật. Đây là kết quả có ý nghĩa thực tiễn lớn nhất trong pipeline giám sát: lọc ngắn các dao động không đủ dài mà không làm mất hành vi vi phạm đã gán nhãn.

[CHÈN HÌNH 3.7: Ablation TemporalDebouncer trước và sau lọc thời gian — File: images/3_7.png]

**Collusion Detection và Cheating Networks.** Bộ `mcq_collusion` gồm 600 Thí sinh × 60 câu hỏi với 12 cặp gian lận được cấy sẵn, tức là dữ liệu mô phỏng có nhãn do thiết kế, không phải mẫu kỳ thi thực tế ngẫu nhiên. Vì vậy ROC-AUC 0,9909 chứng minh thuật toán hoạt động đúng trong điều kiện kiểm soát, chưa đủ để khái quát hóa cho mọi kỳ thi thật.

Cần phân biệt hai bộ số Precision@12. Đánh giá bootstrap đầy đủ chấm 179.700 cặp và lấy 1.000 mẫu bootstrap 2.000 cặp cho kết quả P@12 = 0,1667; benchmark rút gọn dùng tập nhỏ hơn và trả về đúng 12 cặp cho kết quả P@12 = 0,75 (9/12). Hai con số đến từ hai cấu hình lấy mẫu và hai định nghĩa tập truy xuất khác nhau, không được gộp chung. Bản thảo chọn bộ bootstrap đầy đủ làm kết quả chính vì nó dùng toàn ma trận đáp án và có khoảng tin cậy; P@12 = 0,75 chỉ được giữ lại để đối chiếu với artifact benchmark rút gọn. Trên 179.700 cặp chỉ có 12 cặp gian lận thật, tương đương khoảng 0,0067%, nên ngưỡng top-12 là một phép truy xuất cực hẹp. Dù ROC-AUC đạt 0,9909, P@12 = 0,1667 vẫn cao hơn chọn ngẫu nhiên hàng nghìn lần và gấp đôi Exact-Match (0,0833), phản ánh đúng độ khó của bài toán trong bộ dữ liệu có nhãn rất hiếm này.

Trên bộ dữ liệu có nhãn, Ability-Conditioned Wrong-Answer Z-score [16] đạt ROC-AUC 0,9909 với CI 95% [0,9225–1,0000], cao hơn Exact-Match 0,9816, Jaccard 0,9817 và Cosine 0,9791. P@12 của Z-score trong đánh giá bootstrap đầy đủ là 0,1667 so với 0,0833 của Exact-Match. Bổ sung phân tích mạng lưới bằng Louvain [2] và PageRank [3] cho thấy modularity 0,7667 cho 200 node và 102 cạnh; một số bảng tổng hợp ghi 0,7628 theo lượt lấy mẫu bootstrap khác, được giữ lại như một sai biệt phương pháp đã biết. Cả hai giá trị đều cho thấy cấu trúc cộng đồng rõ rệt.

[CHÈN HÌNH 3.8: So sánh bốn phương pháp collusion và khoảng tin cậy bootstrap — File: images/3_8.png]

[CHÈN HÌNH 3.9: Mạng lưới gian lận 200 node với phân cộng đồng Louvain — File: images/3_9.png]

## 3.3. Kiểm thử phần mềm, bảo mật và hiệu năng

### 3.3.1. Chiến lược và tổng hợp kết quả 474/474 ca

Chiến lược kiểm thử gồm bốn tầng: white-box cho logic backend, AI và frontend; black-box API/RBAC; bảo mật JWT/OWASP; và E2E theo bốn tác nhân. Mỗi ca có mã định danh duy nhất và được liên kết ngược với yêu cầu FR/NFR. Toàn bộ 474 ca đều đạt, không có ca fail hay skip; bảng 3.3 là tổng hợp thay vì sao chép 474 dòng case-level. Tổng số 474 ca là kết quả tổng hợp từ Phase 6 trong `STD.md` (không phải một lệnh đơn lẻ). Bảng 3.3 ghi 110 ca pytest và 66 ca Vitest theo các case ID đã đăng ký ở Phase 6; trong khi đó lệnh chạy lại sau freeze thu thập toàn bộ test hiện có trong repository: `pytest tests ../../../../scripts/tests` cho 148 ca (18 ca AI service cộng 130 ca script, trong đó `test_phase6_white_box_extended.py` có 110 ca parameterized) và Vitest cho 96 ca (66 ca Phase 6 cộng 30 ca bổ sung ở các file như `ExamStartConsent`, `AnswerOverlapPanel`, `useAdminWarningBanner`, `screenShareManager`). Như vậy 148/96 không mâu thuẫn với 110/66: con số trước là số test được collector chạy ở thời điểm sau freeze, còn con số sau là số case ID Phase 6 được ghi nhận trong ma trận 474 ca. Sau khi đóng băng mã nguồn (`v1.0-freeze`, ngày 20/12/2026), hệ thống đã chạy lại tự động 244 ca (148 pytest + 96 vitest) cùng unit test Java analytics — đều đạt — và ghi nhận kết quả chạy lại `smoke-regression.sh` (26/26) / `verify-fixes.sh` (18/18) tại `POST_FREEZE_VERIFICATION.md`. Sau đợt vá bảo mật `v1.2-secfix` (`bb045c2`, 25/12/2026), các suite được chạy lại tuần tự: 148 pytest, 96 vitest, 4 test Java analytics, 1 test Java discovery-service, 18 verify-fixes và 26 smoke-regression, tổng cộng 293 ca đạt, 0 ca fail. Lượt smoke cuối đạt 26/26 sau khi xóa instance Eureka cũ của proctoring-service; hai lượt đầu ghi 24/26 và 25/26 do lỗi trạng thái discovery của môi trường chạy lẫn host và Docker, không phải regression của bản vá. Script `cleanup_expired_media.py --dry-run` trả `ROWS=0`; RAM khả dụng giảm từ 7,9 GiB xuống 4,6 GiB trong suốt lượt chạy.

**Bảng 3.3. Tổng hợp kiểm thử Phase 6**

| Tầng kiểm thử | Số ca | PASS | Phạm vi chính |
|---|---:|---:|---|
| White-box | 210 | 210 | 110 pytest AI, 66 Vitest frontend, 34 node backend |
| API/RBAC black-box | 134 | 134 | Endpoint, phân quyền 4 tác nhân, xử lý lỗi 400/401/403/404 |
| Bảo mật | 43 | 43 | SQLi, XSS, path traversal, IDOR và JWT tấn công |
| E2E | 87 | 87 | Luồng bốn tác nhân, snapshot 1440×900, luồng blockchain |
| **Tổng** | **474** | **474** | **0 FAIL, 0 SKIP** |

Ngoài ra, smoke regression giữ 26/26 và verify-fixes giữ 18/18 sau các lần sửa lỗi. Việc duy trì ba bộ kiểm thử này giúp khẳng định các cải tiến không làm hỏng luồng đã nghiệm thu trước đó.

### 3.3.2. Kiểm thử bảo mật JWT/OWASP và tamper-proof blockchain

Bộ tám ca JWT gốc đều PASS. Các ca J1–J4 chứng minh hệ thống trả 401 cho token thiếu header, sai chữ ký, payload đổi vai trò nhưng không ký lại và thuật toán `alg=none`. J5a và J5b xác nhận Thí sinh không gọi được API analytics và API users, trả 403; J7 là ca đối chứng với token ADMIN hợp lệ trả 200. Bộ mở rộng 43 ca bổ sung SQLi trên login và tìm kiếm, XSS reflected, path traversal qua tham số tệp, IDOR giữa các Thí sinh và sáu biến thể JWT, tất cả đều PASS. Việc lựa chọn các nhóm ca này bám theo phân loại rủi ro OWASP Top 10 [21] và quy trình kiểm thử web của OWASP Web Security Testing Guide [22].

Kịch bản tamper-proof chuẩn dùng điểm gốc 60, sửa thành 100 rồi khôi phục 60. Ở ba trạng thái, API đối soát trả `verified=true → false → true`: trạng thái giả mạo làm lệch hash keccak on-chain và SHA-256 off-chain. Artifact J6 thực thi chiều ngược 100 → 60 → 100 do submission có sẵn điểm 100; cơ chế phát hiện là như nhau. Thiết kế này bảo đảm thay đổi trực tiếp vào `quiz_submissions.score` không làm bằng chứng blockchain trở nên hợp lệ.

**Quét DevSecOps cục bộ (Gitleaks & Trivy, 25/12/2026).** Ngoài kiểm thử hành vi ở trên, hệ thống được quét tĩnh ở mức chuỗi cung ứng và cấu hình (chi tiết trong `05_STD_Testing/DEVSECOPS_SCAN_SUMMARY.md`):

**Bảng 3.3b. Kết quả quét bảo mật chuỗi cung ứng (25/12/2026)**

| Công cụ/phạm vi | CRITICAL | HIGH | Ghi chú |
|---|---|---|---|
| Gitleaks trên `Code-spark/` (~61 MB) | — | 30 finding/16 file (`generic-api-key` 28, `gcp-api-key` 2) | 29/30 ở file `.env` cục bộ (không được Git theo dõi, đã chặn `.gitignore`) — key thử nghiệm cục bộ; 1 finding còn lại là ví dụ placeholder trong `online_exam_service/README.md`. **0 secret thật trong mã nguồn đã commit (quét thư mục làm việc, chưa quét lịch sử commit).** |
| Trivy `code-spark/eureka-server:local` | 16 → **4** | 56 → **12** | Trước vá (`45acc57`): OS 6 HIGH; Java jar 16 CRITICAL + 45 HIGH; pebble 5 HIGH. Sau vá `v1.2-secfix` (Spring Boot 3.3.0→3.3.11, jackson 2.18.11, tomcat 10.1.62, bcprov 1.85, freemarker 2.3.35, guava 33.7.2-jre, xstream 1.4.21, micrometer 1.15.12, `apt-get upgrade`): OS 0; Java jar 4 CRITICAL + 7 HIGH; pebble 5 HIGH. Phần còn lại chỉ có bản vá ở Spring Boot 3.5/4.0 hoặc Spring Framework 7 (ngoài phạm vi không đổi major), `CVE-2026-59414` chưa có `FixedVersion`, pebble thuộc toolchain base image |
| Trivy `node:22-alpine` / `code-spark/online-exam-service:local` | 1 → **0** | 39 → **0** | Trước vá: stock `node:22-alpine` 3 HIGH OS (`busybox` r9) + bundled npm 36 HIGH/1 CRITICAL. Sau vá: tag stock vẫn 1/39 (upstream chưa có tag mới hơn), nhưng image `online-exam-service:local` build multi-stage từ `node:22-alpine` + `apk upgrade` (BusyBox r13) + `overrides` (`brace-expansion` 1.1.20, `cross-spawn` 7.1.2…), gỡ bundled npm ở runtime đạt **0 CRITICAL/0 HIGH** |

Quét `trivy fs` trên POM Java chưa hoàn tất do Maven Central trả 429 khi suy luận dependency, nên số liệu trên lấy từ image đã build — là ảnh chụp tại thời điểm chạy DB Trivy 25/12/2026. Đây là bước quét bảo mật chuỗi cung ứng và cấu hình ở mức cục bộ; việc tích hợp DevSecOps CI/CD tự động đầy đủ (SAST/DAST trên pipeline và quản lý khóa ví bằng KMS/HSM) nằm trong Hướng phát triển.

### 3.3.3. Kiểm thử chịu tải Step, Spike, Soak và RCA analytics-service

Ba kịch bản chạy tuần tự Step → nghỉ 15 giây → Spike → nghỉ 15 giây → Soak 5 phút, không chạy đồng thời cùng Playwright hoặc huấn luyện. Tổng mẫu ghi nhận là 73.188 cho Step, 3.490 cho Spike và 1.770 cho Soak.

Step tăng từ 10 lên 100 VU trên sáu API. P95 tổng tăng từ 83,3 ms ở 10 VU lên 1.170,4 ms ở 100 VU. Ở 10 VU, `answer_overlap` trả 200 với P95 318,92 ms (445/445 mẫu); dữ liệu thô `phase7_step_samples.csv` cho thấy timeout 15 giây bắt đầu từ 30 VU, với 29/30 mẫu status `0` và một mẫu 200, rồi timeout 100% ở 50, 75 và 100 VU. `login` và `exams` vẫn giữ 0% lỗi. Một số phản hồi 409 của `exam_start` là chặn nghiệp vụ đúng khi Thí sinh đã có submission hoạt động; các ca 500 của `submission` trong harness là do seed thiếu trạng thái hợp lệ, đã được xác nhận trả 200 khi seed đúng qua `POST /quizzes/:id/start`, nên không được tính là regression API.

[CHÈN HÌNH 3.10: Step load sáu API theo P95 và RPS — File: images/3_10.png]

Spike tăng đột ngột từ 5 lên 80 VU rồi trở lại 5 VU. P95 trước spike là 79,45 ms, trong spike là 752,73 ms và sau spike là 76,36 ms, tức hệ thống hồi phục về mức nền và không có lỗi ở giai đoạn spike chính.

[CHÈN HÌNH 3.11: Hành vi hồi phục sau spike 5→80→5 VU — File: images/3_11.png]

Soak chạy 30 VU trong 300 giây. Ở lần đo trước tối ưu, `exams` và `login` giữ 0% lỗi với P95 lần lượt 77,42 ms và 323,15 ms, RPS ổn định ở 30. Ngược lại, `answer_overlap` có P95 15.030,11 ms và toàn bộ 600 mẫu bị timeout, không phải chỉ các mẫu cuối. Đây nhiều khả năng là latency drift hoặc căng connection-pool (giả thuyết chưa được đo trực tiếp qua DB connection/thread pool) trong analytics-service khi chịu tải liên tục, không phải bằng chứng rò rỉ bộ nhớ ở gateway hay identity. RAM host giảm còn khoảng 1,0–1,4 GB available ở 100 VU nhưng hồi phục sau mỗi phase và không xảy ra OOM.

Phase 6 và Phase 7 dùng cùng endpoint `answer-overlap` nhưng khác harness: Phase 6 đo 30 giây/API ở 10/30/50 VU không gửi `limit`, còn Phase 7 đo 10 giây/API ở Step 10–100 VU và Soak 30 VU/300 giây với `limit=20` sau seed 30.000 submission; `minShared` không xuất hiện ở cả hai. Raw Phase 7 cho thấy `answer-overlap` bắt đầu timeout 15 giây từ 30 VU trở lên (29/30 mẫu ở 30 VU và 100% ở 50/75/100 VU), nhiều khả năng do latency drift hoặc căng connection-pool của analytics-service dưới tải liên tục, chưa được đo trực tiếp qua DB connection/thread pool.

Phase 9 cài bộ nhớ đệm trong bộ nhớ với TTL 60 giây và tối đa 64 khóa cho `GET /analytics/answer-overlap`; khóa gồm `examId`, `minShared` và `limit`, header `X-Cache` xác nhận MISS ở lần đầu và HIT ở các lần sau. Bản kiểm chứng Docker tiếp theo bổ sung tầng Redis tùy chọn ở phía trước cache in-memory: khóa `analytics:answer_overlap:{examId}:{minShared}:{limit}`, TTL 60 giây. Trên stack Docker, lần đầu trả MISS sau 336,9 ms, lần hai trả HIT sau 16,8 ms và khóa Redis có TTL 60 giây; khi dừng Redis, API vẫn trả 200 và tiếp tục MISS → HIT nhờ cache in-memory 64 khóa/TTL 60 giây. `suspicionScore`, RBAC và định dạng JSON không thay đổi. Soak 30 VU × 300 giây được chạy lại và kết quả được tóm tắt trong bảng 3.4.

**Bảng 3.4. Soak 30 VU × 5 phút trước và sau tối ưu cache `answer-overlap`**

| Trạng thái | Error rate | P50 | P95 | P99 | RPS |
|---|---:|---:|---:|---:|---:|
| Trước cache (Phase 7) | 100% | 15.020,16 ms | 15.030,11 ms | 15.037,60 ms | 30 |
| Sau cache TTL 60s (Phase 9, trước khi bổ sung tầng Redis) | 0% | 21,34 ms | 48,19 ms | 69,29 ms | 30 |

Sau tối ưu, `answer_overlap` không còn mẫu timeout; P95 giảm từ 15.030,11 ms xuống 48,19 ms (trước khi bổ sung tầng Redis) và thông lượng vẫn giữ 30 RPS. Logic `suspicionScore`, RBAC và định dạng phản hồi không thay đổi. Redis tầng trước đã giúp dùng chung cache trong một node Redis cục bộ và có fallback an toàn khi Redis tắt, nhưng hành vi của bộ nhớ đệm phân tán khi nhiều node analytics chạy phía sau cân bằng tải, cũng như chiến lược invalidation tập trung, vẫn chưa được thử nghiệm.

[CHÈN HÌNH 3.12: Soak 30 VU trong 5 phút và tài nguyên Docker — File: images/3_12.png]

### 3.3.4. Tổng hợp sáu lỗi tiêu biểu đã phát hiện và khắc phục

Bảng 3.5 tổng hợp sáu lỗi có ID rõ ràng trong nhật ký Phase 6. Tất cả đã chuyển sang trạng thái Fixed và được xác minh bằng ca hồi quy tương ứng; log trước/sau được lưu trong `09_Bug_Log_and_Improvements/`.

**Bảng 3.5. Sáu lỗi tiêu biểu và hướng khắc phục**

| ID | Mức | Module | Nguyên nhân gốc | Khắc phục và kiểm chứng |
|---|---|---|---|---|
| BUG-001 | Trung bình | `online_exam_service` | UUID sai hoặc không tồn tại bị catch chung thành 500 | Phân loại thành 400/404/500; API-BND-036..038 PASS |
| BUG-002 | Trung bình | `multisig-service` | Lỗi 403 từ Identity bị `asyncHandler` bọc thành 500 | Chuyển tiếp 403 thay vì ném lại; API-RBAC-049..052 PASS |
| BUG-003 | Cao | `copyright-service` | Route `/export` bị khớp nhầm với `/:id`, gây 500 và lộ stack | Đăng ký `/export` trước `/:id`, trả 400; SEC-024..032 PASS |
| BUG-004 | Cao | `proctoring-service` | Truy vấn DB với sessionId không phải UUID làm lỗi PostgreSQL lan thành 500 HTML | Kiểm tra regex UUID đầu middleware; SEC-035..037 PASS |
| BUG-005 | Cao | `identity-service` | Endpoint validate giả định filter đã chặn token xấu nên vẫn trả 200; thiếu header gây 500 | Tự validate token, sai/thiếu trả 401; SEC-038..043 PASS |
| BUG-006 | Thấp | Gateway/E2E infra | Tiến trình Node cũ giữ cổng 8082/3003, service mới không đăng ký Eureka | Dọn process theo cổng và đợi registry refresh; API-RBAC-037..040 PASS |

Sáu lỗi cho thấy hai lớp sự cố thường gặp: phân loại lỗi không đúng và quản lý vòng đời tiến trình trong môi trường thử nghiệm. Cả hai đều ảnh hưởng trực tiếp đến độ tin cậy của API, vì đề tài dành một mục riêng để báo cáo thay vì chỉ nêu số ca PASS.

## 3.4. Giao diện minh họa các chức năng chính

Phần này chọn lọc 10 ảnh đại diện cho đủ bốn tác nhân và luồng blockchain thay vì đưa toàn bộ 65 ảnh trong `07_Screenshots/`. Thứ tự hình đi theo chuỗi nghiệp vụ: quản trị, soạn đề, làm bài, giám sát, đối soát.

[CHÈN HÌNH 3.13: Trang dashboard của Quản trị viên — File: images/3_13.png]

[CHÈN HÌNH 3.14: Quản lý người dùng và vai trò của Quản trị viên — File: images/3_14.png]

[CHÈN HÌNH 3.15: Giao diện tạo đề thi của Giảng viên — File: images/3_15.png]

[CHÈN HÌNH 3.16: Kết quả phân tích trùng đáp án của Giảng viên — File: images/3_16.png]

[CHÈN HÌNH 3.17: Pre-check camera và chia sẻ màn hình của Thí sinh — File: images/3_17.png]

[CHÈN HÌNH 3.18: Giao diện làm bài và banner cảnh báo của Thí sinh — File: images/3_18.png]

[CHÈN HÌNH 3.19: Trang kết quả và đối soát của Thí sinh — File: images/3_19.png]

[CHÈN HÌNH 3.20: Danh sách phiên thi của Giám thị — File: images/3_20.png]

[CHÈN HÌNH 3.21: Chi tiết phiên với webcam, snapshot và log vi phạm — File: images/3_21.png]

[CHÈN HÌNH 3.22: Bảng điều khiển đối soát blockchain và tamper-proof — File: images/3_22.png]

## 3.5. Kết luận chương 3

Chương 3 đã kiểm chứng các thiết kế ở Chương 2 bằng thực nghiệm. Bên cạnh các chỉ số tích cực, kết quả Soak trước/sau cache cho thấy việc đo lại sau tối ưu là cần thiết: P95 của `answer_overlap` giảm từ 15.030,11 ms xuống 48,19 ms và error rate từ 100% xuống 0% mà thông lượng vẫn giữ 30 RPS. Việc tích hợp backend, frontend, AI và blockchain chạy được trên môi trường đã nêu; quy trình dữ liệu có loại trùng và chống rò rỉ; 474/474 ca kiểm thử đạt; JWT, RBAC và tamper-proof hoạt động đúng; Step và Spike cho thấy khả năng chịu tải và hồi phục, trong khi Soak xác định điểm nghẽn cụ thể của analytics-service đã được khắc phục bằng cache TTL 60 giây ở Phase 9. Bên cạnh kết quả mạnh ở ResNet18, debounce và collusion, chương đã ghi nhận trung thực bốn giới hạn đo được. Chương 4 sẽ tổng hợp những kết quả này thành đóng góp của đề tài, đồng thời biến các hạn chế thành hướng phát triển có căn cứ.
