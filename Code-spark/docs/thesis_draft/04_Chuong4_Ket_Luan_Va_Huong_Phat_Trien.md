# Chương 4 — Kết luận và hướng phát triển

## 4.1. Các kết quả đạt được

Đề tài đã xây dựng IOES thành một nền tảng thi trực tuyến hoàn chỉnh cho bốn tác nhân người dùng trên baseline `fc0cd33`. Hệ thống gồm frontend React/Vite, gateway và các dịch vụ Spring Boot, các dịch vụ Node.js/Express, dịch vụ AI Python FastAPI, PostgreSQL, Redis, Apache Kafka và Ganache, với schema `exam_db` gồm 38 bảng thật. Luồng nghiệp vụ được thông suốt từ tạo đề theo ma trận Bloom, trộn đề và lưu seed, pre-check camera/toàn màn hình, làm bài và chụp ảnh màn hình mỗi 5 giây, giám thị vi phạm, nộp bài, chấm điểm đến đối soát blockchain.

Về dữ liệu và AI, sáu bộ dữ liệu tổng cộng 143.691 tệp và 2.461,18 MB đã được kiểm kê, làm sạch và chia theo phương pháp phù hợp từng bài toán. ResNet18 đạt test macro-F1 = 0,8818; `TemporalDebouncer` giảm cảnh báo giả từ 87 xuống 0 mà vẫn giữ 12 sự kiện thật; Ability-Conditioned Wrong-Answer Z-score đạt ROC-AUC = 0,9909 với CI 95% [0,9225–1,0000] và có khả năng xếp 9/12 cặp gian lận vào top-12 trong benchmark rút gọn. Các chỉ số này chứng minh các thành phần được thiết kế có thể huấn luyện, đánh giá và tích hợp vào hệ thống thật.

Về bảo đảm chất lượng, hệ thống đạt 474/474 ca kiểm thử, không có ca fail hay skip; smoke regression giữ 26/26 và verify-fixes giữ 18/18; sáu lỗi tiêu biểu đã được phân tích nguyên nhân và khắc phục. Kiểm thử bảo mật xác nhận JWT chống được token thiếu, sai chữ ký, sửa payload và `alg=none`, RBAC từ chối truy cập trái phép bằng 403, và cơ chế tamper-proof trả `verified=true → false → true` khi điểm bị sửa rồi khôi phục. Kiểm thử tải Step và Spike cho thấy hệ thống hồi phục P95 về 76,36 ms sau spike; đồng thời Soak chỉ ra rõ điểm cần tối ưu ở analytics-service.

Về tính trung thực khoa học, đề tài công bố cả kết quả mạnh và bốn giới hạn có số liệu, không che giấu các chỉ số thấp hay lỗi hiệu năng. Mọi số liệu đều có artifact gốc trong `Code-spark/docs/report_pack/`; bản thảo này chỉ chọn lọc và tổng hợp, không tạo số liệu mới.

## 4.2. Đóng góp chính của đề tài

**Thứ nhất, tích hợp trọn vẹn luồng thi với giám sát và đối soát trong cùng một hệ thống.** Thay vì chỉ xây dựng một mô hình nhận diện độc lập, đề tài nối các khâu quản trị, soạn đề, trộn đề, làm bài, giám sát, phân tích sau thi và đối soát blockchain. Mỗi khâu có endpoint, bảng dữ liệu và ca kiểm thử tương ứng, tạo thành chuỗi có thể truy vết.

**Thứ hai, đề xuất pipeline giám sát đa tín hiệu có lớp lọc thời gian.** YOLOv8n phát hiện hành vi, ResNet18 phân loại, MediaPipe FaceMesh và `solvePnP` ước lượng tư thế đầu 3D, còn `TemporalDebouncer` triệt tiêu dao động ngắn. Kết quả ablation FP 87 → 0 cho thấy bản chất của vấn đề không nằm ở một bộ classifier lớn hơn mà ở việc kết hợp tín hiệu và xử lý theo thời gian. Việc tách từng thành phần cũng cho phép đo độ trễ và thay trọng số riêng lẻ.

**Thứ ba, cải tiến phát hiện thông đồng bằng chuẩn hóa theo năng lực thí sinh.** Z-score trên tập câu cùng sai phân biệt được trường hợp hai thí sinh cùng yếu với trường hợp cùng sai một câu khó. Phân tích mạng lưới bổ sung góc nhìn cụm, giúp chuyển từ danh sách cặp sang ưu tiên điều tra theo cộng đồng.

**Thứ tư, bảo đảm toàn vẹn kết quả bằng hai lớp hash và đối soát ba lớp.** SHA-256 ngoài chuỗi và keccak256 trong `ExamRecord.sol` tạo bằng chứng độc lập với cơ sở dữ liệu. Kịch bản sửa điểm chứng minh hệ thống phát hiện được thay đổi trực tiếp vào DB mà không cần tin vào nhật ký ứng dụng.

