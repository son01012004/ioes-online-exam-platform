# ĐỒ ÁN TỐT NGHIỆP — IOES: NỀN TẢNG THI TRỰC TUYẾN GIÁM SÁT BẰNG AI VÀ ĐỐI SOÁT BLOCKCHAIN

**Lớp:** D17CNPM4
**Khoa:** Điện toán và Công nghệ số năng lượng
**Chuyên ngành:** Công nghệ phần mềm
**Mã đề tài:** IOES-2026
**Baseline mã nguồn và tài liệu:** `6b7aa2c` (tag `v1.0-freeze`)
**Sinh viên:** Nguyễn Hoàng Sơn
**Mã sinh viên:** 22810310281
**Giảng viên hướng dẫn:** [Họ tên GVHD]
**Thời gian hoàn thành:** [Tháng]
**Bản thảo:** Đầy đủ nội dung 4 chương; chưa trình bày theo mẫu in của khoa.

## Lời cảm ơn

Em xin trân trọng cảm ơn [Họ tên GVHD] đã hướng dẫn đề tài, góp ý về phạm vi nghiên cứu, phương pháp thực nghiệm và cách trình bày kết quả. Em cũng cảm ơn Khoa Điện toán và Công nghệ số năng lượng đã tạo điều kiện về môi trường học tập và cơ sở vật chất trong suốt quá trình thực hiện đồ án.

Em cảm ơn các giảng viên và bạn bè cùng lớp D17CNPM4 đã trao đổi ý kiến, hỗ trợ kiểm tra giao diện và chia sẻ kinh nghiệm khi hệ thống gặp lỗi trong quá trình tích hợp. Cuối cùng, em cảm ơn gia đình đã động viên em hoàn thành bản thảo này.

Phần thân của bản thảo từ Chương 1 đến Chương 4 được viết theo văn phong học thuật khách quan, dùng các chủ ngữ “đề tài”, “hệ thống” và “nghiên cứu”; ngôi “em” chỉ xuất hiện trong mục Lời cảm ơn này.

## Tóm tắt

Đồ án xây dựng IOES (Online Examination System), nền tảng thi trực tuyến phục vụ bốn tác nhân người dùng: Quản trị viên, Giảng viên, Giám thị và Thí sinh. Hệ thống giải quyết ba vấn đề chính của thi trực tuyến: gian lận trong quá trình làm bài, sửa điểm sau khi nộp bài và thiếu bằng chứng có thể đối soát. IOES dùng kiến trúc microservices với Java Spring Boot, Node.js/Express, Python FastAPI, React/Vite, PostgreSQL, Redis, Apache Kafka và Ganache, triển khai schema `exam_db` gồm 38 bảng thật.

Phần giám sát kết hợp YOLOv8n [6], [7], ResNet18 [8], MediaPipe FaceMesh [9] với `solvePnP` [10], và `TemporalDebouncer`. Phát hiện thông đồng dùng Ability-Conditioned Wrong-Answer Z-score [16] và phân tích mạng lưới bằng Louvain [2]/PageRank [3]. Toàn vẹn kết quả được bảo đảm bằng SHA-256 ngoài chuỗi và `ExamRecord.sol` [4], [5] trên Ganache. Thực nghiệm trên sáu bộ dữ liệu cho kết quả tích cực ở phân loại hành vi (ResNet18 macro-F1 = 0,8818) và phát hiện thông đồng (ROC-AUC = 0,9909); đồng thời ghi nhận các giới hạn có đo lường: YOLOv8n mAP@50 = 0,2929, MediaPipe phát hiện mặt còn 65,07% ở góc lớn hơn 30°, Eye Tracking theo `GroupKFold` đạt ROC-AUC = 0,5811. Điểm nghẽn analytics-service trong Soak Test ban đầu (100% timeout, P95 = 15.030 ms) đã được khắc phục bằng bộ nhớ đệm TTL 60 giây: sau tối ưu, tỷ lệ lỗi bằng 0%, P95 = 48,19 ms và thông lượng giữ ổn định ở 30 RPS. Bộ kiểm thử gồm 474 ca, trong đó 474 ca đạt yêu cầu. Kết quả cho thấy mô hình đa tín hiệu và đối soát blockchain khả thi ở phạm vi thử nghiệm, nhưng cần mở rộng dữ liệu và kiểm chứng cấu hình phân tán trước khi triển khai quy mô lớn.

