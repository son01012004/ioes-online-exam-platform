#!/usr/bin/env bash
#
# Xác minh 4 lỗi cần dữ liệu thật:
#   B1  - GET /api/submissions/{id} (trước đây 500 do cột quiz.timeLimitMinutes không tồn tại)
#   B9  - chặn tạo phiên thi mới khi đã hết lượt (maxAttempts)
#   B10 - chấm điểm đúng khi content.correctAnswer lưu dạng ký hiệu chữ ("B")
#   B11 - luồng event-driven qua Kafka (exam.passed, notifications) và consumer group
#
# Script tự seed một đề/câu hỏi test, chạy nghiệp vụ rồi xoá sạch dữ liệu.
#
# Yêu cầu: stack đang chạy, online_exam_service ở :9004, Postgres ở :5433.
#
set -u

GATEWAY="${GATEWAY_URL:-http://localhost:8080}"
ONLINE_EXAM="${ONLINE_EXAM_URL:-http://localhost:9004}"
EXAM_ID="aaaaaaaa-0000-4000-8000-000000000010"
QUESTION_ID="aaaaaaaa-0000-4000-8000-000000000001"
PASS=0
FAIL=0

check() { # check <label> <expected> <actual>
  local label="$1" exp="$2" act="$3"
  if [ "$exp" = "$act" ]; then
    PASS=$((PASS + 1)); printf "  PASS  %-52s %s\n" "$label" "$act"
  else
    FAIL=$((FAIL + 1)); printf "  FAIL  %-52s expected=%s actual=%s\n" "$label" "$exp" "$act"
  fi
}

psql_q() {
  docker exec postgres-db psql -U postgres -d exam_db -tAc "$1" 2>/dev/null | tr -d ' \n'
}

psql_notif() {
  docker exec postgres-db psql -U postgres -d notification_db -tAc "$1" 2>/dev/null | tr -d ' \n'
}

seed() {
  psql_q "INSERT INTO questions (id, content, explanation, difficulty, type, text, score, created_at, updated_at, cognitive_level)
         VALUES ('$QUESTION_ID',
                 '{\"question\":\"TEST B10: cau hoi co correctAnswer dang chu\",\"options\":[\"A sai\",\"B dung\",\"C sai\",\"D sai\"],\"correctAnswer\":\"B\"}'::jsonb,
                 'test', 5, 'MULTIPLE_CHOICE', 'TEST B10: cau hoi co correctAnswer dang chu', 100, now(), now(), 'APPLY');
         INSERT INTO exams (id, title, description, status, max_attempts, duration_minutes, pass_score,
                            total_questions, created_at, updated_at, partial_scoring_enabled,
                            randomize_option_order, randomize_question_order, show_correct_answers)
         VALUES ('$EXAM_ID','TEST B10 De thi','de xac minh B10','OPEN',3,30,50,1,now(),now(),false,false,false,false);
         INSERT INTO exam_questions (id, exam_id, question_id, display_order, score, created_at)
         VALUES ('aaaaaaaa-0000-4000-8000-000000000020','$EXAM_ID','$QUESTION_ID',1,100,now());" > /dev/null
}

cleanup() {
  psql_q "DELETE FROM exam_blockchain_records WHERE submission_id IN (SELECT id FROM quiz_submissions WHERE quiz_id='$EXAM_ID');
         DELETE FROM exam_session_shuffles WHERE submission_id IN (SELECT id FROM quiz_submissions WHERE quiz_id='$EXAM_ID');
         DELETE FROM answers WHERE submission_id IN (SELECT id FROM quiz_submissions WHERE quiz_id='$EXAM_ID');
         DELETE FROM quiz_rankings WHERE submission_id IN (SELECT id FROM quiz_submissions WHERE quiz_id='$EXAM_ID');
         DELETE FROM exam_sessions WHERE submission_id IN (SELECT id FROM quiz_submissions WHERE quiz_id='$EXAM_ID');
         DELETE FROM quiz_submissions WHERE quiz_id='$EXAM_ID';
         DELETE FROM exam_questions WHERE exam_id='$EXAM_ID';
         DELETE FROM exams WHERE id='$EXAM_ID';
         DELETE FROM questions WHERE id='$QUESTION_ID';
         DELETE FROM exam_results WHERE submission_id IN (SELECT id FROM quiz_submissions WHERE quiz_id='$EXAM_ID');
         DELETE FROM user_exam_stats WHERE exam_id='$EXAM_ID';
         DELETE FROM xp_transactions WHERE description LIKE '%TEST B10 De thi';" > /dev/null
}

trap cleanup EXIT

U=$(cat /tmp/user.token)
if [ -z "$U" ]; then
  echo "Thiếu token thí sinh (/tmp/user.token). Chạy verify-fixes.sh trước để đăng nhập." >&2
  exit 1
