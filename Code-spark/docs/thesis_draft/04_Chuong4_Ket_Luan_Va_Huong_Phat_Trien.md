# Chương 4 — Kết luận và hướng phát triển

## 4.1. Các kết quả đạt được

Đề tài đã xây dựng IOES thành một nền tảng thi trực tuyến hoàn chỉnh cho bốn tác nhân người dùng trên baseline `bb045c2` (tag `v1.2-secfix`). Hệ thống gồm frontend React/Vite, gateway và các dịch vụ Spring Boot, các dịch vụ Node.js/Express, dịch vụ AI Python FastAPI, PostgreSQL, Redis, Apache Kafka và Ganache, với schema `exam_db` gồm 38 bảng thật. Luồng nghiệp vụ được thông suốt từ tạo đề theo ma trận Bloom, trộn đề và lưu seed, pre-check camera/toàn màn hình, làm bài và chụp ảnh màn hình mỗi 5 giây, giám sát vi phạm, nộp bài, chấm điểm đến đối soát blockchain.

Về dữ liệu và AI, sáu bộ dữ liệu tổng cộng 143.691 tệp và 2.461,18 MB đã được kiểm kê, làm sạch và chia theo phương pháp phù hợp từng bài toán; bộ HPE-360 [11] được dùng để đánh giá tư thế đầu theo ba dải góc. ResNet18 [8] đạt test macro-F1 = 0,8818; `TemporalDebouncer` giảm cảnh báo giả từ 87 xuống 0 mà vẫn giữ 12 sự kiện thật; Ability-Conditioned Wrong-Answer Z-score [16] đạt ROC-AUC = 0,9909 với CI 95% [0,9225–1,0000] trên dữ liệu mô phỏng có 12 cặp gian lận được cấy sẵn. Trong đánh giá bootstrap đầy đủ 179.700 cặp, P@12 = 0,1667 được dùng làm kết quả chính; P@12 = 0,75 (9/12) của benchmark rút gọn chỉ là đối chiếu. Các chỉ số này chứng minh thành phần được thiết kế có thể huấn luyện, đánh giá và tích hợp, nhưng chưa khái quát hóa cho mọi kỳ thi thực tế.

Về bảo đảm chất lượng, hệ thống đạt 474/474 ca kiểm thử, không có ca fail hay skip; smoke regression giữ 26/26 và verify-fixes giữ 18/18; sáu lỗi tiêu biểu đã được phân tích nguyên nhân và khắc phục. Kiểm thử bảo mật xác nhận JWT chống được token thiếu, sai chữ ký, sửa payload và `alg=none`, RBAC từ chối truy cập trái phép bằng 403, và cơ chế tamper-proof trả `verified=true → false → true` khi điểm bị sửa rồi khôi phục. Kiểm thử tải Step và Spike cho thấy hệ thống hồi phục P95 về 76,36 ms sau spike. Soak ban đầu chỉ ra điểm nghẽn ở analytics-service với error rate 100% và P95 15.030,11 ms; sau khi thêm cache TTL 60 giây, error rate về 0%, P95 còn 48,19 ms và RPS giữ ổn định ở 30.

Về tính trung thực khoa học, đề tài công bố cả kết quả mạnh và bốn giới hạn có số liệu, không che giấu các chỉ số thấp hay lỗi hiệu năng. Mọi số liệu đều có artifact gốc trong phụ lục thực nghiệm nội bộ của dự án; bản thảo này chỉ chọn lọc và tổng hợp, không tạo số liệu mới.

## 4.2. Đóng góp chính của đề tài

**Thứ nhất, tích hợp trọn vẹn luồng thi với giám sát và đối soát trong cùng một hệ thống.** Thay vì chỉ xây dựng một mô hình nhận diện độc lập, đề tài nối các khâu quản trị, soạn đề, trộn đề, làm bài, giám sát, phân tích sau thi và đối soát blockchain. Mỗi khâu có endpoint, bảng dữ liệu và ca kiểm thử tương ứng, tạo thành chuỗi có thể truy vết.