**Từ khóa:** thi trực tuyến; AI proctoring; head pose 3D; phát hiện thông đồng; blockchain; microservices; độ toàn vẹn dữ liệu.

## Abstract

IOES is an online examination platform serving four user actors: administrator, instructor, proctor, and student. It addresses cheating during examinations, post-submission grade manipulation, and the lack of verifiable evidence. The system combines Java Spring Boot, Node.js/Express, Python FastAPI, React/Vite, PostgreSQL, Redis, Apache Kafka, and Ganache microservices over a 38-table `exam_db` schema. AI proctoring integrates YOLOv8n, ResNet18, MediaPipe FaceMesh with `solvePnP`, and a `TemporalDebouncer`; collusion detection uses an ability-conditioned wrong-answer Z-score and graph analysis; result integrity uses off-chain SHA-256 hashes and the `ExamRecord.sol` smart contract. Experiments on six datasets report a ResNet18 macro-F1 of 0.8818 and a collusion ROC-AUC of 0.9909, while also identifying measured limitations: YOLOv8n mAP@50 of 0.2929, a 65.07% face-detection rate beyond 30 degrees, and an eye-tracking `GroupKFold` ROC-AUC of 0.5811. The initial analytics-service bottleneck in the soak test (100% timeouts, P95 = 15,030 ms) was resolved with a 60-second TTL cache: the post-optimization run recorded a 0% error rate, P95 = 48.19 ms, and a stable throughput of 30 RPS. All 474 test cases passed. The results support the feasibility of multi-signal monitoring and blockchain verification within the tested scope, subject to broader datasets and distributed-configuration validation.

**Keywords:** online examination; AI proctoring; 3D head pose; collusion detection; blockchain; microservices; data integrity.

## Quy trình thực hiện và phạm vi đóng góp cá nhân

Sinh viên trực tiếp thực hiện toàn bộ chuỗi công việc của đề tài. Đầu tiên, sinh viên khảo sát bài toán thi trực tuyến, xác định bốn tác nhân, viết 13 user stories, tổng hợp 15 yêu cầu chức năng và 8 yêu cầu phi chức năng, đồng thời thiết kế ma trận RBAC 4×14 và sơ đồ use case. Tiếp theo, sinh viên thiết kế kiến trúc microservices, các luồng nghiệp vụ trọng tâm, bốn Docker profiles và schema `exam_db` gồm 38 bảng, kèm các chỉ mục truy vấn nóng.

Về lập trình và tích hợp, sinh viên hiện thực hóa luồng thi từ tạo đề theo ma trận Bloom, trộn đề và lưu seed, pre-check camera/toàn màn hình, làm bài, nộp bài đến đối soát kết quả; kết nối frontend React/Vite, gateway Spring Boot, các dịch vụ Java/Node.js, dịch vụ AI FastAPI, PostgreSQL, Redis, Kafka và Ganache. Sinh viên trực tiếp tích hợp các mô hình YOLOv8n, ResNet18, MediaPipe FaceMesh/`solvePnP`, `TemporalDebouncer`, thuật toán Ability-Conditioned Wrong-Answer Z-score, phân tích mạng lưới Louvain/PageRank và hợp đồng `ExamRecord.sol`.

Về kiểm thử và thực nghiệm, sinh viên chuẩn bị sáu bộ dữ liệu, áp dụng loại trùng MD5 và chiến lược `GroupKFold(5)`, huấn luyện và đánh giá các mô hình, thiết kế 474 ca kiểm thử cùng các ca bảo mật JWT/OWASP và tamper-proof, thực hiện Step/Spike/Soak, phân tích nguyên nhân điểm nghẽn analytics-service và triển khai bộ nhớ đệm TTL 60 giây kèm đo lại Soak. Sinh viên cũng trực tiếp biên tập toàn bộ báo cáo, biểu đồ và bản thảo này. Các nội dung mang tính hỗ trợ trình bày hoặc gợi ý hướng phát triển được ghi nhận là tham khảo học thuật, không được tính là đóng góp riêng của sinh viên.