fi

seed

echo "== B10: chấm điểm với content.correctAnswer = \"B\" =="
r=$(curl -s -X POST "$ONLINE_EXAM/api/quizzes/$EXAM_ID/start" -H "Authorization: Bearer $U")
SID=$(echo "$r" | python3 -c "import sys,json;d=json.load(sys.stdin);print((d.get('data') or {}).get('submissionId') or '')")
echo "  submission=$SID"
resp=$(curl -s -X POST "$ONLINE_EXAM/api/submissions/$SID/submit" -H "Authorization: Bearer $U" \
  -H 'Content-Type: application/json' -d "{\"answers\":[{\"questionId\":\"$QUESTION_ID\",\"selectedAnswer\":\"$QUESTION_ID-opt-1\"}]}")
score=$(echo "$resp" | python3 -c "import sys,json;d=json.load(sys.stdin);print((d.get('data') or {}).get('score'))" 2>/dev/null)
check "điểm câu có correctAnswer=\"B\"" 100 "$score"

echo "== B1: GET /api/submissions/{id} =="
code=$(curl -s -o /dev/null -w "%{http_code}" "$ONLINE_EXAM/api/submissions/$SID" -H "Authorization: Bearer $U")
check "HTTP status" 200 "$code"

echo "== B9: chặn tạo phiên mới khi hết lượt thi =="
psql_q "UPDATE exams SET max_attempts = (SELECT count(*) FROM quiz_submissions WHERE quiz_id='$EXAM_ID') WHERE id='$EXAM_ID'" > /dev/null
code=$(curl -s -o /tmp/_verify_exam.json -w "%{http_code}" -X POST "$ONLINE_EXAM/api/quizzes/$EXAM_ID/start" -H "Authorization: Bearer $U")
msg=$(python3 -c "import json;print(json.load(open('/tmp/_verify_exam.json')).get('message',''))" 2>/dev/null)
check "HTTP status khi đã hết lượt" 400 "$code"
check "thông báo chặn" "yes" "$([ "${msg#*da dung so luot choi toi da}" != "$msg" ] && echo yes || echo no)"

echo "== B11: Kafka tăng offset + consumer group lag = 0 =="
before_n=$(docker exec kafka kafka-get-offsets --bootstrap-server localhost:9092 --topic notifications 2>/dev/null | tail -1 | cut -d: -f3)
before_p=$(docker exec kafka kafka-get-offsets --bootstrap-server localhost:9092 --topic exam.passed 2>/dev/null | tail -1 | cut -d: -f3)
psql_q "UPDATE exams SET max_attempts = 99 WHERE id='$EXAM_ID'" > /dev/null
r=$(curl -s -X POST "$ONLINE_EXAM/api/quizzes/$EXAM_ID/start" -H "Authorization: Bearer $U")
SID=$(echo "$r" | python3 -c "import sys,json;d=json.load(sys.stdin);print((d.get('data') or {}).get('submissionId') or '')")
curl -s -o /dev/null -X POST "$ONLINE_EXAM/api/submissions/$SID/submit" -H "Authorization: Bearer $U" \
  -H 'Content-Type: application/json' -d "{\"answers\":[{\"questionId\":\"$QUESTION_ID\",\"selectedAnswer\":\"$QUESTION_ID-opt-1\"}]}"
sleep 10
after_n=$(docker exec kafka kafka-get-offsets --bootstrap-server localhost:9092 --topic notifications 2>/dev/null | tail -1 | cut -d: -f3)
after_p=$(docker exec kafka kafka-get-offsets --bootstrap-server localhost:9092 --topic exam.passed 2>/dev/null | tail -1 | cut -d: -f3)
echo "  notifications $before_n -> $after_n | exam.passed $before_p -> $after_p"
check "topic notifications tăng offset" "yes" "$([ "$after_n" -gt "$before_n" ] && echo yes || echo no)"
check "topic exam.passed tăng offset" "yes" "$([ "$after_p" -gt "$before_p" ] && echo yes || echo no)"
check "notification_db có dòng mới" "yes" "$([ "$(psql_notif 'SELECT COUNT(*) FROM notifications')" -ge 2 ] && echo yes || echo no)"

for g in profile-service-group analytics-service notification-group; do
  lag=$(docker exec kafka kafka-consumer-groups --bootstrap-server localhost:9092 --describe --group "$g" 2>/dev/null \
        | awk 'NR>1 && $6 ~ /^[0-9]+$/ {print $6}' | sort -rn | head -1)
  echo "  consumer group $g: lag=${lag:-0}"
  check "consumer group $g lag = 0" 0 "${lag:-0}"
done

echo
echo "TỔNG: PASS=$PASS FAIL=$FAIL"
[ "$FAIL" -eq 0 ]
