#!/usr/bin/env bash
# scripts/watch_dept_then_pipeline.sh <dept> [轮询秒数]
# 守门哨：盯某个院系的待渲章，归零后自动跑 pipeline_dept.sh（HLS → 打包 → 上传 → 台账）。
#
# 与 cron tick（tcm_media_closeout_tick.sh）共用同一套状态契约，二者可并存：
#   · 执行者互斥：共用 scratch/.pipeline_dept.lock（原子 mkdir），起跑前先看有没有
#     pipeline_dept 在跑（wmic 判活），绝不起第二个执行者；
#   · 成功判据与 tick 一致：日志里有「=== <dept> 收口完成」且无 ✗ HLS/打包/上传/全库 行
#     （rc 不参与判定——别的院系还没收口时，全库 npm run check 必然是红的）；
#   · 成功后写 scratch/closeout_state/<dept>.done，tick 见到 .done 就不再排队。
# 失败（有 ✗ 行）→ 睡 15 分钟再试；pipeline_dept 幂等（tar 源未变就跳过、上传幂等）。
set -u
cd "$(dirname "$0")/.." || exit 1
export PATH="/c/Users/user/AppData/Local/ffmpeg:$PATH"
export PATH="/c/Users/user/AppData/Local/Programs/Python/Python312:$PATH"

DEPT="${1:?用法: watch_dept_then_pipeline.sh <dept> [秒]}"
EVERY="${2:-600}"
LOG="scratch/watch_${DEPT}.log"
PLOG="scratch/pipeline_${DEPT}.log"
STATE=scratch/closeout_state
LOCKD=scratch/.pipeline_dept.lock
mkdir -p "$STATE"

left() { node scripts/count_stale_chapters.js "$DEPT" --plain 2>/dev/null | tail -1; }
pipeline_running() { wmic process where "name='bash.exe'" get CommandLine 2>/dev/null | tr -d '\r' | grep -q 'scripts/pipeline_dept.sh'; }
bad_lines() { grep -c '✗ HLS 失败\|✗ 打包失败\|✗ 上传失败\|✗ 全库' "$PLOG" 2>/dev/null || true; }
take_lock() {
  mkdir "$LOCKD" 2>/dev/null && return 0
  if pipeline_running; then return 1; fi
  rmdir "$LOCKD" 2>/dev/null
  mkdir "$LOCKD" 2>/dev/null
}

while :; do
  if [ -f "$STATE/$DEPT.done" ]; then
    echo "$(date '+%F %H:%M') $DEPT 已 done → 守门哨退出" >> "$LOG"
    break
  fi
  if pipeline_running; then
    echo "$(date '+%F %H:%M') 已有 pipeline_dept 在跑，等它" >> "$LOG"
    sleep "$EVERY"; continue
  fi
  L=$(left)
  echo "$(date '+%F %H:%M') $DEPT 待渲 ${L:-?}" >> "$LOG"
  if [ "${L:-x}" = "0" ]; then
    if ! take_lock; then
      echo "$(date '+%F %H:%M') 抢锁失败（已有执行者），下一轮再看" >> "$LOG"
      sleep "$EVERY"; continue
    fi
    echo "$(date '+%F %H:%M') 渲染已齐，起 pipeline_dept" >> "$LOG"
    bash scripts/pipeline_dept.sh "$DEPT" >/dev/null 2>&1
    RC=$?
    BAD=$(bad_lines)
    echo "$(date '+%F %H:%M') pipeline rc=$RC 失败行=${BAD:-?}" >> "$LOG"
    if [ "${BAD:-1}" -eq 0 ] && grep -q "=== ${DEPT} 收口完成" "$PLOG" 2>/dev/null; then
      echo "done $(date '+%F %H:%M') rc=$RC" > "$STATE/$DEPT.done"
      rmdir "$LOCKD" 2>/dev/null
      echo "$(date '+%F %H:%M') 收口成功 → 写 $STATE/$DEPT.done" >> "$LOG"
      break
    fi
    rmdir "$LOCKD" 2>/dev/null
    echo "$(date '+%F %H:%M') 有失败行，等 15 分钟重试" >> "$LOG"
    sleep 900
  else
    sleep "$EVERY"
  fi
done