## Danh mục từ viết tắt

| Từ viết tắt | Diễn giải |
|---|---|
| AI | Artificial Intelligence — trí tuệ nhân tạo |
| API | Application Programming Interface |
| AUC | Area Under the Curve — diện tích dưới đường cong ROC |
| CI | Confidence Interval — khoảng tin cậy |
| ERD | Entity-Relationship Diagram — sơ đồ thực thể–liên kết |
| ETL | Extract, Transform, Load |
| FR/NFR | Functional Requirement / Non-functional Requirement |
| FPS | Frames Per Second — số khung hình mỗi giây |
| HPE | Head Pose Estimation — ước lượng tư thế đầu |
| JWT | JSON Web Token |
| mAP | mean Average Precision — độ chính xác trung bình |
| NFR | Non-functional Requirement — yêu cầu phi chức năng |
| OWASP | Open Web Application Security Project |
| P95/P99 | Phân vị thứ 95/99 của độ trễ |
| PK/FK | Primary Key / Foreign Key — khóa chính/khóa ngoại |
| RBAC | Role-Based Access Control — kiểm soát truy cập theo vai trò |
| RPS | Requests Per Second — số yêu cầu mỗi giây |
| ROC-AUC | Receiver Operating Characteristic — Area Under Curve |
| SHA-256 | Secure Hash Algorithm 256-bit |
| Soak Test | Kiểm thử tải liên tục kéo dài |
| SRS/SDD/STD | Software Requirements / Design / Test Document |
| Spike Test | Kiểm thử tăng tải đột ngột |
| Step Test | Kiểm thử tăng tải theo bậc |
| SUS | System Usability Scale — thang đo mức sử dụng được |
| VU | Virtual User — người dùng ảo |
| WS | WebSocket |

## Dàn ý tổng quát

**Chương 1 — Tổng quan về đề tài và cơ sở lý thuyết.** Trình bày bối cảnh thi trực tuyến, mục tiêu, đối tượng và phạm vi; so sánh IOES với Proctorio [12], Examity [13] và Safe Exam Browser [14] dựa trên mô tả công khai của nhà cung cấp; hệ thống hóa các hướng nghiên cứu nền gồm AI proctoring, head pose/eye tracking, phát hiện thông đồng và blockchain; làm rõ các công nghệ dùng trong hệ thống.

**Chương 2 — Phân tích yêu cầu và thiết kế hệ thống IOES.** Xác định bốn tác nhân, 13 user stories trọng tâm, 15 yêu cầu chức năng và 8 yêu cầu phi chức năng; mô hình hóa use case và ma trận RBAC 56 ô; thiết kế kiến trúc microservices, luồng nghiệp vụ, mô hình mối đe dọa của blockchain, triển khai Docker profiles, schema `exam_db` và ba thuật toán lõi.

**Chương 3 — Xây dựng hệ thống, thực nghiệm dữ liệu và đánh giá.** Mô tả môi trường thực nghiệm, tích hợp các phân hệ, quy trình dữ liệu và kết quả huấn luyện; báo cáo kiểm thử chức năng, bảo mật và hiệu năng bao gồm kết quả Soak sau cache TTL 60 giây; trình bày khung Mini Pilot và có chọn lọc giao diện của bốn tác nhân cùng luồng blockchain.

**Chương 4 — Kết luận và hướng phát triển.** Tổng hợp kết quả đạt được và đóng góp, nêu các hạn chế đã kiểm chứng bằng số liệu, đề xuất hướng phát triển, liệt kê tài liệu tham khảo theo định dạng IEEE và kết luận chung của toàn bản thảo.

Toàn bộ số liệu trong bản thảo được đối chiếu với artifact gốc trong `Code-spark/docs/report_pack/` tại baseline `6b7aa2c` (tag `v1.0-freeze`); chi tiết vận hành, log thô và danh sách ca kiểm thử đầy đủ được dẫn chiếu về kho tài liệu gốc thay vì sao chép vào thân bản thảo. Mã nguồn và phụ lục thực nghiệm lưu tại repository nội bộ dự án.