**Thứ năm, công bố bộ thực nghiệm có khả năng tái tạo.** Seed 42, cấu hình phần cứng/phần mềm, script huấn luyện, 15 biểu đồ và bảy sơ đồ được lưu kèm kho tài liệu. Việc ghi rõ hạn chế giúp các công trình sau có điểm xuất phát trung thực thay vì phải kiểm chứng lại từ đầu.

## 4.3. Hạn chế còn tồn tại

**Hạn chế 1 — YOLOv8n bị giới hạn bởi dữ liệu sau loại trùng.** Tập gốc có 656 ảnh nhưng 586 ảnh trùng MD5, cộng với một ảnh thiếu nhãn và hai nhãn mồ côi; sau stratified 80/20 chỉ còn 69 ảnh duy nhất. Hệ quả là mAP@50 = 0,2929, mAP@50-95 = 0,1165, Precision/Recall = 0,4123/0,2040, và hai lớp `looking around`, `sharing answers` có F1 = 0. Đây là giới hạn dữ liệu, không phải lỗi runtime; hệ thống vẫn chạy pipeline thật nhưng chưa đủ tin cậy để tự động kết luận từng hành vi.

**Hạn chế 2 — MediaPipe suy giảm ở góc đầu lớn.** Trên 4.002 ảnh HPE-360, tỷ lệ phát hiện mặt tổng là 82,26%, nhưng giảm từ 92,20% ở dải 0–15° xuống 65,07% ở dải lớn hơn 30°, trong khi MAE yaw tăng từ 9,86° lên 13,15°. Ngưỡng 30°/25°/25° và debounce giúp giảm cảnh báo sai nhưng chưa giải quyết được việc mất landmark khi thí sinh quay đầu mạnh hoặc nghiêng ra khỏi khung hình.

**Hạn chế 3 — Eye tracking theo GroupKFold vẫn yếu.** Dù đã dùng 18 đặc trưng, 14.349 cửa sổ và chiến lược `GroupKFold(5)` theo thí sinh, mô hình HistGradientBoosting chỉ đạt ROC-AUC = 0,5811 ± 0,0341, so với baseline 0,5182. Dữ liệu được thu trong điều kiện phòng lab với thiết bị Tobii, chưa kiểm chứng trên webcam phổ thông. Vì vậy gaze chỉ được phép dùng như tín hiệu hỗ trợ trong kiến trúc đa tín hiệu.

**Hạn chế 4 — Latency drift của analytics-service trong Soak Test.** Ở kịch bản 30 VU trong 300 giây, `login` và `exams` giữ 0% lỗi và RPS ổn định, nhưng `answer_overlap` có P95 khoảng 15.030 ms và 100% timeout ở các mẫu cuối. Dù Step ở 10 VU từng ghi nhận P95 318,92 ms, kết quả Soak cho thấy đường xử lý analytics chưa sẵn sàng cho tải liên tục năm phút. Nguyên nhân được xác định là latency drift hoặc căng thẳng connection-pool; đề tài chưa có bằng chứng về rò rỉ bộ nhớ ở gateway và identity, cũng chưa chạy lại Soak sau khi áp dụng cache và xử lý bất đồng bộ.

Ngoài bốn hạn chế bắt buộc nêu trên, đề tài cũng chưa đo gas khi triển khai `ExamRecord.sol` lên Polygon hoặc Mainnet. Toàn bộ thử nghiệm blockchain chạy trên Ganache cục bộ, nơi chi phí giao dịch không có ý nghĩa kinh tế, nên bản thảo không nêu con số chi phí thực tế.

## 4.4. Hướng phát triển trong tương lai

Trước hết, cần mở rộng và cân bằng dữ liệu hình ảnh. Việc thu thập thêm ảnh có nhãn cho `looking around` và `sharing answers`, kèm kiểm soát trùng MD5 ngay từ khâu thu thập, sẽ cho phép huấn luyện lại YOLOv8n với tập lớn hơn và đánh giá lại mAP@50. Các biến thể về ánh sáng, thiết bị và góc camera cần được đưa vào tập kiểm tra để tránh đánh giá lạc quan.

Thứ hai, head pose và eye tracking cần hiệu chuẩn cá nhân và tập dữ liệu đa thiết bị. Một mô hình gaze 3D có khoảng tin cậy, kết hợp muộn theo độ tin cậy giữa head pose, gaze và màn hình, sẽ phù hợp hơn so với việc cố định ngưỡng 30°/25°/25° cho mọi thí sinh. Tín hiệu âm thanh có thể được bổ sung nếu khung pháp lý và chính sách quyền riêng tư cho phép.

Thứ ba, phát hiện thông đồng nên phát triển từ xếp hạng sang kiểm định giả thuyết. Mô hình chuỗi thời gian theo thứ tự câu, graph neural network trên mạng lưới gian lận và cơ chế bảo vệ dữ liệu giữa các cơ sở đào tạo sẽ giúp tăng độ tin cậy mà không tập trung dữ liệu cá nhân thô về một máy chủ.