**Thứ hai, đề xuất pipeline giám sát đa tín hiệu có lớp lọc thời gian.** YOLOv8n [6], [7] phát hiện hành vi như một tín hiệu phụ trợ, ResNet18 [8] phân loại, MediaPipe FaceMesh [9] và `solvePnP` [10] ước lượng tư thế đầu 3D, còn `TemporalDebouncer` triệt tiêu dao động ngắn. Kết quả ablation FP 87 → 0 cho thấy bản chất của vấn đề không nằm ở một bộ classifier lớn hơn mà ở việc kết hợp tín hiệu và xử lý theo thời gian. Việc tách từng thành phần cũng cho phép đo độ trễ và thay trọng số riêng lẻ.

**Thứ ba, cải tiến phát hiện thông đồng bằng chuẩn hóa theo năng lực Thí sinh.** Phát hiện sao chép đáp án có nền tảng là K-index [16]; Z-score trên tập câu cùng sai phân biệt được trường hợp hai Thí sinh cùng yếu với trường hợp cùng sai một câu khó. Phân tích cộng đồng Louvain [2] và PageRank [3] bổ sung góc nhìn cụm, giúp chuyển từ danh sách cặp sang ưu tiên điều tra.

**Thứ tư, bảo đảm toàn vẹn kết quả bằng hai lớp hash và đối soát ba lớp.** SHA-256 ngoài chuỗi và keccak256 trong `ExamRecord.sol` [4], [5] tạo bằng chứng đối soát độc lập với cơ sở dữ liệu, đặc biệt khi DBA hoặc quản trị ứng dụng có quyền sửa log nội bộ. Kịch bản sửa điểm chứng minh hệ thống phát hiện được thay đổi trực tiếp vào DB mà không cần tin vào nhật ký ứng dụng.

**Thứ năm, công bố bộ thực nghiệm có khả năng tái tạo.** Seed 42, cấu hình phần cứng/phần mềm, script huấn luyện, 15 biểu đồ và bảy sơ đồ được lưu kèm kho tài liệu. Việc ghi rõ hạn chế giúp các công trình sau có điểm xuất phát trung thực thay vì phải kiểm chứng lại từ đầu.

## 4.3. Hạn chế còn tồn tại

**Hạn chế 1 — YOLOv8n chỉ là tín hiệu phụ trợ do dữ liệu sau loại trùng.** Tập gốc có 656 ảnh nhưng 586 ảnh trùng MD5, cộng với một ảnh thiếu nhãn và hai nhãn mồ côi; sau stratified 80/20 chỉ còn 69 ảnh duy nhất. Hệ quả là mAP@50 = 0,2929, mAP@50-95 = 0,1165, Precision/Recall = 0,4123/0,2040, và hai lớp `looking around`, `sharing answers` có F1 = 0. Đây là giới hạn dữ liệu, không phải lỗi runtime; phát hiện đối tượng vì thế được dùng để gợi ý điều tra, không phải căn cứ duy nhất ra quyết định gian lận.

**Hạn chế 2 — MediaPipe suy giảm ở góc đầu lớn.** Trên 4.002 ảnh HPE-360, tỷ lệ phát hiện mặt tổng là 82,26%, nhưng giảm từ 92,20% ở dải 0–15° xuống 65,07% ở dải lớn hơn 30°, trong khi MAE yaw tăng từ 9,86° lên 13,15°. Ngưỡng 30°/25°/25° và debounce giúp giảm cảnh báo sai nhưng chưa giải quyết được việc mất landmark khi Thí sinh quay đầu mạnh hoặc nghiêng ra khỏi khung hình.

**Hạn chế 3 — Eye tracking theo GroupKFold mới chỉ là thực nghiệm đối chứng.** Dù đã dùng 18 đặc trưng, 14.349 cửa sổ và chiến lược `GroupKFold(5)` theo Thí sinh [17], mô hình HistGradientBoosting tương đương LightGBM [18] chỉ đạt ROC-AUC = 0,5811 ± 0,0341, so với baseline 0,5182. Dữ liệu được thu trong điều kiện phòng lab với thiết bị Tobii, tạo domain gap so với webcam phổ thông của IOES và chưa được hiệu chuẩn lại. Vì vậy gaze chỉ được dùng như tín hiệu phụ trợ trong kiến trúc đa tín hiệu.

