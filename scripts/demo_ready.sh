#!/usr/bin/env bash
#
# demo_ready.sh - Kiểm tra môi trường đã sẵn sàng để demo IOES chưa.
#
#   bash scripts/demo_ready.sh
#
# Script chỉ KIỂM TRA (idempotent, không xóa dữ liệu, không stop stack):
#   1. Tài nguyên: RAM available >= 1.5GiB, disk trống >= 5GiB, Docker daemon.
#   2. Health: gateway, online exam (:9004), proctoring (:8082), Postgres.
#   3. Đăng nhập thử 4 tài khoản mẫu qua gateway.
#   4. In bảng actor + URL màn hình demo và 2 nhắc luồng demo ăn điểm.
#
# Yêu cầu: chạy từ repo root (script tự cd về repo root).

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

GATEWAY_URL="${GATEWAY_URL:-http://localhost:8080}"
FRONTEND_URL="${FRONTEND_URL:-http://localhost:4173}"
EXAM_ID="f7e08502-7be2-4d48-b8dd-348b8ecf685d"

COMPOSE_CMD=(docker compose -f Code-spark/docker-compose.yml -f Code-spark/docker-compose.profiles.yml --profile infra --profile core up -d)
START_CMD=(bash Code-spark/scripts/start-all-services.sh)

# --- Màu ANSI (chỉ khi stdout là terminal) ------------------------------------
if [[ -t 1 ]]; then
  RED=$'\e[31m'; GREEN=$'\e[32m'; YELLOW=$'\e[33m'; BLUE=$'\e[34m'; BOLD=$'\e[1m'; NC=$'\e[0m'
else
  RED=''; GREEN=''; YELLOW=''; BLUE=''; BOLD=''; NC=''
fi

log_info() { printf '%s[INFO]%s %s\n' "$BLUE" "$NC" "$*"; }
log_ok()   { printf '%s[ OK ]%s %s\n' "$GREEN" "$NC" "$*"; }
log_warn() { printf '%s[WARN]%s %s\n' "$YELLOW" "$NC" "$*"; }
log_err()  { printf '%s[FAIL]%s %s\n' "$RED" "$NC" "$*" >&2; }
die()      { log_err "$*"; exit 1; }

# --- 1. Kiểm tra tài nguyên ---------------------------------------------------
log_info "Kiểm tra tài nguyên hệ thống..."

mem_avail_kb="$(awk '/^MemAvailable:/ {print $2}' /proc/meminfo 2>/dev/null || true)"
mem_avail_kb="${mem_avail_kb:-0}"
if (( mem_avail_kb < 1536 * 1024 )); then
  die "RAM available chỉ $(awk -v k="$mem_avail_kb" 'BEGIN {printf "%.2f", k/1048576}')GiB (< 1.5GiB). Giải phóng RAM rồi chạy lại."
fi
log_ok "RAM available: $(awk -v k="$mem_avail_kb" 'BEGIN {printf "%.2f", k/1048576}')GiB"

disk_avail_g="$(df -BG / | awk 'NR==2 {gsub("G", "", $4); print $4}')"
disk_avail_g="${disk_avail_g:-0}"
if (( disk_avail_g < 5 )); then
  die "Disk trống / chỉ ${disk_avail_g}GiB (< 5GiB). Dọn dung lượng rồi chạy lại."
fi
log_ok "Disk trống /: ${disk_avail_g}GiB"

if ! docker info >/dev/null 2>&1; then
  die "Docker daemon chưa chạy. Khởi động Docker (hoặc 'sudo systemctl start docker') rồi chạy lại."
fi
log_ok "Docker daemon đang chạy"

# --- 2. Kiểm tra health stack ------------------------------------------------
http_code() { curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$@" 2>/dev/null || true; }

postgres_running() {
  docker ps --format '{{.Names}}' 2>/dev/null | grep -qx 'postgres-db'
}

gateway_ok() {
  # Endpoint validate có thể trả 200/401/500; miễn là service phản hồi (khác 000).
  local code
  code="$(http_code "$GATEWAY_URL/identity/api/v1/auth/validate")"
  case "$code" in
    200|401|500) return 0 ;;
    *) return 1 ;;
  esac
}

