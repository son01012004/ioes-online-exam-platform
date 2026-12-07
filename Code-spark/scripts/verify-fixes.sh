#!/usr/bin/env bash
#
# Xác minh các lỗi đã sửa (B1–B12) của luồng nghiệm thu E2E 4 actor.
#
# Yêu cầu: toàn bộ stack đang chạy, Gateway ở http://localhost:8080,
# Postgres ở localhost:5433 (user postgres / password password).
#
# Cách chạy:
#   bash scripts/verify-fixes.sh              # tự đăng nhập rồi kiểm tra
#   bash scripts/verify-fixes.sh --with-token # dùng token trong /tmp/*.token
#
set -u

G="${GATEWAY_URL:-http://localhost:8080}"
LOGDIR="${LOG_DIR:-/tmp/svc-logs}"
PASS=0
FAIL=0

check() { # check <label> <expected> <actual> [detail]
  local label="$1" exp="$2" act="$3" detail="${4:-}"
  if [ "$exp" = "$act" ]; then
    PASS=$((PASS + 1))
    printf "  PASS  %-52s %s\n" "$label" "$act"
  else
    FAIL=$((FAIL + 1))
    printf "  FAIL  %-52s expected=%s actual=%s %s\n" "$label" "$exp" "$act" "$detail"
  fi
}

code() { curl -s -o /tmp/_verify_fixes.json -w "%{http_code}" --max-time 25 "$@"; }

login() { # login <email> <password> <tokenFile>
  curl -s -X POST "$G/identity/api/v1/auth/login" \
    -H 'Content-Type: application/json' \
    -d "{\"usernameOrEmail\":\"$1\",\"password\":\"$2\"}" \
    | python3 -c "import sys,json;print(json.load(sys.stdin).get('data',{}).get('accessToken',''))" > "$3"
}

if [ "${1:-}" != "--with-token" ]; then
  echo "== Đăng nhập =="
  login "admin@codespark.com" 'Admin123!' /tmp/admin.token
  login "teacher@codespark.com" 'Teacher123!' /tmp/teacher.token
  login "user@codespark.com" 'User123!' /tmp/user.token
fi

A=$(cat /tmp/admin.token)
T=$(cat /tmp/teacher.token)
U=$(cat /tmp/user.token)

if [ -z "$A" ] || [ -z "$T" ] || [ -z "$U" ]; then
  echo "Không lấy được token. Kiểm tra thông tin đăng nhập hoặc dùng --with-token." >&2
  exit 1
fi

echo "== B2: multisig khai báo route /users trước /:id =="
check "GET /api/v1/multisig/users" 200 "$(code "$G/api/v1/multisig/users" -H "Authorization: Bearer $A")"

echo "== B3: multisig nạp đúng model UserWallet =="
check "GET /api/v1/multisig/users/available" 200 "$(code "$G/api/v1/multisig/users/available" -H "Authorization: Bearer $A")"

echo "== B4: copyright analytics dùng tên cột thật =="
check "GET /api/copyrights/analytics" 200 "$(code "$G/api/copyrights/analytics" -H "Authorization: Bearer $A")"

echo "== B5: AppException giữ nguyên status (401) =="
check "GET /api/copyrights (không token)" 401 "$(code "$G/api/copyrights")"

echo "== B6: copyright /health có timeout, không treo =="
t0=$(date +%s%N)
hc=$(code "http://localhost:3333/health")
ms=$(( ($(date +%s%N) - t0) / 1000000 ))
check "GET :3333/health" 503 "$hc" "(${ms}ms)"
if [ "$ms" -lt 5000 ]; then
  PASS=$((PASS + 1)); printf "  PASS  %-52s %sms\n" "health phản hồi trong <5s" "$ms"
else
  FAIL=$((FAIL + 1)); printf "  FAIL  %-52s %sms\n" "health phản hồi trong <5s" "$ms"
fi

echo "== B7: role USER không đọc được danh sách user =="
check "Student GET /identity/api/v1/users" 403 "$(code "$G/identity/api/v1/users" -H "Authorization: Bearer $U")"
check "Admin GET /identity/api/v1/users" 200 "$(code "$G/identity/api/v1/users" -H "Authorization: Bearer $A")"

echo "== B8: route /admin/* của token-reward cần quyền ADMIN =="
check "Student GET /api/tokens/admin/stats" 403 "$(code "$G/api/tokens/admin/stats" -H "Authorization: Bearer $U")"
check "Admin GET /api/tokens/admin/stats" 200 "$(code "$G/api/tokens/admin/stats" -H "Authorization: Bearer $A")"

echo "== B12: copyright không log header (không rò token) =="
n=$(grep -c "Incoming Headers" "$LOGDIR/copyright.log" 2>/dev/null || true); n=${n:-0}
check "số lần log 'Incoming Headers'" 0 "$n"
n2=$(grep -c "Bearer " "$LOGDIR/copyright.log" 2>/dev/null || true); n2=${n2:-0}
check "số lần chứa 'Bearer ' trong log" 0 "$n2"

echo "== Quyền analytics theo vai trò (mục 3.2) =="
EX=$(docker exec postgres-db psql -U postgres -d exam_db -tAc "select id from exams limit 1" 2>/dev/null | tr -d ' ')
check "GET /analytics/overview (Teacher)" 200 "$(code "$G/analytics/overview" -H "Authorization: Bearer $T")"
check "GET /analytics/segments (Teacher)" 200 "$(code "$G/analytics/segments" -H "Authorization: Bearer $T")"
check "GET /analytics/benchmarks (Teacher)" 200 "$(code "$G/analytics/benchmarks?examId=$EX" -H "Authorization: Bearer $T")"
check "GET /analytics/kpis (Teacher)" 403 "$(code "$G/analytics/kpis" -H "Authorization: Bearer $T")"

echo "== Health endpoint chuẩn của service Node =="
check "GET :9004/health (online_exam)" 200 "$(code "http://localhost:9004/health")"
check "GET :8082/health (proctoring)" 200 "$(code "http://localhost:8082/health")"

echo
echo "TỔNG: PASS=$PASS FAIL=$FAIL"
[ "$FAIL" -eq 0 ]