**Hạn chế 4 — Analytics-service đã khắc phục điểm nghẽn ở một node và có fallback, chưa kiểm chứng multi-node.** Ở kịch bản Soak 30 VU trong 300 giây trước tối ưu, `answer_overlap` có P95 15.030,11 ms và 100% timeout. Phase 9 khắc phục bằng cache in-memory TTL 60 giây, tối đa 64 khóa; Soak chạy lại ghi nhận error rate 0%, P95 48,19 ms, P99 69,29 ms và 30 RPS. Bản kiểm chứng Docker bổ sung tầng Redis TTL 60 giây với khóa `analytics:answer_overlap:{examId}:{minShared}:{limit}`: MISS 336,9 ms rồi HIT 16,8 ms, và khi dừng Redis thì fallback in-memory vẫn giữ API 200 với MISS → HIT. `login` và `exams` cũng giữ 0% lỗi. Giới hạn còn lại là bộ nhớ đệm phân tán và invalidation giữa nhiều node analytics ở quy mô hàng nghìn Thí sinh chưa được kiểm chứng; đề tài cũng không có bằng chứng về rò rỉ bộ nhớ ở gateway hay identity.

Ngoài các hạn chế nêu trên, đề tài cũng chưa đo gas khi triển khai `ExamRecord.sol` lên Polygon hoặc Mainnet. Toàn bộ thử nghiệm blockchain chạy trên Ganache cục bộ [4], nơi chi phí giao dịch không có ý nghĩa kinh tế và các node không độc lập về mặt vận hành; bản thảo vì thế không nêu con số chi phí thực tế cũng như không khẳng định tính đối chứng đa bên đã được thiết lập.

Về triển khai, cả profile `infra` và `core` đã được kiểm chứng thực tế bằng `docker compose` trên Docker/containerd phiên bản mới: bốn Dockerfile Java multi-stage build thành công, tất cả service trong compose project `code-spark` đạt `Up (healthy)` và RAM khả dụng cuối là 6,9 GiB. Do đó không còn hạn chế về build `profile core`; `start-all-services.sh` chỉ được giữ làm phương án dự phòng cho các service phụ chạy trên host.

Về quyền riêng tư, hệ thống đã bổ sung checkbox đồng ý bắt buộc tại bước pre-check `/exam/:examId/pre-check` (giao diện `/pre-check`) trước khi Thí sinh chuyển sang `/exam/:examId/take` để bắt đầu thi, kèm cấu hình `RETENTION_DAYS=30` và script dọn dẹp `cleanup_expired_media.py` để xóa bản ghi cùng tệp ảnh trong `media_captures` quá 30 ngày (mặc định chạy `--dry-run`). Thiết kế này cũng chỉ neo hash lên chuỗi, không lưu ảnh gốc trên blockchain. Tuy nhiên, trước khi triển khai thực tế quy mô lớn vẫn cần hoàn thiện quy trình pháp lý bảo vệ dữ liệu cá nhân hiện hành, bao gồm căn cứ xử lý, thông báo cho Thí sinh, quyền truy cập/chỉnh sửa/xóa và lưu trữ nhật ký đồng ý.

Quét bảo mật mới ở mức cục bộ: image `eureka-server` sau vá còn 4 CRITICAL/12 HIGH chỉ có bản vá ở Spring Boot 3.5/4.0 (hoặc chưa có `FixedVersion` / thuộc toolchain base image), và chưa có pipeline CI/CD DevSecOps tự động; đây là hướng phát triển tiếp theo cùng với quản lý khóa ví bằng KMS/HSM.

## 4.4. Hướng phát triển trong tương lai

Trước hết, cần mở rộng và cân bằng dữ liệu hình ảnh. Việc thu thập thêm ảnh có nhãn cho `looking around` và `sharing answers`, kèm kiểm soát trùng MD5 ngay từ khâu thu thập, sẽ cho phép huấn luyện lại YOLOv8n với tập lớn hơn và đánh giá lại mAP@50. Các biến thể về ánh sáng, thiết bị và góc camera cần được đưa vào tập kiểm tra để tránh đánh giá lạc quan.

Thứ hai, head pose và eye tracking cần hiệu chuẩn cá nhân và tập dữ liệu đa thiết bị. Một mô hình gaze 3D có khoảng tin cậy, kết hợp muộn theo độ tin cậy giữa head pose, gaze và màn hình, sẽ phù hợp hơn so với việc cố định ngưỡng 30°/25°/25° cho mọi Thí sinh. Tín hiệu âm thanh có thể được bổ sung nếu khung pháp lý và chính sách quyền riêng tư cho phép.

