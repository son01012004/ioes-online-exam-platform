# Dịch vụ Giám sát Thi cử Trực tuyến (Proctoring Service)

Dự án này cung cấp một giải pháp giám sát thi cử trực tuyến toàn diện, sử dụng Trí tuệ Nhân tạo (AI) để phát hiện các hành vi gian lận và ghi lại các vi phạm nghiêm trọng lên Blockchain để đảm bảo tính minh bạch.

## Tính năng chính

- **Phân tích hành vi thời gian thực:** Nhận diện các hành vi đáng ngờ như:
  - Không có người trong khung hình (`FACE_NOT_DETECTED`)
  - Có nhiều người trong khung hình (`MULTIPLE_FACES`)
  - Sử dụng điện thoại di động (`MOBILE_PHONE_DETECTED`)
  - Nhìn ra khỏi màn hình (`LOOKING_AWAY`)
  - Liếc mắt khỏi màn hình chính (`GAZE_AWAY`) — dựa trên iris landmarks của MediaPipe FaceMesh
  - Che camera (`CAMERA_TAMPERED`)
- **Giao tiếp WebSocket:** Nhận dữ liệu hình ảnh từ client một cách hiệu quả và nhanh chóng.
- **Không chặn event loop:** Frame từ client được đẩy vào hàng đợi (`frameQueue`), inference AI chạy
  nền trong executor. Mỗi phiên chỉ có 1 frame được xử lý tại một thời điểm.
- **Lưu trữ linh hoạt:**
  - Lưu tất cả các sự kiện vi phạm vào cơ sở dữ liệu PostgreSQL để truy xuất và phân tích.
  - Ghi lại các vi phạm nghiêm trọng lên Blockchain (sử dụng hợp đồng thông minh Solidity) để đảm bảo tính toàn vẹn và không thể chối cãi.
- **Kiến trúc Microservices:** Tách biệt dịch vụ AI và dịch vụ xử lý logic chính, giúp dễ dàng bảo trì và mở rộng.

## Cấu hình ngưỡng vi phạm

Nguồn sự thật duy nhất cho mọi ngưỡng là
[`config/violation-thresholds.json`](config/violation-thresholds.json).

- **Python AI service** (`ai-service/main.py`) đọc file này để lấy ngưỡng phát hiện
  (góc nghiêng đầu, độ lệch gaze, ngưỡng occlusion) và severity mặc định của từng loại vi phạm.
- **Node proctoring-service** đọc file này qua `src/config/violations.js` để biết:
  loại vi phạm nào được lưu, loại nào gửi cảnh báo cho giám thị, và mức độ nào được tính
  vào ngưỡng tự động khóa bài thi.

Các biến môi trường (`AI_PITCH_DOWN`, `AI_GAZE_H_TOLERANCE`, ...) có thể ghi đè giá trị mặc định
trong file config khi cần.

### Severity và tự động xử lý

| Mức độ | Ví dụ vi phạm | Hành vi hệ thống |
|--------|---------------|------------------|
| `LOW` | Gaze lệch nhẹ | Ghi nhận, không tính điểm |
| `MEDIUM` | `LOOKING_AWAY`, `GAZE_AWAY`, `CAMERA_TAMPERED` | Cảnh báo sinh viên, tính vào ngưỡng vi phạm |
| `HIGH` | `FACE_NOT_DETECTED`, `MULTIPLE_FACES` | Cảnh báo + cho phép tự dừng bài thi |
| `CRITICAL` | `MOBILE_PHONE_DETECTED` | Cảnh báo + tự dừng bài thi, đóng phiên thi |

Phiên thi bị đóng tự động khi đạt `violation_threshold_count` vi phạm mức `MEDIUM` trở lên
(mặc định 3), hoặc sớm hơn nếu có vi phạm mức `CRITICAL`.

## Công nghệ sử dụng

- **Backend:**
  - **Node.js**
  - **Express.js:** Xây dựng API và xử lý request.
  - **Sequelize:** ORM để tương tác với cơ sở dữ liệu PostgreSQL.
  - **WebSocket (`ws`):** Kênh giao tiếp hai chiều với client.
  - **Web3.js:** Tương tác với hợp đồng thông minh trên mạng Blockchain.
- **Dịch vụ AI (`ai-service`):**
  - **Python**
  - **FastAPI:** Xây dựng API hiệu năng cao cho xử lý ảnh.
  - **YOLOv8:** Mô hình nhận diện đối tượng (phát hiện điện thoại, sách vở...).
  - **MediaPipe:** Phân tích khuôn mặt và hướng nhìn.
  - **Scikit-learn:** Xây dựng mô hình phân loại hành vi vi phạm.
- **Blockchain:**
  - **Solidity:** Ngôn ngữ lập trình để viết hợp đồng thông minh.
- **Cơ sở dữ liệu:**
  - **PostgreSQL**

## Cài đặt và Khởi chạy

### Yêu cầu
- Node.js (v18+)
- Python (v3.9+)
- PostgreSQL
- Một mạng Ethereum (ví dụ: Ganache cho môi trường phát triển)

### Các bước cài đặt

1.  **Clone repository:**
    ```bash
    git clone <your-repository-url>
    cd services/proctoring-service
    ```

2.  **Cài đặt dependencies cho Backend:**
    ```bash
    npm install
    ```

