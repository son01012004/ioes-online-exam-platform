# Chương 1 — Tổng quan về đề tài và cơ sở lý thuyết

## 1.1. Đặt vấn đề và lý do chọn đề tài

### 1.1.1. Bối cảnh thi trực tuyến và thách thức gian lận

Chuyển đổi số trong giáo dục làm cho thi trực tuyến trở thành một thành phần phổ biến của quy trình đánh giá. Mô hình này giảm chi phí tổ chức và cho phép thí sinh tham gia từ nhiều địa điểm, nhưng đồng thời mở rộng bề mặt tấn công: thí sinh có thể liếc sang người khác, dùng thiết bị ngoài, chia sẻ màn hình sai phạm hoặc rời khỏi khung hình; sau khi nộp bài, điểm số trong cơ sở dữ liệu cũng có thể bị chỉnh sửa. Do đó, một nền tảng thi trực tuyến đáng tin cậy cần giải quyết đồng thời ba lớp vấn đề: kiểm soát hành vi trong lúc thi, phân tích mối quan hệ giữa các bài làm và bảo đảm bằng chứng toàn vẹn của kết quả.

Các công cụ thương mại như Proctorio và Examity đã cung cấp giám sát tự động, trong khi Safe Exam Browser tập trung khóa môi trường thi. Tuy nhiên, các giải pháp này thường là sản phẩm đóng, khó kiểm chứng chi tiết thuật toán và không công bố khả năng đối soát trùng đáp án giữa thí sinh. Trong bối cảnh đồ án, việc xây dựng hệ thống mã nguồn mở, đo lường được hiệu năng thực tế và trình bày trung thực cả kết quả yếu có giá trị học thuật rõ rệt. IOES được xây dựng theo hướng đó: các tín hiệu giám sát được tích hợp, mọi chỉ số đều có artifact gốc và kết quả có thể được đối chiếu tại `Code-spark/docs/report_pack/`.

### 1.1.2. Mục tiêu nghiên cứu

Mục tiêu tổng quát của đề tài là xây dựng và đánh giá một nền tảng thi trực tuyến tích hợp giám sát AI, phân tích thông đồng và đối soát blockchain cho bốn tác nhân Quản trị viên, Giảng viên, Giám thị và Thí sinh. Mục tiêu cụ thể gồm:

1. Phân tích yêu cầu nghiệp vụ và thiết kế hệ thống theo kiến trúc microservices, bảo đảm phân quyền RBAC và mô hình dữ liệu `exam_db` gồm 38 bảng thật.
2. Xây dựng luồng thi hoàn chỉnh từ tạo đề theo ma trận Bloom, trộn đề, pre-check camera và toàn màn hình, làm bài, nộp bài đến đối soát kết quả.
3. Thiết kế pipeline giám sát đa tín hiệu gồm phát hiện hành vi, phân loại hành vi, ước lượng tư thế đầu 3D và lọc cảnh báo theo thời gian nhằm giảm cảnh báo giả.
4. Đề xuất phương pháp phát hiện thông đồng dựa trên sai đáp án đã điều kiện hóa theo năng lực thí sinh, kết hợp phân tích mạng lưới gian lận.
5. Ứng dụng SHA-256 và hợp đồng `ExamRecord.sol` để tạo bằng chứng toàn vẹn và đối soát điểm sau khi nộp bài.
6. Thực nghiệm trên dữ liệu thật, đánh giá bảo mật, kiểm thử 474 ca và đo hiệu năng theo kịch bản Step, Spike và Soak, đồng thời ghi nhận các giới hạn có số liệu.

### 1.1.3. Đối tượng và phạm vi nghiên cứu

Đối tượng nghiên cứu là quy trình thi trực tuyến và các cơ chế bảo đảm tính trung thực của nó. Hệ thống có đúng bốn tác nhân người dùng. AI Proctoring và Blockchain là phân hệ nội bộ `<<system>>`, không được tính là tác nhân người dùng. Phạm vi chức năng trải từ quản lý người dùng, khóa học, đề thi, ma trận Bloom, phiên thi, giám sát, báo cáo đến đối soát kết quả. Các module phụ trong repository như copyright, token reward, multisig và leaderboard không nằm trong mạch lập luận chính của bản thảo.

Phạm vi thực nghiệm gồm sáu bộ dữ liệu có trong kho tài liệu, năm phân hệ AI và ba kịch bản kiểm thử tải. Phạm vi blockchain giới hạn ở Ganache cục bộ; đề tài không đo gas trên Polygon hay Mainnet và không tuyên bố chi phí vận hành chuỗi thật. Đồ án cũng không thay thế hoàn toàn giám thị con người: kết quả AI và điểm bất thường đóng vai trò hỗ trợ ra quyết định.

## 1.2. Khảo sát giải pháp hiện có và nghiên cứu liên quan

### 1.2.1. So sánh với Proctorio, Examity và Safe Exam Browser

Bảng 1.1 chọn lọc các tiêu chí ảnh hưởng trực tiếp đến thiết kế IOES. Thông tin về sản phẩm tham chiếu dựa trên mô tả công khai của nhà cung cấp, không phải kết quả kiểm thử độc lập của đề tài.

