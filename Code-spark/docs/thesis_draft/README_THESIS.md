# README — Bản thảo Đồ án Tốt nghiệp IOES

Thư mục này chứa toàn bộ nội dung bản thảo ĐATN của dự án `ioes-online-exam-platform` tại baseline `fc0cd33`. Bản thảo gồm đúng bốn chương, một phần mở đầu và một tệp đối chiếu. Nội dung được chọn lọc từ `Code-spark/docs/report_pack/`; log thô, 474 dòng case-level và lịch sử debug không sao chép vào thân bản thảo.

## 1. Danh sách tệp

| Tệp | Vai trò |
|---|---|
| `00_Mo_Dau.md` | Thông tin đề tài, tóm tắt tiếng Việt, abstract tiếng Anh, danh mục từ viết tắt và dàn ý bốn chương |
| `01_Chuong1_Tong_Quan.md` | Tổng quan đề tài, so sánh giải pháp và cơ sở lý thuyết |
| `02_Chuong2_Phan_Tich_Va_Thiet_Ke.md` | Yêu cầu, RBAC, kiến trúc, cơ sở dữ liệu và thuật toán lõi |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | Cài đặt, dữ liệu, huấn luyện, kiểm thử, hiệu năng và giao diện |
| `04_Chuong4_Ket_Luan_Va_Huong_Phat_Trien.md` | Kết quả, đóng góp, bốn hạn chế, hướng phát triển và tài liệu tham khảo IEEE |
| `images/` | 29 PNG đã được kiểm tra, dùng trực tiếp cho 29 placeholder trong Chương 2 và Chương 3 |

## 2. Thống kê nội dung

Số từ được đếm bằng biểu thức chính quy trên các dòng có nội dung; số bảng được đếm theo dòng phân cách của bảng Markdown.

| File | Lines | Words | Số hình | Số bảng |
|---|---:|---:|---:|---:|
| `00_Mo_Dau.md` | 64 | 1.040 | 0 | 1 |
| `01_Chuong1_Tong_Quan.md` | 87 | 2.247 | 0 | 1 |
| `02_Chuong2_Phan_Tich_Va_Thiet_Ke.md` | 163 | 2.912 | 7 | 5 |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 164 | 3.231 | 22 | 4 |
| `04_Chuong4_Ket_Luan_Va_Huong_Phat_Trien.md` | 85 | 2.157 | 0 | 0 |
| **Tổng 4 chương + mở đầu** | **563** | **11.587** | **29** | **11** |

Chỉ có Chương 2 và Chương 3 chèn hình; Chương 1 và Chương 4 là chương lý luận và tổng kết nên không dùng placeholder.

## 3. Đối chiếu placeholder hình ảnh

Tất cả 29 placeholder `[CHÈN HÌNH ...]` dùng đường dẫn tương đối tính từ thư mục `thesis_draft`, trỏ trực tiếp tới thư mục `images` đi kèm bản thảo. Ảnh được sao chép nguyên vẹn từ `report_pack`, đặt tên theo số hiệu hình (ví dụ `2_1.png`, `3_22.png`) để tiện chèn vào văn bản và xuất bản. Không có ảnh mới được sinh ra.

