#!/usr/bin/env bash
# Light docker stats sampler: one sample every 5 seconds, stops after DURATION seconds.
set -uo pipefail
OUT="${1:?usage: collect_docker_stats.sh <csv> <seconds>}"
DURATION="${2:?usage: collect_docker_stats.sh <csv> <seconds>}"
mkdir -p "$(dirname "$OUT")"
echo 'ts,container,cpu_pct,mem_used,mem_limit,mem_pct,net_io' > "$OUT"
end=$(( $(date +%s) + DURATION ))
while [ "$(date +%s)" -lt "$end" ]; do
  ts=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  docker stats --no-stream --format '{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}|{{.MemPerc}}|{{.NetIO}}' 2>/dev/null \
    | while IFS='|' read -r name cpu mem memp net; do
        used=${mem%%/*}; used=${used// /}
        limit=${mem##*/}; limit=${limit// /}
        printf '%s,%s,%s,%s,%s,%s,%s\n' "$ts" "$name" "${cpu%\%}" "$used" "$limit" "${memp%\%}" "${net//,/ }"
      done >> "$OUT"
  sleep 5
done
