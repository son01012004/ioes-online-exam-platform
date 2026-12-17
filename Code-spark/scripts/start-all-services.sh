#!/usr/bin/env bash
#
# Khởi động toàn bộ stack IOES dưới dạng tiến trình nền (Linux/macOS).
#
#   bash Code-spark/scripts/start-all-services.sh
#
# Dừng stack:  bash Code-spark/scripts/stop-all-services.sh
# Log:         /tmp/svc-logs/<service>.log
#
# Yêu cầu: Docker (postgres, kafka, redis, ganache) đang chạy trước.

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVICES_DIR="$(cd "$SCRIPT_DIR/../services" && pwd)"
LOG_DIR="${LOG_DIR:-/tmp/svc-logs}"

# Các service Java (Spring Boot) — khởi động theo thứ tự phụ thuộc.
JAVA_SERVICES=(
  discovery-service
  config-server
  api-gateway
  identity-service
  course-service
  profile-service
  exam-service
  notification-service
  analytics-service
)

# Các service Node.js — (thư mục, entrypoint).
NODE_SERVICES=(
  "online_exam_service:server.js"
  "proctoring-service:server.js"
  "token-reward-service:server.js"
  "ai-service:src/server.js"
  "multisig-service:src/server.js"
  "copyright-service:src/server.js"
  "leaderboard-service:src/index.js"
  "organization_service:server.js"
)

mkdir -p "$LOG_DIR"

start_java() {
  local name="$1"
  local jar="$SERVICES_DIR/$name/target/$name-1.0.0-SNAPSHOT.jar"
  if [[ ! -f "$jar" ]]; then
    echo "✗ Thiếu jar: $jar — chạy 'mvn package -DskipTests' trước"
    return 1
  fi
  # Nạp biến môi trường từ .env của service (API key, cấu hình DB...).
  local env_file="$SERVICES_DIR/$name/.env"
  [[ -f "$env_file" ]] && set -a && . "$env_file" && set +a
  setsid java -jar "$jar" > "$LOG_DIR/$name.log" 2>&1 < /dev/null &
  disown
  echo "→ $name (pid $!)"
}

start_node() {
  local name="$1" entry="$2"
  local env_file="$SERVICES_DIR/$name/.env"
  [[ -f "$env_file" ]] && set -a && . "$env_file" && set +a
  setsid node "$SERVICES_DIR/$name/$entry" > "$LOG_DIR/$name.log" 2>&1 < /dev/null &
  disown
  echo "→ $name (pid $!)"
}

echo "=== Khởi động stack IOES ==="

for svc in "${JAVA_SERVICES[@]}"; do
  start_java "$svc"
  sleep 2
done

# Chờ Eureka + Config Server sẵn sàng trước khi các service còn lại đăng ký.
echo "… chờ Eureka/Config Server sẵn sàng"
for _ in $(seq 1 40); do
  if curl -fs --max-time 2 http://127.0.0.1:9999/actuator/health > /dev/null 2>&1; then
    break
  fi
  sleep 2
done
sleep 5

for entry in "${NODE_SERVICES[@]}"; do
  start_node "${entry%%:*}" "${entry#*:}"
  sleep 2
done

# AI proctoring (Python/FastAPI) — phụ thuộc YOLO + MediaPipe, nạp model lúc khởi động.
AI_DIR="$SERVICES_DIR/proctoring-service/ai-service"
if [[ -x "$AI_DIR/.venv/bin/python" ]]; then
  setsid "$AI_DIR/.venv/bin/python" -m uvicorn main:socket_app \
    --host 0.0.0.0 --port 8000 --app-dir "$AI_DIR" \
    > "$LOG_DIR/ai-proctoring.log" 2>&1 < /dev/null &
  disown
  echo "→ ai-proctoring (pid $!)"
else
  echo "✗ Thiếu $AI_DIR/.venv — chạy 'uv venv --python 3.11 .venv && uv pip install -r requirements.txt' trong $AI_DIR"
fi

echo
echo "=== Đang khởi động, kiểm tra sau 40s ==="
sleep 40

for port in 9999 8888 8080 9000 9001 9002 9005 9009 9036 9004 8082 3001 3002 3003 3333 8000; do
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 3 "http://127.0.0.1:$port/actuator/health")
  if [[ "$code" == "000" ]]; then
    code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 3 "http://127.0.0.1:$port/health")
  fi
  printf "port %-6s -> %s\n" "$port" "$code"
done
