#!/usr/bin/env bash
# scripts/watch_dept_then_pipeline.sh <dept> [轮询秒数]
# 盯某个院系的渲染进度，待渲章归零后自动跑 pipeline_dept.sh（HLS → 打包 → 上传 → 台账）。
set -u
cd "$(dirname "$0")/.." || exit 1
DEPT="${1:?用法: watch_dept_then_pipeline.sh <dept> [秒]}"
EVERY="${2:-600}"
LOG="scratch/watch_${DEPT}.log"
: > "$LOG"

left() {
  node scripts/count_stale_chapters.js "$DEPT" 2>/dev/null | sed -n 's|.*:  *\([0-9][0-9]*\) /.*|\1|p'
}

while :; do
  L=$(left)
  echo "$(date '+%F %H:%M') $DEPT 待渲 ${L:-?}" >> "$LOG"
  if [ "${L:-x}" = "0" ]; then
    echo "$(date '+%F %H:%M') 渲染已齐，开始 HLS / 打包 / 上传" >> "$LOG"
    bash scripts/pipeline_dept.sh "$DEPT" >> "$LOG" 2>&1
    echo "$(date '+%F %H:%M') pipeline rc=$?" >> "$LOG"
    break
  fi
  sleep "$EVERY"
done