| File | Dòng | Mã | Chú thích | Đường dẫn trong bản thảo | Kích thước | Tồn tại |
|---|---:|---|---|---|---:|---|
| `02_Chuong2_Phan_Tich_Va_Thiet_Ke.md` | 67 | Hình 2.1 | Biểu đồ Use Case tổng quát với bốn tác nhân | `images/2_1.png` | 5058x3129 | Có |
| `02_Chuong2_Phan_Tich_Va_Thiet_Ke.md` | 102 | Hình 2.2 | Kiến trúc tổng thể microservices IOES | `images/2_2.png` | 5058x3129 | Có |
| `02_Chuong2_Phan_Tich_Va_Thiet_Ke.md` | 110 | Hình 2.3 | Luồng nộp bài và đối soát blockchain | `images/2_3.png` | 5352x3408 | Có |
| `02_Chuong2_Phan_Tich_Va_Thiet_Ke.md` | 114 | Hình 2.4 | Luồng AI proctoring và chụp màn hình mỗi 5 giây | `images/2_4.png` | 5352x3408 | Có |
| `02_Chuong2_Phan_Tich_Va_Thiet_Ke.md` | 126 | Hình 2.5 | ERD thực tế của 38 bảng trong exam_db | `images/2_5.png` | 5646x3966 | Có |
| `02_Chuong2_Phan_Tich_Va_Thiet_Ke.md` | 149 | Hình 2.6 | Thuật toán trộn đề theo ma trận Bloom | `images/2_6.png` | 4470x3408 | Có |
| `02_Chuong2_Phan_Tich_Va_Thiet_Ke.md` | 157 | Hình 2.7 | Pipeline Head Pose 3D và phát hiện thông đồng | `images/2_7.png` | 5058x3129 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 34 | Hình 3.1 | Phân bố số tệp và dung lượng của sáu bộ dataset | `images/3_1.png` | 3934x1594 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 48 | Hình 3.2 | Đường cong loss và mAP của YOLOv8n trong 50 epoch | `images/3_2.png` | 3446x1400 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 50 | Hình 3.3 | Ma trận nhầm lẫn và đường cong Precision–Recall của YOLOv8n | `images/3_3.png` | 3388x1518 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 61 | Hình 3.4 | So sánh hiệu năng và độ trễ của hai backbone phân loại | `images/3_4.png` | 3476x1636 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 65 | Hình 3.5 | MAE và tỷ lệ phát hiện mặt theo dải góc trên HPE-360 | `images/3_5.png` | 3447x1344 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 69 | Hình 3.6 | ROC năm fold GroupKFold và độ quan trọng đặc trưng eye tracking | `images/3_6.png` | 3691x1513 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 73 | Hình 3.7 | Ablation TemporalDebouncer trước và sau lọc thời gian | `images/3_7.png` | 3634x1594 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 77 | Hình 3.8 | So sánh bốn phương pháp collusion và khoảng tin cậy bootstrap | `images/3_8.png` | 3482x1495 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 79 | Hình 3.9 | Mạng lưới gian lận 200 node với phân cộng đồng Louvain | `images/3_9.png` | 2617x2461 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 111 | Hình 3.10 | Step load sáu API theo P95 và RPS | `images/3_10.png` | 2979x1539 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 115 | Hình 3.11 | Hành vi hồi phục sau spike 5→80→5 VU | `images/3_11.png` | 2679x1418 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 119 | Hình 3.12 | Soak 30 VU trong 5 phút và tài nguyên Docker | `images/3_12.png` | 3279x1629 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 142 | Hình 3.13 | Trang dashboard của Quản trị viên | `images/3_13.png` | 1440x900 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 144 | Hình 3.14 | Quản lý người dùng và vai trò của Quản trị viên | `images/3_14.png` | 1440x900 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 146 | Hình 3.15 | Giao diện tạo đề thi của Giảng viên | `images/3_15.png` | 1440x900 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 148 | Hình 3.16 | Kết quả phân tích trùng đáp án của Giảng viên | `images/3_16.png` | 1440x900 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 150 | Hình 3.17 | Pre-check camera và chia sẻ màn hình của Thí sinh | `images/3_17.png` | 1440x900 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 152 | Hình 3.18 | Giao diện làm bài và banner cảnh báo của Thí sinh | `images/3_18.png` | 1440x900 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 154 | Hình 3.19 | Trang kết quả và đối soát của Thí sinh | `images/3_19.png` | 1440x900 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 156 | Hình 3.20 | Danh sách phiên thi của Giám thị | `images/3_20.png` | 1440x900 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 158 | Hình 3.21 | Chi tiết phiên với webcam, snapshot và log vi phạm | `images/3_21.png` | 1440x900 | Có |
| `03_Chuong3_Xay_Dung_Va_Thu_Nghiem.md` | 160 | Hình 3.22 | Bảng điều khiển đối soát blockchain và tamper-proof | `images/3_22.png` | 1440x900 | Có |

**Kết quả kiểm tra:** 29/29 placeholder trỏ tới 29 PNG khác nhau trong `thesis_draft/images`; tất cả tồn tại, mở được bằng PIL và đúng định dạng PNG; 0 ảnh bị thiếu hoặc trùng tên; 0 ảnh mới được sinh ra. Các tệp gốc trong `report_pack` vẫn giữ nguyên làm nguồn đối chiếu.

Phase 9 đã cập nhật kết quả Soak sau cache trong Chương 3 và đồng bộ `images/3_12.png` với biểu đồ 300 DPI mới từ `report_pack`; dữ liệu thô nằm tại `phase9_soak_results.json`, `phase9_soak_samples.csv` và `phase9_docker_stats.csv`.

Bổ sung đối chiếu sau khi hoàn tất bản thảo: số FK trong `exam_db` đã được đếm lại từ JSON là 18 trên 15 bảng; các chỉ số collusion được tách thành bộ bootstrap đầy đủ (`ROC-AUC 0,9909`, `P@12 0,1667`) và benchmark rút gọn (`ROC-AUC 0,9876`, `P@12 0,75`); modularity được ghi là 0,7667 theo JSON với sai biệt 0,7628 ở một số bảng tổng hợp; dữ liệu thô Soak xác nhận toàn bộ 600 mẫu `answer_overlap` timeout. Các điểm này đã được phản ánh trong Chương 2 và Chương 3. Thống kê từ được tính lại sau khi rút gọn đường dẫn placeholder.

## 4. Kiểm tra tính nhất quán

- Bốn tác nhân được dùng xuyên suốt: Quản trị viên, Giảng viên, Giám thị, Thí sinh.
- Stack khớp thực tế: Java Spring Boot, Node.js/Express, Python FastAPI, React/Vite, PostgreSQL, Redis, Apache Kafka và Ganache `ExamRecord.sol`.
- Schema được trình bày theo nhóm bảng lõi, có ghi nhận 38 bảng, 383 cột và các FK/PK chính; không đổ danh sách thô 38 bảng.
- Bốn giới hạn được nêu rõ ở Chương 3 và Chương 4: YOLOv8n mAP@50 = 0,2929; MediaPipe >30° còn 65,07%; Eye Tracking `GroupKFold` AUC = 0,5811; latency drift của analytics-service cuối Soak 5 phút.
- Mỗi chương từ 1 đến 4 có mục kết luận riêng, lần lượt là 1.4, 2.5, 3.5 và 4.6. Chương 1.4, 2.5 và 3.5 dẫn sang chương kế tiếp; 4.6 kết luận toàn bản thảo.