exam_ok()       { [[ "$(http_code "http://localhost:9004/health")" == 2* ]]; }
proctoring_ok() { [[ "$(http_code "http://localhost:8082/health")" == 2* ]]; }

print_health() {
  local gw ex pr pg
  gateway_ok    && gw="${GREEN}OK${NC}"    || gw="${RED}DOWN${NC}"
  exam_ok       && ex="${GREEN}OK${NC}"    || ex="${RED}DOWN${NC}"
  proctoring_ok && pr="${GREEN}OK${NC}"    || pr="${RED}DOWN${NC}"
  postgres_running && pg="${GREEN}OK${NC}" || pg="${RED}DOWN${NC}"
  printf '  %-28s %b\n' "gateway :8080" "$gw"
  printf '  %-28s %b\n' "online exam :9004/health" "$ex"
  printf '  %-28s %b\n' "proctoring :8082/health" "$pr"
  printf '  %-28s %b\n' "postgres-db (container)" "$pg"
}

stack_healthy() {
  gateway_ok && exam_ok && proctoring_ok && postgres_running
}

log_info "Kiểm tra health các service..."
print_health

if ! stack_healthy; then
  log_warn "Stack chưa sẵn sàng. Khởi động bằng:"
  printf '  docker compose -f Code-spark/docker-compose.yml -f Code-spark/docker-compose.profiles.yml --profile infra --profile core up -d\n'
  printf '  bash Code-spark/scripts/start-all-services.sh\n'
  if [[ -t 0 ]]; then
    read -r -p "Khởi động stack ngay? [y/N] " answer
    if [[ "$answer" =~ ^[Yy]$ ]]; then
      "${COMPOSE_CMD[@]}"
      "${START_CMD[@]}"
    else
      die "Đã hủy. Chạy lại sau khi khởi động stack."
    fi
  else
    die "Stack chưa chạy. Khởi động stack rồi chạy lại script."
  fi

  log_info "Đợi health tối đa 90s..."
  waited=0
  until stack_healthy; do
    if (( waited >= 90 )); then
      print_health
      die "Hết 90s mà stack chưa healthy. Xem log tại /tmp/svc-logs/ hoặc 'docker compose logs'."
    fi
    sleep 5
    waited=$((waited + 5))
  done
  log_ok "Stack đã healthy sau ${waited}s"
else
  log_ok "Stack đã healthy"
fi

# --- 3. Đăng nhập thử 4 tài khoản mẫu ----------------------------------------
log_info "Đăng nhập thử 4 tài khoản mẫu qua gateway..."

login() { # login <email> <password> -> in accessToken (rỗng nếu lỗi)
  local email="$1" password="$2" body code token
  body="$(curl -s --max-time 5 -X POST "$GATEWAY_URL/identity/api/v1/auth/login" \
    -H 'Content-Type: application/json' \
    -d "{\"usernameOrEmail\":\"${email}\",\"password\":\"${password}\"}" 2>/dev/null || true)"
  token="$(printf '%s' "$body" | python3 -c \
    'import sys, json; print(json.load(sys.stdin).get("data", {}).get("accessToken", ""))' 2>/dev/null || true)"
  printf '%s' "$token"
}

ACCOUNTS=(
  "Admin|admin@codespark.com|Admin123!|/admin/dashboard"
  "Teacher|teacher@codespark.com|Teacher123!|/admin/exams"
  "Proctor|proctor@codespark.com|Proctor123!|/admin/proctoring"
  "User|user@codespark.com|User123!|/exam/${EXAM_ID}/take"
)

login_fail=0
printf '\n  %-8s %-26s %-12s %-10s %s\n' "Actor" "Email" "Password" "Login" "Màn hình demo"
printf '  %s\n' "--------------------------------------------------------------------------------------------"
for entry in "${ACCOUNTS[@]}"; do
  IFS='|' read -r actor email password screen <<< "$entry"
  if [[ -n "$(login "$email" "$password")" ]]; then
    status="${GREEN}OK${NC}"
  else
    status="${RED}FAIL${NC}"
    login_fail=$((login_fail + 1))
  fi
  printf '  %-8s %-26s %-12s %-10b %s\n' "$actor" "$email" "$password" "$status" "$screen"
done
printf '\n'

if (( login_fail > 0 )); then
  log_err "${login_fail}/4 tài khoản đăng nhập thất bại. Kiểm tra identity-service và dữ liệu seed."
  exit 1
fi
log_ok "Cả 4 tài khoản đăng nhập thành công"

# --- URL màn hình demo --------------------------------------------------------
cat <<EOF
${BOLD}Màn hình demo (frontend: ${FRONTEND_URL})${NC}
  Đăng nhập:        ${FRONTEND_URL}/auth/login
  Admin:
    Dashboard:      ${FRONTEND_URL}/admin/dashboard
    Kỳ thi:         ${FRONTEND_URL}/admin/exams
    Analytics:      ${FRONTEND_URL}/admin/analytics
    Proctoring:     ${FRONTEND_URL}/admin/proctoring
    Bảo mật:        ${FRONTEND_URL}/admin/security
  Thí sinh:
    Pre-check:      ${FRONTEND_URL}/exam/${EXAM_ID}/pre-check
    Làm bài:        ${FRONTEND_URL}/exam/${EXAM_ID}/take

EOF

# --- 4. Nhắc luồng demo ăn điểm ----------------------------------------------
cat <<EOF
${BOLD}Luồng demo ăn điểm${NC}
  (a) Thí sinh tại /exam/${EXAM_ID}/take:
      - F5 liên tục và tắt chia sẻ màn hình.
      - Kỳ vọng: banner giám thị hiện cảnh báo SCREEN_SHARE_STOPPED.

  (b) Admin tại /admin/security:
      - Đối soát Blockchain: sửa điểm 60 -> 100 -> 60.
      - Bấm verify hash: hash lệch ở mức 100, khớp lại ở mức 60.

${GREEN}Môi trường sẵn sàng cho demo.${NC}
EOF
