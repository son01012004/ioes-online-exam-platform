#!/usr/bin/env python3
"""
Sinh file Excel mẫu cho ngân hàng câu hỏi demo (đúng chuẩn 9 cột A-I mà
exam-service đọc khi import).

Cấu trúc cột (khớp QuestionImportService.parseRow):
    A (0) STT
    B (1) Câu hỏi
    C (2) Đáp án A
    D (3) Đáp án B
    E (4) Đáp án C
    F (5) Đáp án D
    G (6) Đáp án đúng  (A/B/C/D hoặc chính xác nội dung đáp án)
    H (7) Độ khó      (1-10, tuỳ chọn — mặc định 5)
    I (8) Mức độ Bloom (REMEMBER/UNDERSTAND/APPLY/ANALYZE, tuỳ chọn)

Chạy:  python3 Code-spark/scripts/generate_demo_excel.py
"""

import os

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

OUTPUT_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "docs", "demo-kit", "ngan-hang-cau-hoi-mau.xlsx",
)

HEADERS = [
    "STT", "Câu hỏi", "Đáp án A", "Đáp án B", "Đáp án C", "Đáp án D",
    "Đáp án đúng", "Độ khó", "Mức độ nhận thức",
]

# (câu hỏi, A, B, C, D, đáp án đúng, độ khó, mức độ Bloom)
ROWS = [
    # ---------- REMEMBER (Ghi nhớ) — 4 câu, độ khó 2-3 ----------
    (
        "Trong mô hình AI, thuật ngữ 'Machine Learning' được định nghĩa như thế nào?",
        "Một nhánh của AI cho phép hệ thống học quy luật từ dữ liệu thay vì được lập trình tường minh",
        "Một thuật toán tuyến tính dùng để dự đoán kết quả",
        "Một ngôn ngữ lập trình dùng để huấn luyện mô hình",
        "Một kiến trúc phần cứng chuyên dụng cho AI",
        "A", 2, "REMEMBER",
    ),
    (
        "Trong quy trình phát triển phần mềm, 'CI/CD' viết tắt cho những khái niệm nào?",
        "Continuous Integration và Continuous Deployment",
        "Customer Interface và Client Design",
        "Code Inspection và Change Documentation",
        "Component Isolation và Cloud Deployment",
        "A", 2, "REMEMBER",
    ),
    (
        "Định nghĩa nào mô tả đúng 'Open Source'?",
        "Mã nguồn được công bố để mọi người đọc, sửa và phát hành theo giấy phép cụ thể",
        "Mã nguồn do một công ty duy nhất sở hữu và bán theo giá",
        "Phần mềm chạy được mà không cần cài đặt lên máy tính",
        "Phần mềm chỉ dùng để học tập trong môi trường trường học",
        "A", 2, "REMEMBER",
    ),
    (
        "Trong an toàn thông tin, 'Hash' là khái niệm nào?",
        "Hàm biến dữ liệu tùy ý thành chuỗi đầu ra có độ dài cố định",
        "Một thuật toán mã hoá đối xứng dùng khóa công khai",
        "Một giao thức truyền dữ liệu qua mạng LAN",
        "Một cơ chế sao lưu dữ liệu định kỳ",
        "A", 3, "REMEMBER",
    ),

    # ---------- UNDERSTAND (Thông hiểu) — 4 câu, độ khó 4-5 ----------
    (
        "Vì sao nguyên tắc Open/Close được coi là đặc trưng của thiết kế hướng đối tượng tốt?",
        "Phần mềm dễ mở rộng với thay đổi mới nhưng không cần sửa các module đã hoạt động",
        "Phần mềm luôn chạy nhanh hơn khi có nhiều class hơn",
        "Phần mềm không cần viết unit test cho các module mới",
        "Phần mềm chỉ hỗ trợ một hệ điều hành duy nhất",
        "A", 4, "UNDERSTAND",
    ),
    (
        "Giải thích vì sao cơ chế chống trùng lặp (anti-replay) là cần thiết trong giao thức xác thực?",
        "Chống kẻ tấn công phát lại gói tin đã bị bắt trước đó để giành quyền truy cập",
        "Giúp nén dữ liệu trước khi truyền qua mạng băng thông rộng",
        "Tăng tốc độ xử lý đồng thời của máy chủ",
        "Đảm bảo dữ liệu luôn được mã hoá theo chuẩn AES",
        "A", 5, "UNDERSTAND",
    ),
    (
        "Điểm khác biệt căn bản giữa 'AI y tế' và 'AI trong chẩn đoán hình ảnh' là gì?",
        "AI y tế dùng dữ liệu bệnh án, triệu chứng để hỗ trợ quyết định lâm sàng; AI chẩn đoán hình ảnh tập trung phân tích pixel",
        "AI y tế không dùng mô hình học máy; AI chẩn đoán hình ảnh dùng mô hình học máy",
        "AI y tế chỉ hoạt động trên thiết bị y tế; AI chẩn đoán hình ảnh chạy trên điện thoại",
        "Hai lĩnh vực này thực chất là một, chỉ khác tên gọi tiếng Việt",
        "A", 4, "UNDERSTAND",
    ),
    (
        "Ý nghĩa của việc 'tách lớp' (layered architecture) trong phát triển phần mềm là gì?",
        "Mỗi lớp chỉ quan tâm lớp kế bên qua giao diện, giảm ràng buộc giữa các thành phần",
        "Chương trình được chia thành nhiều tệp để dễ quản lý mã nguồn",
        "Mỗi lớp phải chạy trên một máy chủ riêng biệt",
        "Lớp trên cùng chứa toàn bộ logic xử lý nghiệp vụ",
        "A", 4, "UNDERSTAND",
    ),

    # ---------- APPLY (Vận dụng) — 4 câu, độ khó 5-6 ----------
    (
        "Một đội dự án cần triển khai 10.000 yêu cầu/giây với độ trễ dưới 100ms. Giải pháp nào phù hợp nhất?",
        "Hệ thống phân tán có cache phân tầng và cân bằng tải, tách DB đọc/ghi",
        "Một máy chủ đơn lẻ với ổ SSD và cơ sở dữ liệu quan hệ",
        "Tăng số luồng xử lý trên một máy chủ đơn lẻ, giữ nguyên kiến trúc",
        "Lưu toàn bộ dữ liệu vào biến trong bộ nhớ của ứng dụng web",
        "A", 6, "APPLY",
    ),
    (
        "Khi gặp lỗi 'NullPointerException' khi đọc thuộc tính của đối tượng từ API, bạn nên xử lý thế nào?",
        "Kiểm tra null trước khi truy cập và dùng Optional/default value khi phù hợp",
        "Bọc toàn bộ khối mã trong try-catch rồi nuốt mọi lỗi",
        "Tăng bộ nhớ heap của JVM để giảm khả năng gặp lỗi",
        "Khởi động lại toàn bộ ứng dụng mỗi khi gặp lỗi",
        "A", 5, "APPLY",
    ),
    (
        "Chọn cách tối ưu truy vấn SQL phù hợp nhất cho bảng đơn hàng có 5 triệu bản ghi, truy vấn lọc theo khách hàng và ngày đặt hàng?",
        "Tạo chỉ mục phức hợp trên (customer_id, order_date) và giới hạn phạm vi ngày",
        "Thêm chỉ mục riêng biệt trên từng cột và quét toàn bộ bảng mỗi lần",
        "Tăng `max_connections` của cơ sở dữ liệu để chạy song song nhiều truy vấn",
        "Chuyển toàn bộ dữ liệu sang cơ sở dữ liệu NoSQL không có lược đồ",
        "A", 6, "APPLY",
    ),
    (
        "Khi triển khai mô hình phát hiện gian lận, bạn sẽ dùng cách chia tập dữ liệu nào để tránh rò rỉ thông tin từ tập kiểm thử?",
        "Chia theo thời gian, dùng tập huấn luyện cũ hơn và tập kiểm thử là dữ liệu mới hơn",
        "Chia ngẫu nhiên toàn bộ dữ liệu thành hai tập bằng nhau",
        "Dùng toàn bộ dữ liệu để huấn luyện rồi đánh giá trên chính tập đó",
        "Chỉ giữ lại các mẫu gian lận vì đó là dữ liệu quan trọng nhất",
        "A", 5, "APPLY",
    ),

    # ---------- ANALYZE (Phân tích) — 4 câu, độ khó 7-8 ----------
    (
        "Một mô hình phân loại đạt accuracy 99% nhưng recall của lớp gian lận chỉ 12%. Nhận định nào đúng nhất?",
        "Mô hình thiên lệch dự đoán 'không gian lận' — với lớp hiếm, độ chính xác tổng thể che giấu việc bỏ sót hầu hết gian lận",
        "Mô hình hoạt động tốt vì accuracy 99% là chỉ số quan trọng nhất",
        "Dữ liệu huấn luyện bị nhiễm nhãn nên toàn bộ kết quả đều không đáng tin",
        "Recall thấp là do lớp gian lận có quá nhiều mẫu nên độ khó học cao hơn",
        "A", 8, "ANALYZE",
    ),
    (
        "Trong kiểm thử phần mềm, tại sao nhiều đội chọn kiểm thử tự động theo API thay vì kiểm thử giao diện end-to-end?",
        "API ổn định hơn, chạy nhanh và ít bị ảnh hưởng bởi thay đổi UI nên phù hợp để chạy liên tục trong CI",
        "Kiểm thử giao diện luôn cho kết quả không chính xác nên không dùng được",
        "Kiểm thử API không cần môi trường giống production nên tiết kiệm chi phí hơn",
        "Kiểm thử API có thể thay thế hoàn toàn kiểm thử giao diện trong mọi dự án",
        "A", 7, "ANALYZE",
    ),
    (
        "Hệ thống ghi nhận kết quả thi gặp hiện tượng: khi tải lại trang, đáp án đã chọn trước đó bị mất một phần. Nguyên nhân khả dĩ nhất?",
        "Đáp án chỉ nằm trong state phía client và chưa được ghi xuống server định kỳ, nên lần tải lại khôi phục từ dữ liệu cũ",
        "Trình duyệt chặn cookie nên không giữ được phiên đăng nhập",
        "Server luôn trả về danh sách câu hỏi mới nhất không kèm đáp án",
        "Cơ sở dữ liệu bị mất kết nối trong thời gian thi",
        "A", 7, "ANALYZE",
    ),
    (
        "Với hệ thống chấm điểm trên blockchain nhằm chống sửa đổi kết quả, điểm yếu cốt lõi của thiết kế này là gì?",
        "Tính bất biến không bảo đảm tính đúng — dữ liệu đầu vào sai vẫn được ghi vào chuỗi một cách bất khả xóa",
        "Blockchain không thể lưu trữ dữ liệu dạng văn bản",
        "Chi phí ghi dữ liệu lên blockchain luôn cao hơn toàn bộ hạ tầng server truyền thống",
        "Blockchain không hỗ trợ xác thực chữ ký số",
        "A", 8, "ANALYZE",
    ),
]