Thứ ba, phát hiện thông đồng nên phát triển từ xếp hạng sang kiểm định giả thuyết. Mô hình chuỗi thời gian theo thứ tự câu, graph neural network trên mạng lưới gian lận và cơ chế bảo vệ dữ liệu giữa các cơ sở đào tạo sẽ giúp tăng độ tin cậy mà không tập trung dữ liệu cá nhân thô về một máy chủ.

Thứ tư, cơ chế cache TTL 60 giây đã được kiểm chứng ở quy mô một node với P95 48,19 ms và 0% lỗi trong 300 giây; công việc tiếp theo là chuyển sang bộ nhớ đệm phân tán có invalidation giữa các node, kết hợp tính toán bất đồng bộ qua Kafka và giới hạn kích thước cặp được chấm điểm. Cần đo lại Step/Spike/Soak với nhiều node analytics và quy mô hàng nghìn Thí sinh trước khi triển khai thực tế.

Thứ năm, blockchain cần được thử nghiệm trên môi trường có nhiều bên đối soát và chi phí thật. Công việc gồm triển khai lại `ExamRecord.sol` [5] với RPC và chain ID thật, phân quyền khóa cho các bên độc lập, quản lý khóa bằng KMS/HSM, đo gas cho hàm trọng yếu và gom nhiều hash thành Merkle root để giảm chi phí. Ảnh và log bằng chứng có thể lưu trên IPFS kèm CID, chỉ neo hash trên chuỗi.

Cuối cùng, cần bổ sung cơ chế giải thích và khiếu nại cho Thí sinh. Mỗi cảnh báo hoặc điểm bất thường nên kèm tín hiệu đầu vào, ngưỡng áp dụng và đường dẫn để Giám thị phê duyệt hoặc bác bỏ. Điều này vừa tăng tính minh bạch, vừa bảo đảm hệ thống hỗ trợ con người thay vì thay thế hoàn toàn phán đoán của giám thị.

## 4.5. Tài liệu tham khảo

[1] L. W. Anderson and D. R. Krathwohl, *A Taxonomy for Learning, Teaching, and Assessing: A Revision of Bloom's Taxonomy of Educational Objectives*. New York, NY, USA: Longman, 2001.

[2] V. D. Blondel, J.-L. Guillaume, R. Lambiotte, and E. Lefebvre, “Fast unfolding of communities in large networks,” *Journal of Statistical Mechanics: Theory and Experiment*, vol. 2008, no. 10, art. P10008, 2008, doi: 10.1088/1742-5468/2008/10/P10008.

[3] L. Page, S. Brin, R. Motwani, and T. Winograd, “The PageRank citation ranking: Bringing order to the Web,” Stanford InfoLab, Technical Report 1999-66, 1999.

[4] V. Buterin, “Ethereum white paper: A next-generation smart contract and decentralized application platform,” 2014. [Online]. Available: https://ethereum.org/en/whitepaper/. Accessed: Dec. 20, 2026.

[5] Solidity Documentation, “Solidity 0.8.20 documentation,” 2023. [Online]. Available: https://docs.soliditylang.org/en/v0.8.20/. Accessed: Dec. 20, 2026.

[6] J. Redmon, S. Divvala, R. Girshick, and A. Farhadi, “You only look once: Unified, real-time object detection,” in *Proc. IEEE Conference on Computer Vision and Pattern Recognition (CVPR)*, Las Vegas, NV, USA, 2016, pp. 779–788, doi: 10.1109/CVPR.2016.91.

[7] Ultralytics, “YOLOv8 documentation,” 2023. [Online]. Available: https://docs.ultralytics.com/models/yolov8/. Accessed: Dec. 20, 2026.

[8] K. He, X. Zhang, S. Ren, and J. Sun, “Deep residual learning for image recognition,” in *Proc. IEEE Conference on Computer Vision and Pattern Recognition (CVPR)*, Las Vegas, NV, USA, 2016, pp. 770–778, doi: 10.1109/CVPR.2016.90.

[9] Y. Kartynnik, A. Ablavatski, I. Grishchenko, and M. Grundmann, “Real-time facial surface geometry from monocular video on mobile GPUs,” *arXiv:1907.06724*, 2019.

