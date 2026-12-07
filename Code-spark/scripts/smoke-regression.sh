#!/usr/bin/env bash
#
# Smoke test hồi quy: các luồng chính của hệ thống sau khi sửa lỗi.
# Kiểm tra rằng các thay đổi không làm hỏng những luồng đang hoạt động.
#
# Yêu cầu: toàn bộ stack đang chạy, Gateway ở http://localhost:8080.
# Chạy scripts/verify-fixes.sh trước để có token trong /tmp/*.token.
#
set -u

G="${GATEWAY_URL:-http://localhost:8080}"
PASS=0
FAIL=0

check() { # check <label> <expected> <actual>
  local label="$1" exp="$2" act="$3"
  if [ "$exp" = "$act" ]; then
    PASS=$((PASS + 1)); printf "  PASS  %-56s %s\n" "$label" "$act"
  else
    FAIL=$((FAIL + 1)); printf "  FAIL  %-56s expected=%s actual=%s\n" "$label" "$exp" "$act"
  fi
}

code() { curl -s -o /tmp/_smoke.json -w "%{http_code}" --max-time 25 "$@"; }

A=$(cat /tmp/admin.token)
T=$(cat /tmp/teacher.token)
U=$(cat /tmp/user.token)

if [ -z "$A" ] || [ -z "$T" ] || [ -z "$U" ]; then
  echo "Thiếu token. Chạy scripts/verify-fixes.sh trước để đăng nhập." >&2
  exit 1
fi

echo "== Identity / RBAC =="
check "validate token" 200 "$(code "$G/identity/api/v1/auth/validate" -H "Authorization: Bearer $A")"
check "users/page" 200 "$(code "$G/identity/api/v1/users/page" -H "Authorization: Bearer $A")"
check "roles" 200 "$(code "$G/identity/api/v1/roles" -H "Authorization: Bearer $A")"
check "users/me" 200 "$(code "$G/identity/api/v1/users/me" -H "Authorization: Bearer $A")"

echo "== Exam service =="
check "GET /exam/api/v1/exams" 200 "$(code "$G/exam/api/v1/exams" -H "Authorization: Bearer $T")"
check "GET /exam/api/v1/questions" 200 "$(code "$G/exam/api/v1/questions" -H "Authorization: Bearer $T")"

echo "== Analytics =="
EX=$(docker exec postgres-db psql -U postgres -d exam_db -tAc "select id from exams limit 1" 2>/dev/null | tr -d ' ')
for ep in overview segments; do
  check "GET /analytics/$ep (Admin)" 200 "$(code "$G/analytics/$ep" -H "Authorization: Bearer $A")"
done
check "GET /analytics/benchmarks?examId= (Admin)" 200 "$(code "$G/analytics/benchmarks?examId=$EX" -H "Authorization: Bearer $A")"
check "GET /analytics/report?examId= (Admin)" 200 "$(code "$G/analytics/report?examId=$EX" -H "Authorization: Bearer $A")"
check "GET /analytics/overview (Teacher)" 200 "$(code "$G/analytics/overview" -H "Authorization: Bearer $T")"
check "GET /analytics/segments (Teacher)" 200 "$(code "$G/analytics/segments" -H "Authorization: Bearer $T")"
check "GET /analytics/benchmarks?examId= (Teacher)" 200 "$(code "$G/analytics/benchmarks?examId=$EX" -H "Authorization: Bearer $T")"
check "GET /analytics/kpis (Teacher)" 403 "$(code "$G/analytics/kpis" -H "Authorization: Bearer $T")"
check "GET /analytics/kpis (Admin)" 200 "$(code "$G/analytics/kpis" -H "Authorization: Bearer $A")"

echo "== Token reward / copyright / multisig =="
check "GET /api/tokens/stats" 200 "$(code "$G/api/tokens/stats" -H "Authorization: Bearer $A")"
check "GET /api/copyrights" 200 "$(code "$G/api/copyrights" -H "Authorization: Bearer $A")"
check "GET /api/copyrights/blockchain/status" 200 "$(code "$G/api/copyrights/blockchain/status" -H "Authorization: Bearer $A")"
check "GET /api/v1/multisig/" 200 "$(code "$G/api/v1/multisig/" -H "Authorization: Bearer $A")"
check "GET /api/v1/multisig/users/profile" 200 "$(code "$G/api/v1/multisig/users/profile" -H "Authorization: Bearer $A")"
check "GET /api/v1/multisig (không token)" 401 "$(code "$G/api/v1/multisig/")"

echo "== Online exam (thí sinh) =="
check "GET /api/exam/quizzes" 200 "$(code "$G/api/exam/quizzes" -H "Authorization: Bearer $U")"
check "GET /api/exam/my-submissions" 200 "$(code "$G/api/exam/my-submissions" -H "Authorization: Bearer $U")"
check "GET /api/exam/blockchain/status" 200 "$(code "$G/api/exam/blockchain/status" -H "Authorization: Bearer $U")"

echo "== Proctoring =="
check "GET /api/proctoring/sessions" 200 "$(code "$G/api/proctoring/sessions" -H "Authorization: Bearer $A")"
check "GET /api/proctoring/sessions/{id}/events" 200 "$(code "$G/api/proctoring/sessions/probe/events" -H "Authorization: Bearer $A")"

echo
echo "TỔNG: PASS=$PASS FAIL=$FAIL"
[ "$FAIL" -eq 0 ]
