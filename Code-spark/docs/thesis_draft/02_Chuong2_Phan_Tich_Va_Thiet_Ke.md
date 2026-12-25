# Chương 2 — Phân tích yêu cầu và thiết kế hệ thống IOES

## 2.1. Phân tích yêu cầu nghiệp vụ

### 2.1.1. Xác định bốn tác nhân người dùng

Hệ thống xác định đúng bốn tác nhân người dùng, được dùng xuyên suốt mọi tài liệu, sơ đồ và ca kiểm thử.

| Tác nhân | Trách nhiệm chính trong luồng thi |
|---|---|
| Quản trị viên | Quản lý người dùng và vai trò, khóa học, cấu hình hệ thống, audit log; giám sát trạng thái module blockchain và có quyền trên toàn hệ thống. |
| Giảng viên | Tạo và xuất bản đề thi, thiết lập ma trận Bloom, xem kết quả, xuất báo cáo Excel/CSV/PDF và gọi phân tích `answer-overlap`. |
| Giám thị | Xem danh sách phiên đang hoạt động, mở chi tiết phiên để quan sát webcam và ảnh màn hình, lọc vi phạm, gửi cảnh báo hoặc dừng phiên thi. |
| Thí sinh | Đăng nhập, xem đề được xuất bản, pre-check camera và toàn màn hình, làm bài trên `/take`, nộp bài, xem kết quả và đối soát blockchain cho bài của mình. |

AI Proctoring và Blockchain là phân hệ nội bộ `<<system>>`. Việc tách chúng khỏi danh sách tác nhân tránh nhầm lẫn giữa người sử dụng hệ thống và thành phần thực thi phía máy chủ.

### 2.1.2. Tổng hợp User Stories trọng tâm

Bảng 2.1 gom 13 user stories thành bốn nhóm theo tác nhân. Các tiêu chí nghiệm thu được viết lại dạng súc tích; Given/When/Then đầy đủ nằm trong `01_US_User_Stories/USER_STORIES.md`.

**Bảng 2.1. Tổng hợp user stories theo tác nhân**

| Mã | Tác nhân | Yêu cầu trọng tâm | Tiêu chí nghiệm thu rút gọn |
|---|---|---|---|
| US-ADM-01 | Quản trị viên | Tạo/khóa người dùng và gán vai trò | ADMIN gọi API danh sách người dùng trả 200; STUDENT trả 403 |
| US-ADM-02 | Quản trị viên | Cấu hình hệ thống và xem trạng thái blockchain | Giá trị cấu hình được lưu; trạng thái `ExamRecord.sol` hiển thị kèm RPC |
| US-ADM-03 | Quản trị viên | Xem dashboard, khóa học và audit log | Ba vùng dữ liệu tải thành công từ các database tương ứng |
| US-TCH-01 | Giảng viên | Tạo đề, ma trận Bloom và xuất bản | Bản ghi lưu vào `exams`, `exam_questions`, `exam_blueprints`, `exam_blueprint_items` |
| US-TCH-02 | Giảng viên | Xem kết quả và xuất Excel/CSV/PDF | Dữ liệu báo cáo hiển thị và tệp xuất được tạo |
| US-TCH-03 | Giảng viên | Gọi phân tích trùng đáp án | API trả `pairs[].suspicionScore`; STUDENT bị từ chối 403 |
| US-PRC-01 | Giám thị | Xem phiên thi đang hoạt động | Camera wall và danh sách Thí sinh hiển thị từ API giám thị |
| US-PRC-02 | Giám thị | Mở chi tiết phiên: webcam, snapshot, log | Modal hiển thị ảnh màn hình mới nhất và danh sách vi phạm |
| US-PRC-03 | Giám thị | Gửi cảnh báo hoặc dừng phiên | Sự kiện ghi vào `proctoring_events`; trạng thái phiên được cập nhật |
| US-STU-01 | Thí sinh | Đăng nhập và xem bài thi đã xuất bản | JWT được lưu; danh sách PUBLISHED/OPEN hiển thị |
| US-STU-02 | Thí sinh | Pre-check camera và toàn màn hình | `displaySurface === 'monitor'`; bước `screen-check` hoàn tất |
| US-STU-03 | Thí sinh | Làm bài và nhận banner cảnh báo | Banner `role="alert"` hiển thị khi có cảnh báo hoặc mất chia sẻ màn hình |
| US-STU-04 | Thí sinh | Nộp bài, xem điểm và đối soát | `verified=true` kèm TxHash, SHA-256 và keccak256 |