[10] V. Lepetit, F. Moreno-Noguer, and P. Fua, “EPnP: An accurate O(n) solution to the PnP problem,” *International Journal of Computer Vision*, vol. 81, no. 2, pp. 155–166, 2009, doi: 10.1007/s11263-008-0152-6.

[11] B. Li, D. Zhang, C. Huang, Y. Xian, M. Li, and D.-J. Lee, “Location-guided head pose estimation for fisheye image,” *IEEE Transactions on Cognitive and Developmental Systems*, vol. 17, no. 3, pp. 682–697, 2025, doi: 10.1109/TCDS.2024.3506060.

[12] Proctorio, “Proctorio: Online exam proctoring,” 2026. [Online]. Available: https://proctorio.com/. Accessed: Dec. 20, 2026.

[13] Examity, “Online proctoring solutions,” 2026. [Online]. Available: https://www.examity.com/. Accessed: Dec. 20, 2026.

[14] Safe Exam Browser, “Official documentation,” 2026. [Online]. Available: https://safeexambrowser.org/. Accessed: Dec. 20, 2026.

[15] J. Lewis and M. Fowler, *Microservices: A Definition of This New Architectural Term*, 2014. [Online]. Available: https://martinfowler.com/articles/microservices.html. Accessed: Dec. 20, 2026.

[16] P. W. Holland, “Assessing unusual agreement between the incorrect answers of two examinees using the K-index: Statistical theory and empirical support,” Educational Testing Service, Princeton, NJ, USA, Research Report RR-96-07, 1996.

[17] F. Pedregosa *et al.*, “Scikit-learn: Machine learning in Python,” *Journal of Machine Learning Research*, vol. 12, pp. 2825–2830, 2011.

[18] G. Ke, Q. Meng, T. Finley, T. Wang, W. Chen, W. Ma, Q. Ye, and T.-Y. Liu, “LightGBM: A highly efficient gradient boosting decision tree,” in *Advances in Neural Information Processing Systems*, vol. 30, 2017, pp. 3146–3154.

[19] I. Goodfellow, Y. Bengio, and A. Courville, *Deep Learning*. Cambridge, MA, USA: MIT Press, 2016.

[20] A. Howard *et al.*, “Searching for MobileNetV3,” in *Proc. IEEE/CVF International Conference on Computer Vision (ICCV)*, Seoul, Korea, 2019, pp. 1314–1324, doi: 10.1109/ICCV.2019.00140.

[21] OWASP Foundation, “OWASP Top 10:2021,” 2021. [Online]. Available: https://owasp.org/www-project-top-ten/. Accessed: Dec. 20, 2026.

[22] OWASP Foundation, *OWASP Web Security Testing Guide*, v4.2, 2020. [Online]. Available: https://owasp.org/www-project-web-security-testing-guide/. Accessed: Dec. 20, 2026.

[23] A. Nigam, R. Pasricha, T. Singh, and P. Churi, “A systematic review on AI-based proctoring systems: Past, present and future,” *Education and Information Technologies*, vol. 26, no. 5, pp. 6421–6445, 2021, doi: 10.1007/s10639-021-10597-x.

[24] N. Dilini, A. Senaratne, T. Yasarathna, N. Warnajith, and L. Seneviratne, “Cheating detection in browser-based online exams through eye gaze tracking,” in *Proc. 6th International Conference on Information Technology Research (ICITR)*, 2021, pp. 1–8, doi: 10.1109/ICITR54349.2021.9657277.
## 4.6. Kết luận chương 4

Chương 4 khép lại bản thảo bằng cách tổng hợp kết quả đã kiểm chứng ở Chương 3 thành năm nhóm đóng góp và các hạn chế có số liệu. Các hướng phát triển được suy ra trực tiếp từ giới hạn đã đo: mở rộng dữ liệu cho YOLO, hiệu chuẩn head pose và gaze, thu thập dữ liệu collusion ngoài bộ cấy sẵn, mở rộng cache analytics sang cấu hình phân tán, đồng thời đo gas và thiết lập các bên đối soát độc lập trên chuỗi thật. Những nhiệm vụ này tạo thành chương trình nghị sự cụ thể cho giai đoạn tiếp theo của IOES.
