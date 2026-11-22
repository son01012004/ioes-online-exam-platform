# File Excel mẫu — Nhập câu hỏi & Nhập đề thi

Thư mục này chứa sẵn các file `.xlsx` dùng để kiểm thử chức năng **Nhập câu hỏi từ Excel** và **Nhập đề thi từ Excel** trong trang Quản lý đề thi (Admin).

## Danh sách file

| File | Dùng cho màn hình | Nội dung |
| --- | --- | --- |
| `Cau_hoi_Co_so_du_lieu.xlsx` | Nhập câu hỏi từ Excel | 30 câu hỏi môn **Cơ sở dữ liệu** |
| `Cau_hoi_Lap_trinh_Web.xlsx` | Nhập câu hỏi từ Excel | 30 câu hỏi môn **Lập trình Web** |
| `Cau_hoi_Lap_trinh_huong_doi_tuong.xlsx` | Nhập câu hỏi từ Excel | 30 câu hỏi môn **Lập trình hướng đối tượng** |
| `Mau_nhap_de_thi.xlsx` | Nhập đề thi từ Excel | Mẫu 1 đề thi (Lập trình Web) |
| `Mau_nhap_de_thi_theo_mon_hoc.xlsx` | Nhập đề thi từ Excel | Mẫu 3 đề thi, mỗi môn một đề |

Mỗi file có 2 sheet: sheet đầu tiên chứa dữ liệu (hệ thống chỉ đọc sheet đầu tiên), sheet `Huong dan` mô tả chi tiết.

## Thứ tự thao tác

1. **Import câu hỏi trước.** Đề thi lấy câu hỏi ngẫu nhiên từ ngân hàng câu hỏi theo *tag*; nếu chưa import câu hỏi thì đề thi sẽ được tạo nhưng không gán được câu nào.
2. Vào **Quản lý đề thi → Nhập câu hỏi từ Excel**: chọn file câu hỏi, nhập **Môn học** (bắt buộc), bỏ trống ô Tags, bấm *Import câu hỏi*.
3. Vào **Quản lý đề thi → Nhập đề thi từ Excel**: chọn file đề thi, xem trước, xác nhận tạo.

## Môn học phải khớp tuyệt đối

Tên môn học khi import câu hỏi được lưu thành **tag** của câu hỏi. Cột `Mon hoc` trong file đề thi được dùng để tìm câu hỏi theo đúng tag đó, nên phải **giống nhau cả dấu và cả chữ hoa/thường**:

| File câu hỏi | Nhập Môn học = | Mon hoc trong file đề thi |
| --- | --- | --- |
| `Cau_hoi_Co_so_du_lieu.xlsx` | `Cơ sở dữ liệu` | `Cơ sở dữ liệu` |
| `Cau_hoi_Lap_trinh_Web.xlsx` | `Lập trình Web` | `Lập trình Web` |
| `Cau_hoi_Lap_trinh_huong_doi_tuong.xlsx` | `Lập trình hướng đối tượng` | `Lập trình hướng đối tượng` |

Nếu nhập nhiều tag, ngăn cách bằng dấu phẩy và **không có khoảng trắng** (`Java,Programming`) vì server tách tag bằng `split(",")` không trim.

## Định dạng file câu hỏi

Sheet đầu tiên, dòng 1 là header:

| Cột | Ý nghĩa | Bắt buộc |
| --- | --- | --- |
| A | STT (số thứ tự) | Không |
| B | Nội dung câu hỏi | Có |
| C | Đáp án A | Nên có |
| D | Đáp án B | Nên có |
| E | Đáp án C | Nên có |
| F | Đáp án D | Nên có |
| G | Đáp án đúng: `A`/`B`/`C`/`D` (khuyến nghị) hoặc nguyên văn đáp án đúng | Có |

Câu hỏi được lưu với điểm mặc định 10, độ khó 5, loại `MULTIPLE_CHOICE`. Import lại file đã có trong hệ thống vẫn tạo câu mới (hệ thống không tự bỏ trùng).

## Định dạng file đề thi

Sheet đầu tiên, dòng 1 là header, giữ nguyên tên cột:

`Tieu de` | `Mo ta` | `Mon hoc` | `Loai bai thi` | `So cau hoi` | `Thoi gian (phut)` | `Tong diem` | `Diem dat` | `Do kho` | `Trang thai` | `So lan thi toi da` | `Xem lai cau hoi` | `Tron cau hoi` | `Hien thi ket qua`

Giá trị hợp lệ:

- `Loai bai thi`: `Luyen tap` | `Kiem tra` | `Giua ky` | `Cuoi ky` | `Bai tap`
- `Do kho`: `De` | `Trung binh` | `Kho`
- `Trang thai`: `Nhap` | `Da xuat ban`
- `Xem lai cau hoi`, `Tron cau hoi`, `Hien thi ket qua`: `Co` | `Khong`

Trường bắt buộc: `Tieu de`, `Mon hoc`, `So cau hoi`, `Thoi gian (phut)`.

`So cau hoi` không được vượt quá số câu hỏi đã import của môn đó, nếu không đề thi sẽ không gán được câu hỏi và hiện cảnh báo.

## Đã kiểm thử

- Import 3 file câu hỏi qua `POST /questions/import-excel`: mỗi file `imported = 30`, `skipped = 0`, `errors = 0`.
- Tạo đề thi mẫu "Lập trình Web" (30 câu) và gán câu hỏi theo tag: `exam_questions` nhận đủ 30 câu, `correctAnswer` trong DB khớp với cột G.