Chuỗi giá trị giữa các story là: Giảng viên chuẩn bị đề → Quản trị viên bảo đảm danh tính và cấu hình → Thí sinh làm bài → Giám thị xử lý sự kiện → Giảng viên phân tích sau thi → mọi tác nhân liên quan đối soát kết quả nếu có quyền.

### 2.1.3. Yêu cầu chức năng và phi chức năng

**Yêu cầu chức năng (FR).** Hệ thống có 15 yêu cầu chức năng được tập hợp thành bốn nhóm. Nhóm quản trị gồm FR-01 đăng nhập/refresh JWT, FR-02 quản lý người dùng và permissions, FR-03 quản lý khóa học, FR-14 cấu hình và audit log. Nhóm đề thi và phân tích gồm FR-04 tạo/sửa/xuất bản đề theo ma trận Bloom, FR-08 xem kết quả và đối soát, FR-09 API `answer-overlap`, FR-15 xuất Excel/PDF. Nhóm làm bài gồm FR-05 pre-check camera và toàn màn hình, FR-06 trộn câu theo `exam_session_shuffles`, FR-07 nộp bài và chấm điểm. Nhóm giám sát gồm FR-10 danh sách phiên và modal chi tiết, FR-11 nộp ảnh màn hình có kiểm tra quyền sở hữu, FR-12 ghi/xử lý vi phạm, FR-13 banner trong lúc làm bài.

**Yêu cầu phi chức năng (NFR).** Tám yêu cầu phi chức năng được thể hiện qua bảng 2.2.

**Bảng 2.2. Yêu cầu phi chức năng và cơ chế kiểm chứng**

| Mã | Yêu cầu | Kiểm chứng chính |
|---|---|---|
| NFR-01 | JWT từ chối token thiếu, sai chữ ký, sửa payload và `alg=none` | Bốn ca JWT trả 401 |
| NFR-02 | RBAC từ chối STUDENT gọi API quản trị | J5a và J5b trả 403 |
| NFR-03 | Phát hiện sửa điểm, khôi phục thì đối soát lại thành công | J6 trả `true → false → true` |
| NFR-04 | Bốn API `login`, `exams`, `answer-overlap` và `screenshot` có error rate 0% ở 10/30/50 VU trong Phase 6; ở Step Test (Phase 7) riêng `answer-overlap` bắt đầu timeout từ 30 VU (29/30 mẫu theo raw Phase 7) và được đánh giá, tối ưu riêng ở mục 3.3.3 | 155.522 mẫu ở Phase 6 |
| NFR-05 | Giao diện 1440×900 cho bốn tác nhân, chụp tự động | 65 ảnh trong `07_Screenshots/` |
| NFR-06 | Giảm cảnh báo giả bằng debounce 2,5/3,0 giây | FP 87 → 0 |
| NFR-07 | Tài liệu và sơ đồ tiếng Việt, PNG 300 DPI | Bảy sơ đồ và 15 biểu đồ |
| NFR-08 | Huấn luyện và kiểm thử tải chạy tuần tự để tránh quá tải RAM | Nhật ký thực nghiệm Phase 5–7 |

## 2.2. Mô hình hóa chức năng và phân quyền

### 2.2.1. Biểu đồ Use Case tổng quát bốn tác nhân

Hình 2.1 mô tả mối quan hệ giữa bốn tác nhân và các nhóm use case chính. Các use case thuộc hệ thống con AI và blockchain được nối với luồng nghiệp vụ bằng quan hệ `<<include>>` hoặc diễn giải như luồng nội bộ, không được gán thành tác nhân người dùng.

[CHÈN HÌNH 2.1: Biểu đồ Use Case tổng quát với bốn tác nhân — File: images/2_1.png]

