#!/usr/bin/env bash
# scripts/retry_publish_until_ok.sh <dept>/<subject> [最多轮数]
# 网络抖动（curl 56 / http 100 / 404）时反复补传同一门课，直到 verify 一致。
set -u
cd "$(dirname "$0")/.." || exit 1
C="${1:?用法: retry_publish_until_ok.sh <dept>/<subject> [tries]}"
TRIES="${2:-40}"
SUBJ="$(basename "$C")"
LOG="scratch/retry_publish_${SUBJ}.log"
: > "$LOG"
for i in $(seq 1 "$TRIES"); do
  echo "== try $i $(date '+%F %H:%M')" >> "$LOG"
  bash scripts/publish_media_curl.sh "$C" >> "$LOG" 2>&1
  if [ $? -eq 0 ]; then
    echo "✓ $C 第 $i 轮成功" | tee -a "$LOG"
    exit 0
  fi
  sleep 45
done
echo "✗ $C $TRIES 轮均失败" | tee -a "$LOG"
exit 1
