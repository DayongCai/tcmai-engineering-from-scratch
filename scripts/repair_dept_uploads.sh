#!/usr/bin/env bash
# scripts/repair_dept_uploads.sh <dept>
# 把该院系远端字节不一致的分卷补齐：先重打（源已变才重打），再逐门上传，
# 每门最多 3 轮；收尾跑全库清单。用于上传被中断（HTTP 100/404、fork 失败）后的补课。
set -u
cd "$(dirname "$0")/.." || exit 1
export PATH="/c/Users/user/AppData/Local/ffmpeg:$PATH"
export PATH="/c/Users/user/AppData/Local/Programs/Python/Python312:$PATH"

DEPT="${1:?用法: repair_dept_uploads.sh <dept>}"
LOG=scratch/repair_${DEPT}.log
# 单实例：并发跑两份会互相删掉对方刚传的同名附件，附件数来回跳。
LOCK=scratch/.repair_uploads.lock
if [ -f "$LOCK" ]; then
  age=$(( $(date +%s) - $(stat -c %Y "$LOCK" 2>/dev/null || echo 0) ))
  if [ "$age" -lt 600 ]; then echo "已有 repair_dept_uploads 在跑（锁 $age 秒前），退出"; exit 0; fi
fi
echo $$ > "$LOCK"
trap 'rm -f "$LOCK"' EXIT
: > "$LOG"

for round in 1 2 3; do
  out=$(node scripts/verify_dept_uploads.js "$DEPT" 2>&1); vrc=$?
  if [ "$vrc" -eq 2 ]; then
    echo "✗ 取不到远端清单（verify 退 2），等 30s 重试" | tee -a "$LOG"
    sleep 30
    continue
  fi
  bad=$(echo "$out" | grep "^BAD" | awk '{print $2}' | sed 's/-v1-part-.*//')
  [ -z "$bad" ] && { echo "✓ $DEPT 全部一致（第 $round 轮前）" | tee -a "$LOG"; break; }
  echo "=== 第 $round 轮：$(echo "$bad" | wc -l) 门待补" | tee -a "$LOG"
  for sub in $bad; do
    touch "$LOCK"
    C="$DEPT/$sub"
    echo "--- $C" | tee -a "$LOG"
    node platform/pipeline/pack_release.js --course "$C" >> "$LOG" 2>&1
    bash scripts/publish_media_curl.sh "$C" >> "$LOG" 2>&1
  done
  sleep 10
done

bash scripts/publish_global_index.sh >> "$LOG" 2>&1
node scripts/verify_dept_uploads.js "$DEPT" 2>&1 | tail -4 | tee -a "$LOG"
