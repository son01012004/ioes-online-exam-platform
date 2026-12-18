#!/usr/bin/env bash
# Pre-flight resource check before starting CodeSpark stack.
# Read-only: does not start, stop, or modify any container.
set -uo pipefail

WARN=0
info() { printf '  %-28s %s\n' "$1" "$2"; }
warn() { printf '  %-28s %s\n' "$1" "$2"; WARN=$((WARN + 1)); }

echo "== RAM =="
if command -v free >/dev/null 2>&1; then
  available_mb=$(free -m | awk '/^Mem:/ {print $7}')
  total_mb=$(free -m | awk '/^Mem:/ {print $2}')
  info "available / total" "${available_mb}MB / ${total_mb}MB"
  if [ "$available_mb" -lt 2048 ]; then
    warn "RAM" "chỉ còn ${available_mb}MB (<2GB); nên đóng bớt service/profile"
  fi
else
  warn "RAM" "không đọc được (thiếu lệnh free)"
fi

echo "== Disk =="
if command -v df >/dev/null 2>&1; then
  free_gb=$(df -BG . | awk 'NR==2 {gsub(/G/,"",$4); print $4}')
  info "free disk (workspace)" "${free_gb}GB"
  if [ "${free_gb:-0}" -lt 10 ]; then
    warn "Disk" "chỉ còn ${free_gb}GB (<10GB); dataset ~2.4GB"
  fi
else
  warn "Disk" "không đọc được (thiếu lệnh df)"
fi

echo "== Ports =="
ports=(5432 5433 6379 7545 8080 8081 9092 9999 5001)
for p in "${ports[@]}"; do
  if command -v ss >/dev/null 2>&1 && ss -ltn "sport = :$p" 2>/dev/null | grep -q LISTEN; then
    info "$p" "ĐANG BẬN"
  else
    info "$p" "rảnh"
  fi
done

echo "== Docker =="
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  info "daemon" "OK ($(docker --version))"
  running=$(docker ps --format '{{.Names}}' | tr '\n' ' ')
  info "containers running" "${running:-none}"
else
  warn "Docker" "daemon không khả dụng hoặc chưa cài"
fi

echo "== GPU =="
if command -v nvidia-smi >/dev/null 2>&1 && nvidia-smi -L >/dev/null 2>&1; then
  info "GPU" "$(nvidia-smi --query-gpu=name,memory.total --format=csv,noheader | head -n 1)"
  if docker info 2>/dev/null | grep -qi 'nvidia'; then
    info "nvidia-container-toolkit" "OK"
  else
    warn "nvidia-container-toolkit" "chưa thấy runtime nvidia trong docker info"
  fi
else
  info "GPU" "không phát hiện (dùng profile ai-cpu)"
fi

echo
if [ "$WARN" -gt 0 ]; then
  echo "Cảnh báo: $WARN mục cần kiểm tra trước khi up stack."
else
  echo "Đủ tài nguyên để chạy lần lượt các profile (infra -> core -> ai-cpu/ai-gpu)."
fi
exit 0
