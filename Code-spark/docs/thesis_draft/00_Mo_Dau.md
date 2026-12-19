# ĐỒ ÁN TỐT NGHIỆP — IOES: NỀN TẢNG THI TRỰC TUYẾN GIÁM SÁT BẰNG AI VÀ ĐỐI SOÁT BLOCKCHAIN

**Mã đề tài:** IOES-2026  
**Baseline mã nguồn và tài liệu:** `fc0cd33`  
**Tác giả:** Nguyễn Hoàng Sơn  
**Mã sinh viên:** 22810310281  
**Chuyên ngành:** Công nghệ phần mềm  
**Bản thảo:** Đầy đủ nội dung 4 chương; chưa trình bày theo mẫu in của khoa.

## Tóm tắt

Đồ án xây dựng IOES (Online Examination System), nền tảng thi trực tuyến phục vụ bốn tác nhân người dùng: Quản trị viên, Giảng viên, Giám thị và Thí sinh. Hệ thống giải quyết ba vấn đề chính của thi trực tuyến: gian lận trong quá trình làm bài, sửa điểm sau khi nộp bài và thiếu bằng chứng có thể đối soát. IOES dùng kiến trúc microservices với Java Spring Boot, Node.js/Express, Python FastAPI, React/Vite, PostgreSQL, Redis, Apache Kafka và Ganache, triển khai schema `exam_db` gồm 38 bảng thật.

Phần giám sát kết hợp YOLOv8n, ResNet18, MediaPipe FaceMesh với `solvePnP`, và `TemporalDebouncer`. Phát hiện thông đồng dùng Ability-Conditioned Wrong-Answer Z-score và phân tích mạng lưới bằng Louvain/PageRank. Toàn vẹn kết quả được bảo đảm bằng SHA-256 ngoài chuỗi và `ExamRecord.sol` trên Ganache. Thực nghiệm trên sáu bộ dữ liệu cho kết quả tích cực ở phân loại hành vi (ResNet18 macro-F1 = 0,8818) và phát hiện thông đồng (ROC-AUC = 0,9909); đồng thời ghi nhận bốn hạn chế có đo lường: YOLOv8n mAP@50 = 0,2929, MediaPipe phát hiện mặt còn 65,07% ở góc lớn hơn 30°, Eye Tracking theo `GroupKFold` đạt ROC-AUC = 0,5811 và dịch vụ analytics xuất hiện trễ tăng dần cuối kiểm thử Soak 5 phút. Bộ kiểm thử gồm 474 ca, trong đó 474 ca đạt yêu cầu. Kết quả cho thấy mô hình đa tín hiệu và đối soát blockchain khả thi, nhưng cần mở rộng dữ liệu và tối ưu analytics trước khi triển khai quy mô lớn.

**Từ khóa:** thi trực tuyến; AI proctoring; head pose 3D; phát hiện thông đồng; blockchain; microservices; độ toàn vẹn dữ liệu.

## Abstract

IOES is an online examination platform serving four user actors: administrator, instructor, proctor, and student. It addresses cheating during examinations, post-submission grade manipulation, and the lack of verifiable evidence. The system combines Java Spring Boot, Node.js/Express, Python FastAPI, React/Vite, PostgreSQL, Redis, Apache Kafka, and Ganache microservices over a 38-table `exam_db` schema. AI proctoring integrates YOLOv8n, ResNet18, MediaPipe FaceMesh with `solvePnP`, and a `TemporalDebouncer`; collusion detection uses an ability-conditioned wrong-answer Z-score and graph analysis; result integrity uses off-chain SHA-256 hashes and the `ExamRecord.sol` smart contract. Experiments on six datasets report a ResNet18 macro-F1 of 0.8818 and a collusion ROC-AUC of 0.9909, while also identifying four measured limitations: YOLOv8n mAP@50 of 0.2929, a 65.07% face-detection rate beyond 30 degrees, an eye-tracking `GroupKFold` ROC-AUC of 0.5811, and latency drift in analytics after a five-minute soak test. All 474 test cases passed. The results support the feasibility of multi-signal monitoring and blockchain verification, subject to broader datasets and analytics optimization.

**Keywords:** online examination; AI proctoring; 3D head pose; collusion detection; blockchain; microservices; data integrity.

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
| VU | Virtual User — người dùng ảo |
| WS | WebSocket |

## Dàn ý tổng quát

**Chương 1 — Tổng quan về đề tài và cơ sở lý thuyết.** Trình bày bối cảnh thi trực tuyến, mục tiêu, đối tượng và phạm vi; so sánh IOES với Proctorio, Examity và Safe Exam Browser; hệ thống hóa bốn hướng nghiên cứu nền gồm AI proctoring, head pose/eye tracking, phát hiện thông đồng và blockchain; làm rõ các công nghệ dùng trong hệ thống.

**Chương 2 — Phân tích yêu cầu và thiết kế hệ thống IOES.** Xác định bốn tác nhân, 13 user stories trọng tâm, 15 yêu cầu chức năng và 8 yêu cầu phi chức năng; mô hình hóa use case và ma trận RBAC 56 ô; thiết kế kiến trúc microservices, luồng nghiệp vụ, triển khai Docker profiles, schema `exam_db` và ba thuật toán lõi.

**Chương 3 — Xây dựng hệ thống, thực nghiệm dữ liệu và đánh giá.** Mô tả môi trường thực nghiệm, tích hợp các phân hệ, quy trình dữ liệu và kết quả huấn luyện; báo cáo kiểm thử chức năng, bảo mật và hiệu năng; trình bày có chọn lọc giao diện của bốn tác nhân và luồng blockchain.

**Chương 4 — Kết luận và hướng phát triển.** Tổng hợp kết quả đạt được và đóng góp, nêu bốn hạn chế đã kiểm chứng bằng số liệu, đề xuất hướng phát triển, liệt kê tài liệu tham khảo theo định dạng IEEE và kết luận chung của toàn bản thảo.

Toàn bộ số liệu trong bản thảo được chọn lọc từ `Code-spark/docs/report_pack/` tại baseline `fc0cd33`; chi tiết vận hành, log thô và danh sách ca kiểm thử đầy đủ được dẫn chiếu về kho tài liệu gốc thay vì sao chép vào thân bản thảo.
