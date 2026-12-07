#!/usr/bin/env bash
#
# Dừng toàn bộ stack IOES (tiến trình nền do start-all-services.sh khởi động).
#
#   bash Code-spark/scripts/stop-all-services.sh

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVICES_DIR="$(cd "$SCRIPT_DIR/../services" && pwd)"

echo "=== Dừng stack IOES ==="

# Service Node.js: dừng theo đường dẫn entrypoint để không nhầm tiến trình khác.
for entry in "online_exam_service:server.js" "proctoring-service:server.js" \
             "token-reward-service:server.js" "ai-service:src/server.js" \
             "multisig-service:src/server.js" "copyright-service:src/server.js"; do
  name="${entry%%:*}"
  file="${entry#*:}"
  pkill -f "$SERVICES_DIR/$name/$file" 2>/dev/null && echo "→ dừng $name"
done

# Service Java: dừng theo tên jar.
for svc in discovery-service config-server api-gateway identity-service course-service \
           profile-service exam-service notification-service analytics-service; do
  pkill -f "$SERVICES_DIR/$svc/target/$svc-1.0.0-SNAPSHOT.jar" 2>/dev/null && echo "→ dừng $svc"
done

sleep 2
echo "Hoàn tất."