**Bảng 1.1. So sánh chọn lọc IOES với ba giải pháp tham chiếu**

| Tiêu chí | IOES | Proctorio | Examity | Safe Exam Browser |
|---|---|---|---|---|
| Giám sát hành vi bằng AI | Có; YOLOv8n, ResNet18, MediaPipe + `solvePnP`, `TemporalDebouncer`; chạy on-prem | Có; phân tích webcam và hành vi trình duyệt | Có; kết hợp AI và giám thị theo gói dịch vụ | Không; chỉ là công cụ khóa môi trường thi |
| Toàn màn hình và snapshot | Bắt buộc `displaySurface='monitor'`; JPEG 1280×720 mỗi 5 giây; có sự kiện `SCREEN_SHARE_STOPPED` | Có trong môi trường trình duyệt được kiểm soát | Tùy cấu hình kỳ thi | Không; dùng chế độ kiosk để chặn tab và ứng dụng |
| Phát hiện thông đồng | Có; Ability-Conditioned Wrong-Answer Z-score và phân tích mạng lưới | Không công bố tính năng này | Không công bố tính năng này | Không |
| Đối soát toàn vẹn kết quả | Có; SHA-256, `ExamRecord.sol`, đối soát ba lớp | Không công bố bằng blockchain | Không công bố bằng blockchain | Không |
| Khả năng kiểm chứng trong đồ án | Mã nguồn và số liệu công khai trong repository | Sản phẩm thương mại đóng | Sản phẩm thương mại đóng | Mã nguồn mở nhưng chỉ giải quyết khóa môi trường |

Safe Exam Browser bổ sung cho IOES thay vì cạnh tranh trực tiếp: SEB kiểm soát môi trường, còn IOES phân tích hành vi và toàn vẹn kết quả. IOES không có quy mô vận hành hay chứng nhận của sản phẩm thương mại; điểm khác biệt nằm ở khả năng giải thích thuật toán, công khai kết quả kém và tích hợp trọn vẹn luồng thi trong một hệ thống thử nghiệm được.

### 1.2.2. Tổng quan các hướng tiếp cận AI Proctoring, Collusion Detection và Blockchain

**AI proctoring.** Hướng này cân bằng ba mục tiêu thường xung đột: phát hiện vi phạm thật, hạn chế cảnh báo giả và duy trì độ trễ thấp. Cách tiếp cận phổ biến là dùng mạng phát hiện đối tượng hoặc mạng phân loại hành vi trên ảnh webcam, sau đó bổ sung thông tin tư thế đầu và hướng nhìn. IoU của phát hiện đối tượng và xác suất của bộ phân loại chỉ phản ánh một khoảnh khắc; vì vậy cần một lớp lọc theo thời gian. IOES dùng `TemporalDebouncer` với ngưỡng 2,5 giây cho liếc mắt/quay đầu và 3,0 giây cho mất mặt.

**Head pose, eye tracking và chống rò rỉ dữ liệu.** Ước lượng tư thế đầu 3D thường dùng các landmark khuôn mặt và thuật toán `solvePnP` để ánh xạ điểm 2D sang mô hình 3D. Độ chính xác phụ thuộc mạnh vào góc quay, ánh sáng và thiết bị. Eye tracking cung cấp tín hiệu bổ sung nhưng dễ bị rò rỉ nếu chia dữ liệu theo dòng thay vì theo thí sinh. IOES dùng `GroupKFold(5)` với group là thí sinh để bảo đảm giá trị không lặp người giữa tập huấn luyện và kiểm tra.

**Phát hiện thông đồng.** So sánh trực tiếp chuỗi đáp án không phân biệt được hai thí sinh cùng giỏi với hai thí sinh gian lận. Hướng tiếp cận trong IOES ước lượng năng lực từ tỷ lệ trả lời đúng, rồi chuẩn hóa số câu cùng sai bằng Z-score. Xác suất cùng sai kỳ vọng được tính từ năng lực của hai thí sinh; vì vậy việc cùng sai một câu khó mang ý nghĩa bất thường hơn cùng sai câu dễ. Bổ sung phân tích cạnh và cộng đồng bằng Louvain, PageRank cho phép chuyển từ xét từng cặp sang điều tra theo cụm.

**Blockchain cho toàn vẹn kết quả.** Cơ sở dữ liệu quan hệ cho phép cập nhật điểm, kể cả bởi người có quyền cao. Một hash được ghi vào sổ phân tán tạo ra bằng chứng độc lập để đối soát. IOES tính SHA-256 ngoài chuỗi trên các trường điểm, thời gian và vi phạm, rồi lưu hash keccak256 trên chuỗi qua `ExamRecord.sol`. Thiết kế này đối soát được sửa điểm mà không đưa ảnh hoặc dữ liệu cá nhân thô lên chuỗi.

## 1.3. Cơ sở lý thuyết và công nghệ sử dụng

### 1.3.1. Kiến trúc Microservices và Event-driven Kafka