Use case trọng tâm gồm UC-01 đăng nhập cho cả bốn tác nhân, UC-02 quản lý đề thi của Giảng viên, UC-03 làm bài của Thí sinh, UC-04 giám thị phiên thi, UC-05 phân tích `answer-overlap` của Giảng viên và Quản trị viên, UC-06 đối soát blockchain của Thí sinh và Quản trị viên.

### 2.2.2. Ma trận phân quyền RBAC 4×14

Ma trận 2.3 gồm 14 nhóm chức năng và bốn tác nhân, tương ứng 56 ô. Ký hiệu `✓` là toàn quyền, `R` là chỉ đọc và `✗` là bị từ chối. Các ô bị từ chối phải trả HTTP 403 khi gọi API trực tiếp; điều này đã được kiểm chứng bằng các ca J5a, J5b và nhóm API-RBAC.

**Bảng 2.3. Ma trận phân quyền RBAC 4 tác nhân × 14 nhóm chức năng**

| # | Nhóm chức năng | Quản trị viên | Giảng viên | Giám thị | Thí sinh |
|---:|---|:---:|:---:|:---:|:---:|
| 1 | Xác thực/JWT: login, refresh | ✓ | ✓ | ✓ | ✓ |
| 2 | Quản lý người dùng, role | ✓ | ✗ | ✗ | ✗ |
| 3 | Quản lý khóa học | ✓ | ✓ | R | R |
| 4 | Quản lý đề thi, câu hỏi | ✓ | ✓ | R | R |
| 5 | Ma trận Bloom và trộn đề | ✓ | ✓ | ✗ | R |
| 6 | Bài nộp/kết quả cá nhân | R | R | R | ✓ |
| 7 | Analytics `answer-overlap` | ✓ | ✓ | ✗ | ✗ |
| 8 | Phiên giám thị: danh sách | ✓ | R | ✓ | R |
| 9 | Modal webcam/snapshot | ✓ | ✗ | ✓ | ✗ |
| 10 | Nộp screenshot màn hình | ✓ | ✗ | ✓ | ✓ (chủ sở hữu) |
| 11 | Vi phạm và cảnh báo | ✓ | R | ✓ | R |
| 12 | Blockchain verify | ✓ | R | R | ✓ (bài của mình) |
| 13 | Xuất Excel/PDF | ✓ | ✓ | ✗ | ✗ |
| 14 | Cấu hình/audit log | ✓ | ✗ | ✗ | ✗ |

Thiết kế này tách quyền đọc dữ liệu khỏi quyền thao tác. Giám thị được đọc danh sách bài nộp để phục vụ giám sát nhưng không được gọi analytics trùng đáp án; Thí sinh chỉ thao tác trên bài và ảnh màn hình của chính mình. Kiểm tra quyền được thực hiện cả ở `RoleGate` trên frontend và ở controller phía máy chủ để tránh lạm dụng API trực tiếp.

## 2.3. Thiết kế kiến trúc tổng thể

### 2.3.1. Kiến trúc Microservices và giao tiếp dịch vụ

Hình 2.2 thể hiện bốn lớp của hệ thống theo mô hình các dịch vụ phân tán [15]: lớp client React/Vite cổng 4173; lớp gateway Spring Boot cổng 8080 thực hiện lọc JWT và rewrite route; lớp dịch vụ nghiệp vụ gồm các dịch vụ Spring Boot và Node.js/Express; lớp hạ tầng gồm PostgreSQL 5433, Redis 6379, Kafka 9092 và Ganache 7545. Dịch vụ AI Python FastAPI nhận frame và yêu cầu suy luận từ proctoring-service.

[CHÈN HÌNH 2.2: Kiến trúc tổng thể microservices IOES — File: images/2_2.png]

Các endpoint trọng tâm được phân chia theo dịch vụ. Identity cung cấp `POST /identity/api/v1/auth/login`. Exam cung cấp `GET /api/exam/quizzes`, `GET /api/exam/quizzes/:id` có lược bỏ đáp án đúng, `POST /api/exam/quizzes/:id/start` và `POST /api/exam/submissions/:id/submit`. Analytics cung cấp `GET /analytics/answer-overlap` với các tham số `examId`, `minShared` và `limit`. Proctoring cung cấp `POST /api/proctoring/sessions/:id/screenshots` và `GET /api/proctoring/sessions/:id/events`; kênh WebSocket `/ws` chuyển sự kiện theo thời gian thực tới giao diện Giám thị.