def build_workbook() -> Workbook:
    wb = Workbook()
    ws = wb.active
    ws.title = "Ngan hang cau hoi"

    header_fill = PatternFill("solid", fgColor="1F3A5F")
    header_font = Font(name="Calibri", size=12, bold=True, color="FFFFFF")
    thin = Side(style="thin", color="BFC9D4")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    bloom_fill = {
        "REMEMBER": PatternFill("solid", fgColor="E8F1FB"),
        "UNDERSTAND": PatternFill("solid", fgColor="E7F6EC"),
        "APPLY": PatternFill("solid", fgColor="FFF4E0"),
        "ANALYZE": PatternFill("solid", fgColor="FDE8EC"),
    }

    for col, header in enumerate(HEADERS, start=1):
        cell = ws.cell(row=1, column=col, value=header)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = border

    for idx, row in enumerate(ROWS, start=1):
        question, opt_a, opt_b, opt_c, opt_d, answer, difficulty, bloom = row
        values = [idx, question, opt_a, opt_b, opt_c, opt_d, answer, difficulty, bloom]
        for col, value in enumerate(values, start=1):
            cell = ws.cell(row=idx + 1, column=col, value=value)
            cell.border = border
            cell.alignment = Alignment(
                horizontal="center" if col in (1, 7, 8, 9) else "left",
                vertical="center",
                wrap_text=col == 2,
            )
            if col == 9:
                cell.fill = bloom_fill[bloom]
                cell.font = Font(bold=True)
            if col == 7:
                cell.font = Font(bold=True, color="B3261E")

    widths = [6, 62, 34, 34, 34, 34, 12, 10, 22]
    for col, width in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(col)].width = width

    ws.row_dimensions[1].height = 30
    for r in range(2, len(ROWS) + 2):
        ws.row_dimensions[r].height = 58

    ws.freeze_panes = "B2"
    ws.auto_filter.ref = f"A1:I{len(ROWS) + 1}"

    return wb


def main() -> None:
    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    build_workbook().save(OUTPUT_PATH)
    print(f"Đã tạo: {OUTPUT_PATH}")
    print(f"Số câu hỏi: {len(ROWS)}")
    for level in ("REMEMBER", "UNDERSTAND", "APPLY", "ANALYZE"):
        count = sum(1 for row in ROWS if row[7] == level)
        print(f"  {level:<11}: {count} câu")


if __name__ == "__main__":
    main()
