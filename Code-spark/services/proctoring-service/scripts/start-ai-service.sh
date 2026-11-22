#!/usr/bin/env bash
#
# Khởi động AI proctoring service (Python/FastAPI) cho proctoring-service.
#
# AI service chạy ở port 8000 và là thành phần BẮT BUỘC:
# nếu không chạy, proctoring-service vẫn nhận frame nhưng không frame nào
# được phân tích => che camera / nhiều người sẽ không bị phát hiện.
#
# Usage:
#   bash scripts/start-ai-service.sh              # chạy foreground
#   bash scripts/start-ai-service.sh --background # chạy nền, ghi log vào /tmp/ai-service.log
#
set -euo pipefail

SERVICE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../ai-service" && pwd)"
PORT="${AI_SERVICE_PORT:-8000}"
HOST="${AI_SERVICE_HOST:-0.0.0.0}"
LOG_FILE="${AI_SERVICE_LOG:-/tmp/ai-service.log}"

# Ưu tiên venv riêng cho proctoring AI, sau đó tới python3 hệ thống
PYTHON_BIN=""
for candidate in \
  "$HOME/.venvs/proctoring-ai/bin/python" \
  "$SERVICE_DIR/.venv/bin/python" \
  "$(command -v python3 || true)"; do
  if [ -n "$candidate" ] && [ -x "$candidate" ]; then
    if "$candidate" -c "import fastapi, uvicorn, cv2, mediapipe" >/dev/null 2>&1; then
      PYTHON_BIN="$candidate"
      break
    fi
  fi
done

if [ -z "$PYTHON_BIN" ]; then
  echo "❌ Không tìm thấy Python với fastapi/uvicorn/cv2/mediapipe."
  echo "   Cài đặt:  python3 -m venv ~/.venvs/proctoring-ai"
  echo "             ~/.venvs/proctoring-ai/bin/pip install -r $SERVICE_DIR/requirements.txt"
  exit 1
fi

echo "▶️  AI proctoring service"
echo "   Python : $PYTHON_BIN"
echo "   Thư mục : $SERVICE_DIR"
echo "   Địa chỉ : http://${HOST}:${PORT}"

cd "$SERVICE_DIR"

if [ "${1:-}" = "--background" ]; then
  # setsid để tiến trình tách khỏi process group của shell gọi nó,
  # nhờ vậy service vẫn sống sau khi terminal đóng.
  if command -v setsid >/dev/null 2>&1; then
    setsid nohup "$PYTHON_BIN" -m uvicorn main:socket_app --host "$HOST" --port "$PORT" > "$LOG_FILE" 2>&1 &
  else
    nohup "$PYTHON_BIN" -m uvicorn main:socket_app --host "$HOST" --port "$PORT" > "$LOG_FILE" 2>&1 &
  fi
  PID=$!
  echo "   PID     : $PID"
  echo "   Log     : $LOG_FILE"

  # Đợi service lên (model YOLO cần vài giây)
  for _ in $(seq 1 30); do
    if curl -sf -m 2 "http://127.0.0.1:${PORT}/health" >/dev/null 2>&1; then
      echo "✅ AI service đã sẵn sàng: $(curl -sf -m 2 "http://127.0.0.1:${PORT}/health")"
      exit 0
    fi
    sleep 1
  done

  echo "⚠️  AI service chưa phản hồi sau 30s. Kiểm tra log: $LOG_FILE"
  exit 1
fi

exec "$PYTHON_BIN" -m uvicorn main:socket_app --host "$HOST" --port "$PORT"