### 2.3.2. Mô hình mối đe dọa (Threat Model) của Blockchain

Mối đe dọa chính của IOES không phải là việc kẻ tấn công ngoài đọc được cơ sở dữ liệu, mà là thay đổi dữ liệu bởi chủ thể có quyền hợp pháp. Ba nhóm chủ thể được xét đến. Thứ nhất, DBA có thể dùng quyền PostgreSQL để sửa trực tiếp `quiz_submissions.score` hoặc xóa bản ghi liên quan; khi đó hash tính lại từ dữ liệu đã sửa không còn khớp với hash đã neo trên chuỗi, nên việc sửa bị phát hiện khi đối soát. Kịch bản này giả định DBA không đồng thời kiểm soát khóa ví dùng để ghi lên chuỗi; nếu khóa do một bên duy nhất nắm giữ thì cần phân quyền khóa nhiều bên như đã nêu ở hướng phát triển. Thứ hai, quản trị ứng dụng có thể sửa `admin_audit_logs` hoặc các bản ghi do dịch vụ ghi vì có quyền ở tầng ứng dụng; nhật ký này vì thế không đủ làm bằng chứng độc lập khi chính người quản lý là đối tượng bị điều tra. Thứ ba, kẻ tấn công bên ngoài không có thông tin đăng nhập hay quyền DB, nên chỉ có thể thử lợi dụng API; lớp JWT/RBAC và việc chỉ công bố hash giúp hạn chế dữ liệu bị lộ.

Câu hỏi đặt ra là vì sao không dùng chỉ audit log có chữ ký số. Chữ ký số chứng minh bản ghi không đổi sau khi ký, nhưng vẫn do một khóa và một bên quản lý; nếu DBA hoặc quản trị hệ thống bị mất niềm tin, trường, khoa, thanh tra và Thí sinh vẫn phải cùng tin vào một thực thể ký. Sổ phân tán cho phép các bên đối chiếu độc lập trạng thái giao dịch thông qua TxHash mà không cần tin vào bản sao log của nhà trường [4]. Thiết kế IOES vì thế dùng hai lớp hash: SHA-256 off-chain để phát hiện sửa DB và keccak256 on-chain để đối soát giá trị đã neo. Cách tiếp cận này phù hợp với mục tiêu tạo bằng chứng đa bên, không phải thay thế hoàn toàn kiểm toán nội bộ.

Giới hạn hiện tại cần được nêu rõ: hợp đồng chỉ chạy trên Ganache cục bộ, nơi một thực thể duy nhất vận hành các node và khóa thử nghiệm. Do đó tính độc lập của nhiều bên chưa được thiết lập trong thực nghiệm, không có đối chiếu giữa các node độc lập và không đo chi phí gas trên mạng thật. Kết quả hiện tại chứng minh luồng ghi/đối soát hoạt động, chưa chứng minh mức tin cậy của triển khai liên tổ chức.

Không chỉ dựa vào blockchain, IOES áp dụng phòng thủ theo chiều sâu (Defense in Depth) gồm năm tầng độc lập, sao cho một tầng bị vượt qua vẫn còn các tầng khác chặn lại (Bảng 2.3b).

**Bảng 2.3b. Phòng thủ theo chiều sâu (Defense in Depth) của IOES**