3.  **Cài đặt dependencies cho AI Service:**
    ```bash
    cd ai-service
    pip install -r requirements.txt 
    # Lưu ý: Bạn cần tạo file requirements.txt từ các thư viện trong main.py
    # (fastapi, uvicorn, python-multipart, opencv-python, numpy, mediapipe, ultralytics, scikit-learn)
    cd ..
    ```

4.  **Cấu hình môi trường:**
    - Tạo file `.env` ở thư mục gốc `proctoring-service` và cấu hình các biến môi trường cần thiết (thông tin kết nối database, địa chỉ contract, khóa private...).
    ```env
    DB_USER=your_db_user
    DB_PASSWORD=your_db_password
    DB_HOST=localhost
    DB_PORT=5433
    DB_NAME=exam_db
    PORT=8082
    AI_SERVICE_URL=http://127.0.0.1:8000
    ```

5.  **Triển khai hợp đồng thông minh (nếu dùng Blockchain):**
    ```bash
    node scripts/deploy-contracts.js
    ```
    Cập nhật `CONTRACT_ADDRESS` trong file `.env` với địa chỉ được trả về.

### Khởi chạy dịch vụ

1.  **Khởi chạy AI Service:**
    ```bash
    # Dùng script (tự tìm Python có fastapi/uvicorn/cv2/mediapipe):
    bash scripts/start-ai-service.sh

    # Hoặc chạy thủ công:
    cd ai-service
    uvicorn main:socket_app --host 0.0.0.0 --port 8000
    ```
    Kiểm tra: `curl http://127.0.0.1:8000/health`

2.  **Khởi chạy Backend Service (từ thư mục gốc `proctoring-service`):**
    ```bash
    npm run dev
    ```

Sau khi hoàn tất, dịch vụ giám sát sẽ chạy trên cổng `8082` (hoặc cổng bạn đã cấu hình) và sẵn sàng nhận kết nối WebSocket.

## API Endpoints

> Base path duy nhất: `/api/proctoring` (API Gateway forward `/api/proctoring/**` vào đúng
> prefix này, không strip). Các prefix cũ `/api/v1/proctoring` và `/proctoring` đã bị bỏ.

## Sở hữu bảng (exam_db)

| Bảng | Chủ sở hữu | Ghi chú |
|------|------------|---------|
| `exam_sessions` | **proctoring-service** | Service này tạo/ghi/kết thúc phiên giám sát và `sync` schema |
| `proctoring_events` | **proctoring-service** | Mọi sự kiện vi phạm do service này ghi |
| `media_captures` | **proctoring-service** | Ảnh chụp màn hình / webcam |

`online_exam_service` chỉ **đọc** `exam_sessions` và `proctoring_events` (để chấm điểm và
hiển thị danh sách vi phạm); service đó không được `sync` hay ghi trực tiếp vào hai bảng này.
Mọi thay đổi trạng thái phiên đi qua HTTP API của proctoring-service, ví dụ
`POST /api/proctoring/sessions/:sessionId/complete` (gắn `submission_id` khi nộp bài).

### `GET /api/sessions/:sessionId/events`

Lấy tất cả các sự kiện vi phạm đã được ghi lại cho một phiên thi cụ thể.

- **Parameters:**
  - `sessionId` (string): ID của phiên thi.
- **Responses:**
  - `200 OK`: Trả về một mảng các đối tượng sự kiện.
    ```json
    [
      {
        "id": 1,
        "sessionId": "abc-123",
        "studentId": "student-001",
        "eventType": "MOBILE_PHONE_DETECTED",
        "severity": "high",
        "metadata": {},
        "timestamp": "2024-10-20T10:00:00.000Z"
      }
    ]
    ```
  - `400 Bad Request`: Nếu `sessionId` không được cung cấp.
  - `500 Internal Server Error`: Nếu có lỗi xảy ra ở phía server.

## Giao thức WebSocket

- **Endpoint:** Socket.IO tại `ws://<host>:<port>/socket.io`
- **Luồng hoạt động:**
  1. Client kết nối kèm query `examId`, `userId`, `userType` (bắt buộc, nếu thiếu sẽ bị từ chối).
  2. Server tạo/tìm `exam_session` và trả `session_info` về cho client.
  3. Client gửi frame ảnh base64 qua event `stream_frame_for_ai`:
     `{ image, sessionId, studentId, examId, timestamp }`.
  4. Server đẩy frame vào hàng đợi nền và **không** chặn event loop. Khi AI phân tích xong:
     - Vi phạm được ghi vào `proctoring_events` và emit `proctoring_alert` cho phòng thi.
     - Client nhận `frame_processed` (thành công) hoặc `frame_error` (lỗi).

> Server chỉ dùng HTTP polling transport (`transports: ['polling']`, `allowUpgrades: false`)
> vì chuỗi Vite proxy → Spring Gateway → Node không hỗ trợ WebSocket upgrade.

## Authorization

Các routes sau đây được bảo vệ và yêu cầu quyền cụ thể:

| Method | Route                               | Permission Required         |
|--------|-------------------------------------|-----------------------------|
| GET    | `/sessions/:sessionId/events`       | `proctoring:events:read`    |
| POST   | `/sessions/start-monitoring`        | `proctoring:session:start`  |