IOES chia hệ thống thành các dịch vụ có trách nhiệm riêng. Java Spring Boot đảm nhiệm API Gateway, Identity, Course, Profile, Exam, Analytics và Notification; Node.js/Express đảm nhiệm Online Exam, Proctoring, Organization, Leaderboard và các dịch vụ phụ; Python FastAPI đảm nhiệm suy luận AI. Frontend React/Vite giao tiếp qua gateway, có JWT để xác thực và `RoleGate` để phân quyền giao diện. PostgreSQL lưu dữ liệu quan hệ, Redis hỗ trợ bộ nhớ đệm, Kafka truyền sự kiện `proctoring-events`, `exam.passed` và `notifications`, còn Ganache đóng vai trò chuỗi phát triển.

Giao tiếp bất đồng bộ qua Kafka giúp tách luồng nộp bài khỏi các xử lý phụ như thông báo và phân tích. Thiết kế này làm giảm ghép nối giữa dịch vụ thi và dịch vụ phân tích, nhưng cũng đặt yêu cầu theo dõi độ trễ của consumer; thực nghiệm Chương 3 cho thấy chính đường xử lý analytics là điểm nghẽn dưới tải liên tục.

### 1.3.2. Thị giác máy tính và ước lượng tư thế đầu 3D

YOLOv8n được dùng để phát hiện bốn lớp hành vi `leaning to copy`, `looking around`, `sharing answers` và `using mobile`. ResNet18 phân loại năm lớp hành vi từ ảnh cắt quanh đối tượng, với tiền xử lý 224×224 và chuẩn hóa ImageNet. MediaPipe FaceMesh trích xuất landmark khuôn mặt; sáu điểm được đưa vào `cv2.solvePnP` để ước lượng các góc yaw, pitch và roll. Production dùng ngưỡng khuyến nghị yaw 30°, pitch 25° và roll 25°. Vì một chuyển động ngắn có thể tạo cảnh báo sai, `TemporalDebouncer` chỉ phát sự kiện khi trạng thái bất thường duy trì đủ lâu. Việc tách phát hiện, phân loại, ước lượng góc và lọc thời gian giúp từng thành phần có thể đo riêng và thay trọng số mà không sửa toàn bộ pipeline.

### 1.3.3. Phát hiện thông đồng và phân tích đồ thị mạng lưới gian lận

Với ma trận đáp án của \(N\) thí sinh và \(Q\) câu hỏi, năng lực \(a_i\) của thí sinh \(i\) được ước lượng bằng tỷ lệ trả lời đúng. Số câu cùng sai giữa hai thí sinh \(i,j\) được chuẩn hóa bằng

\[
z_{ij}=\frac{C^{wrong}_{ij}-(1-a_i)(1-a_j)Q}
{\sqrt{Q(1-a_i)(1-a_j)\,a_i a_j}},
\]

trong đó tử số là phần vượt kỳ vọng thống kê. Giá trị lớn hơn cho thấy mức độ trùng sai bất thường. Các cặp có điểm cao nhất được xếp hạng và trả về qua API `answer-overlap`.

Ở cấp mạng lưới, mỗi thí sinh là một đỉnh và mối quan hệ đáng ngờ là một cạnh. Degree đo mức độ tham gia, betweenness đo vai trò cầu nối và PageRank đo tầm ảnh hưởng. Thuật toán Louvain tìm cộng đồng có modularity cao; kết quả giúp Giảng viên điều tra theo cụm thay vì kiểm tra từng cặp một.

### 1.3.4. Blockchain và Smart Contract

Hợp đồng `ExamRecord.sol` được viết bằng Solidity ^0.8.20 và triển khai trên Ganache. Hợp đồng cung cấp ba nhóm hàm: `startExamSession` khi bắt đầu phiên, `recordCheatingViolation` khi ghi nhận vi phạm và `completeExamSession` khi nộp bài. Off-chain, dịch vụ Node tính `SHA-256` trên chuỗi các trường `studentId|examId|examTitle|score|maxScore|totalViolations|criticalViolations`; on-chain, hợp đồng tính `keccak256(abi.encodePacked(...))`. API đối soát kiểm tra giao dịch được xác nhận, hash trên chuỗi và hash trong bản ghi cơ sở dữ liệu. Chỉ hash của ảnh màn hình được ghi on-chain; ảnh gốc vẫn nằm ngoài chuỗi để tránh lộ dữ liệu cá nhân và quá tải lưu trữ.

## 1.4. Kết luận chương 1

Chương 1 đã xác lập bối cảnh và mục tiêu của đề tài, chỉ ra ba lớp vấn đề cần giải quyết và đối chiếu IOES với ba giải pháp tham chiếu. Phần cơ sở lý thuyết làm rõ vì sao hệ thống cần kết hợp microservices, giám sát đa tín hiệu, phát hiện thông đồng theo năng lực và đối soát blockchain thay vì chỉ dùng một thuật toán đơn lẻ. Các khái niệm và công thức ở chương này làm nền tảng cho yêu cầu và thiết kế ở Chương 2; nội dung đó tiếp tục được kiểm chứng bằng dữ liệu và thực nghiệm ở Chương 3.