| Tầng | Cơ chế | Bằng chứng/kiểm thử |
|---|---|---|
| 1. Mạng/Gateway (`:8080`) | JWT xác thực tập trung tại gateway, kiểm tra chữ ký và từ chối `alg=none`; CORS và điều hướng tập trung qua cổng 8080 | Ca J1–J4, J6 biến thể JWT trả 401 (mục 3.3.2) |
| 2. Nghiệp vụ/API | Ma trận RBAC 4×14 (56 ô); `RoleGate` ở giao diện và kiểm tra quyền ở controller/server; validate định dạng UUID tránh lỗi 500/SQLi | J5a/J5b trả 403, J7 đối chứng 200; 134 ca API/RBAC Phase 6 |
| 3. Dữ liệu & cấu hình | Cấu hình/secret tách qua biến môi trường (`.env`, không commit Git); tính SHA-256 ngoài chuỗi (`result_hash`); API không lộ stack trace, chỉ trả thông điệp lỗi đã chuẩn hoá | Gitleaks 25/12/2026: finding chỉ ở `.env` cục bộ không tracked (mục 3.3.2) |
| 4. Quyền riêng tư | Checkbox đồng ý (Consent) bắt buộc tại `/exam/:examId/pre-check` trước khi thi; lưu ảnh tối đa `RETENTION_DAYS=30`, xoá quá hạn bằng `cleanup_expired_media.py` (mặc định `--dry-run`) | Q19/Q22 trong `DEFENSE_GUIDE.md`; chỉ neo hash, không đưa ảnh gốc lên chuỗi |
| 5. Chuỗi khối | Neo `keccak256` qua `ExamRecord.sol`; đối soát 3 lớp: TxHash đã xác nhận + hash on-chain + SHA-256 off-chain | Tamper-proof 60→100→60 cho `verified=true→false→true` |

Năm tầng này không thay thế nhau: JWT hỏng vẫn còn RBAC phía server; RBAC bị bypass ở giao diện vẫn còn kiểm tra quyền ở API; DBA sửa điểm trong DB vẫn bị đối soát ở tầng 5 phát hiện; ảnh giám sát bị giữ quá hạn vẫn bị tầng 4 ràng buộc. Giới hạn còn lại (quét chuỗi cung ứng cục bộ, chưa có CI/CD DevSecOps tự động đầy đủ và KMS/HSM cho khoá ví) được nêu ở mục 3.3.2 và Chương 4.

### 2.3.3. Thiết kế luồng nghiệp vụ trọng tâm

**Luồng nộp bài và đối soát blockchain.** Sau khi Thí sinh nộp bài, dịch vụ lưu `answers` và cập nhật `quiz_submissions.score`. `BlockchainService` tính SHA-256 ngoài chuỗi từ bảy trường dữ liệu, gọi lần lượt `startExamSession`, `recordCheatingViolation` và `completeExamSession`, rồi lưu TxHash cùng hai giá trị hash vào `exam_blockchain_records`. Khi đối soát, hệ thống kiểm tra giao dịch đã xác nhận, hash on-chain khớp hash tính lại và hash off-chain khớp bản ghi; cả ba lớp đạt thì `verified=true`.

[CHÈN HÌNH 2.3: Luồng nộp bài và đối soát blockchain — File: images/2_3.png]

**Luồng AI proctoring và chụp màn hình 5 giây.** `screenShareManager.start()` gọi `getDisplayMedia({video:{displaySurface:'monitor'}, audio:false})` và từ chối nếu bề mặt không phải toàn màn hình. Khung hình được vẽ lên canvas, nén thành JPEG 1280×720 với chất lượng 0,55, rồi gửi lên API lưu vào `media_captures`. Bộ đếm đặt chụp định kỳ mỗi 5 giây và chụp ngay khi đổi tab, mất focus hoặc track kết thúc. Frame webcam đi qua YOLO [6], [7], classifier [8], MediaPipe [9]/`solvePnP` [10] và `TemporalDebouncer`; chỉ sự kiện vượt ngưỡng mới ghi vào `proctoring_events`. Khi track màn hình kết thúc, hệ thống phát `SCREEN_SHARE_STOPPED` để hiển thị banner ở giao diện Thí sinh và báo cho Giám thị.

[CHÈN HÌNH 2.4: Luồng AI proctoring và chụp màn hình mỗi 5 giây — File: images/2_4.png]

### 2.3.4. Thiết kế triển khai Docker Profiles và giới hạn tài nguyên

