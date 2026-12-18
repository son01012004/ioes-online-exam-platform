#!/usr/bin/env bash
# Chạy bộ kiểm thử bảo mật JWT/blockchain trên stack đang chạy.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PYTHON="${PYTHON:-python3}"
exec "$PYTHON" "$ROOT/scripts/jwt_security_check.py" "$@"