Thứ tư, analytics-service cần được tối ưu trước khi triển khai quy mô lớn. Hướng cụ thể là cache kết quả `answer-overlap` theo `examId`, chuyển tính toán sang tác vụ bất đồng bộ với hàng đợi Kafka, giới hạn kích thước cặp được chấm điểm và đo lại Step/Spike/Soak sau khi áp dụng. Mục tiêu là chứng minh P95 ổn định trong toàn bộ khoảng 300 giây thay vì chỉ ở các mẫu đầu.

Thứ năm, blockchain cần được thử nghiệm trên môi trường có chi phí thật. Công việc gồm triển khai lại `ExamRecord.sol`, cấu hình RPC và chain ID, quản lý khóa bằng KMS/HSM, đo gas cho các hàm trọng yếu và gom nhiều hash thành Merkle root để giảm chi phí. Ảnh và log bằng chứng có thể lưu trên IPFS kèm CID, chỉ neo hash trên chuỗi.

Cuối cùng, cần bổ sung cơ chế giải thích và khiếu nại cho thí sinh. Mỗi cảnh báo hoặc điểm bất thường nên kèm tín hiệu đầu vào, ngưỡng áp dụng và đường dẫn để Giám thị phê duyệt hoặc bác bỏ. Điều này vừa tăng tính minh bạch, vừa bảo đảm hệ thống hỗ trợ con người thay vì thay thế hoàn toàn phán đoán của giám thị.

## 4.5. Tài liệu tham khảo

[1] L. W. Anderson and D. R. Krathwohl, *A Taxonomy for Learning, Teaching, and Assessing: A Revision of Bloom's Taxonomy of Educational Objectives*. New York, NY, USA: Longman, 2001.

[2] V. D. Blondel, J.-L. Guillaume, R. Lambiotte, and E. Lefebvre, “Fast unfolding of communities in large networks,” *Journal of Statistical Mechanics: Theory and Experiment*, vol. 2008, no. 10, art. P10008, 2008, doi: 10.1088/1742-5468/2008/10/P10008.

[3] V. Buterin, “Ethereum white paper: A next-generation smart contract and decentralized application platform,” 2014. [Online]. Available: https://ethereum.org/en/whitepaper/

[4] Y. Kartynnik, A. Ablavatski, I. Grishchenko, and M. Grundmann, “Real-time facial surface geometry from monocular video on mobile GPUs,” *arXiv:1907.06724*, 2019.

[5] G. Ke, Q. Meng, T. Finley, T. Wang, W. Chen, W. Ma, Q. Ye, and T.-Y. Liu, “LightGBM: A highly efficient gradient boosting decision tree,” in *Advances in Neural Information Processing Systems*, vol. 30, 2017, pp. 3146–3154.

[6] V. Lepetit, F. Moreno-Noguer, and P. Fua, “EPnP: An accurate O(n) solution to the PnP problem,” *International Journal of Computer Vision*, vol. 81, no. 2, pp. 155–166, 2009, doi: 10.1007/s11263-008-0152-6.

[7] S. Li, C. Zhang, X. Huang, W. Xian, M. Li, and C. Lee, “HPE-360: A large-scale dataset for 360-degree head pose estimation,” *arXiv:2402.18320*, 2024.

[8] F. Pedregosa *et al.*, “Scikit-learn: Machine learning in Python,” *Journal of Machine Learning Research*, vol. 12, pp. 2825–2830, 2011.

[9] Ultralytics, “YOLOv8 documentation,” 2023. [Online]. Available: https://docs.ultralytics.com/

[10] Ethereum Foundation, “Solidity documentation: keccak256 and ABI encoding,” 2023. [Online]. Available: https://docs.soliditylang.org/

[11] I. Goodfellow, Y. Bengio, and A. Courville, *Deep Learning*. Cambridge, MA, USA: MIT Press, 2016.

[12] GitHub, “IOES — Online Examination System,” repository và report_pack tại baseline `fc0cd33`, 2026. [Online]. Available: https://github.com/son01012004/ioes-online-exam-platform

[13] Nguyễn Hoàng Sơn, “User stories, SRS, SDD và STD của hệ thống IOES,” *Code-spark/docs/report_pack*, 2026.

[14] Nguyễn Hoàng Sơn, “Dataset descriptions, AI evaluation và Phase 5 training summary,” *Code-spark/docs/report_pack*, 2026.

[15] Nguyễn Hoàng Sơn, “Phase 6 summary, security extended report và Phase 7 load/spike/soak report,” *Code-spark/docs/report_pack*, 2026.

## 4.6. Kết luận chương 4

Chương 4 khép lại bản thảo bằng cách tổng hợp kết quả đã kiểm chứng ở Chương 3 thành năm nhóm đóng góp và bốn hạn chế có số liệu. Các hướng phát triển được suy ra trực tiếp từ giới hạn đã đo: mở rộng dữ liệu cho YOLO, hiệu chuẩn head pose và gaze, chuyển collusion sang kiểm định có giải thích, tối ưu analytics bằng cache và tác vụ bất đồng bộ, đồng thời đo gas trên chuỗi thật. Những nhiệm vụ này tạo thành chương trình nghị sự cụ thể cho giai đoạn tiếp theo của IOES.