Tệp `Code-spark/docker-compose.profiles.yml` bổ sung bốn profile cho stack gốc. Profile `infra` khởi động PostgreSQL, Redis, Kafka, Ganache, MongoDB, Eureka, Prometheus và Grafana với giới hạn chính là PostgreSQL 1 GB, Kafka 768 MB, MongoDB 640 MB, Ganache 512 MB, Redis 256 MB và Prometheus 384 MB. Profile `core` chứa gateway và các dịch vụ Java/Node chính, mỗi dịch vụ Java giới hạn 512 MB với `-Xmx384m`, dịch vụ Node 384 MB. Profile `ai-cpu` giới hạn dịch vụ AI 512 MB với `PROCTORING_DEVICE=cpu`; profile `ai-gpu` cấp 1 GB và một GPU CUDA 12.4. Hai profile AI không được bật đồng thời. Cấu hình này phục vụ triển khai theo từng phân hệ và đã được kiểm chứng thực tế cả profile `infra` và `core` bằng Docker Compose trên containerd phiên bản mới: toàn bộ service Java/Node/gateway trong profile `core` build multi-stage thành công, mọi container thuộc compose project `code-spark` đạt trạng thái `Up (healthy)`, RAM khả dụng cuối 6,9 GiB. Các build vẫn được thực hiện tuần tự từng service một theo nguyên tắc chạy tuần tự tác vụ nặng đã áp dụng trong thực nghiệm; `start-all-services.sh` chỉ còn là phương án dự phòng cho các service phụ chạy trên host.

## 2.4. Thiết kế cơ sở dữ liệu và thuật toán lõi

### 2.4.1. Tổng quan schema `exam_db` 38 bảng và chỉ mục tối ưu

Schema `exam_db` được trích thực tế từ `pg_constraint`, gồm 38 bảng và 383 cột; 38 bảng đều có khóa chính và có 18 ràng buộc khóa ngoại trên 15 bảng. Hình 2.5 là ERD của toàn bộ schema.

[CHÈN HÌNH 2.5: ERD thực tế của 38 bảng trong exam_db — File: images/2_5.png]

Thay vì liệt kê thô 38 bảng, bảng 2.4 chỉ gom các nhóm bảng liên quan trực tiếp đến mạch chức năng của đề tài.

**Bảng 2.4. Các nhóm bảng lõi trong `exam_db`**

| Nhóm | Bảng | Vai trò thiết kế |
|---|---|---|
| Đề thi | `exams`, `questions`, `question_options`, `exam_questions`, `exam_tags`, `exam_blueprints`, `exam_blueprint_items` | Lưu đề, câu hỏi, phương án và ma trận Bloom; `question_options.question_id` và các liên kết đề–câu là FK thật |
| Bài làm | `quiz_submissions`, `answers`, `exam_results`, `exam_session_shuffles` | Lưu điểm, đáp án, thứ tự câu/phương án và seed trộn đề theo từng bài nộp |
| Giám sát | `exam_sessions`, `proctoring_events`, `media_captures`, `admin_audit_logs` | Lưu trạng thái phiên, sự kiện vi phạm, ảnh chụp và nhật ký quản trị |
| Toàn vẹn | `exam_blockchain_records` | Lưu `result_hash`, `chain_result_hash`, `tx_hash`, `status`, `block_number`; `submission_id` là UNIQUE |
| Phân tích | `document_similarities`, `notifications`, `user_exam_stats`, `leaderboard_entries`, `quiz_rankings`, `user_certificates`, `user_progress`, `user_daily_activity` | Lưu kết quả phân tích, thông báo và dữ liệu tổng hợp sau thi |
| Modular | `cm_*`, `crypto_accounts`, `multisig_*`, `copyrights`, `user_wallets`, `xp_transactions`, `cm_gifts`, `cm_rewards` | Các bảng của module phụ, không nằm trong luồng thi chính |

Một số quyết định thiết kế cần được nhấn mạnh. `quiz_submissions.student_id` là UUID từ `identity_db`, không phải FK chéo database; liên kết giữa các service vì thế dựa trên định danh và JWT thay vì ràng buộc vật lý. Các bảng `answers`, `exam_sessions`, `proctoring_events`, `media_captures`, `exam_blueprints`, `exam_blueprint_items`, `exam_questions`, `question_options`, `exam_tags`, `question_tags` dùng PK/FK để bảo đảm toàn vẹn tham chiếu trong cùng schema. Bảng `exam_blockchain_records` lưu một bản ghi duy nhất cho mỗi submission, tạo điểm nối giữa dữ liệu quan hệ và bằng chứng trên chuỗi.

Chỉ mục được tạo cho các truy vấn nóng: `answers(submission_id, question_id)`, `quiz_submissions(quiz_id, student_id, is_final, submitted_at)`, `exam_sessions(exam_id, user_id, status)`, `proctoring_events(session_id, event_type, timestamp)` và `media_captures(session_id, timestamp)`; bổ sung `exam_blockchain_records(submission_id, tx_hash)` cho tra cứu đối soát. Tất cả lệnh tạo chỉ mục dùng `IF NOT EXISTS` và được lưu trong `Code-spark/scripts/db-indexes.sql`.

### 2.4.2. Thuật toán trộn đề theo Bloom

Hình 2.6 mô tả thuật toán trộn đề. Đầu vào gồm `exam_blueprints` và `exam_blueprint_items`, trong đó mỗi mục xác định `cognitive_level`, `difficulty_min`, `difficulty_max` và `question_count`. Thuật toán chọn câu từ ngân hàng `questions` theo từng mức nhận thức; khi ngân hàng không đủ, dịch vụ ghi nhận danh sách `shortages` gồm số câu yêu cầu và số câu sẵn có thay vì tự ý nới dải độ khó. Seed ngẫu nhiên được gắn với từng submission và dùng cho cả thứ tự câu lẫn thứ tự phương án. Kết quả lưu trong `exam_session_shuffles` gồm `question_order`, `option_order` và `seed`.

[CHÈN HÌNH 2.6: Thuật toán trộn đề theo ma trận Bloom — File: images/2_6.png]

Thiết kế này mang lại hai lợi ích. Thứ nhất, cùng một đề gốc nhưng mỗi Thí sinh nhận một thứ tự khác nhau, làm giảm cơ hội sao chép trực tiếp. Thứ hai, seed và thứ tự được lưu lại nên có thể tái tạo chính xác bài của một Thí sinh khi đối soát, thay vì chỉ lưu kết quả cuối cùng.

### 2.4.3. Pipeline Head Pose 3D và Ability-Conditioned Wrong-Answer Z-score

Hình 2.7 tổng hợp hai pipeline. Pipeline đầu tiên bắt đầu từ landmark MediaPipe FaceMesh [9], đưa sáu điểm vào `solvePnP` [10], so sánh góc với ngưỡng mặc định yaw 30°/pitch 25°/roll 25° — có thể ghi đè bằng `AI_YAW_SIDE`, `AI_PITCH_DOWN` và `AI_ROLL_SIDE` — lọc bằng `TemporalDebouncer` rồi mới ghi `proctoring_events`. Pipeline thứ hai lấy `quiz_submissions` và `answers`, ước lượng năng lực từ tỷ lệ đúng, tính Z-score trong đánh giá ngoại tuyến và trả API `answer-overlap` với `suspicionScore` được tính từ tỷ lệ phần trăm đáp án sai trùng nhau.

[CHÈN HÌNH 2.7: Pipeline Head Pose 3D và phát hiện thông đồng — File: images/2_7.png]

Hai pipeline dùng chung một nguyên tắc: không kết luận gian lận từ một tín hiệu đơn lẻ. Head pose chỉ tạo sự kiện khi vượt ngưỡng và duy trì đủ lâu; collusion chỉ xếp hạng cặp để Giảng viên điều tra, không tự động kết luận. Đây là lý do hệ thống duy trì vai trò Giám thị và cho phép xem ảnh màn hình, log vi phạm cùng điểm bất thường trong cùng một giao diện.

## 2.5. Kết luận chương 2

Chương 2 đã chuyển các vấn đề ở Chương 1 thành yêu cầu và thiết kế cụ thể. Bốn tác nhân được giữ nguyên trong 13 user stories, 15 yêu cầu chức năng và ma trận RBAC 56 ô. Kiến trúc microservices, luồng nộp bài/blockchain, luồng giám sát 5 giây, bốn Docker profiles (định hướng triển khai theo từng phân hệ, đã kiểm chứng hạ tầng), schema 38 bảng cùng các chỉ mục và ba thuật toán lõi [1], [2], [9], [10], [16] được mô tả ở mức phục vụ triển khai theo từng phân hệ và kiểm chứng hạ tầng. Chương 3 sẽ kiểm tra các thiết kế này bằng dữ liệu thật, kết quả huấn luyện, kiểm thử phần mềm và đo hiệu năng.
