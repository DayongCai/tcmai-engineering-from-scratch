#!/usr/bin/env bash
# scripts/batch_render_videos.sh —— 全库按章重渲视频（正文变了就重出成片）
#
#   bash scripts/batch_render_videos.sh                 # 全库，按院系顺序
#   bash scripts/batch_render_videos.sh 05-huli         # 只跑一个院系
#   bash scripts/batch_render_videos.sh 05-huli 3       # 该院系 3 个并发
#
# 判据（可续跑）：docs/zh.md 比 video/lesson.mp4 新 → 该章要重渲；否则跳过。
# 每章固定六段链：extract_narration → build_slides → synthesize_narration →
#                build_subtitles → render_frames → build_video
# 任一段失败即记入失败清单并跳过该章，不中断整批。
set -u
cd "$(dirname "$0")/.." || exit 1

DEPT="${1:-}"
JOBS="${2:-2}"

# 单实例锁：cron 每 30 分钟拉起一次，上一次没跑完就跳过，避免两批抢同一章
LOCK=scratch/.batch_render.lock
if [ -e "$LOCK" ] && kill -0 "$(cat "$LOCK")" 2>/dev/null; then
  echo "上一批仍在跑（pid $(cat "$LOCK")），本次跳过" >&2
  exit 0
fi
echo $$ > "$LOCK"
trap 'rm -f "$LOCK"' EXIT
LOG=scratch/batch_render.log
FAILED=scratch/batch_render_failed.txt
: > "$FAILED"

chain_one() {
  local dept="$1" sub="$2" ch="$3"
  local doc="departments/$dept/$sub/chapters/$ch/docs/zh.md"
  local mp4="platform/courses/$dept/$sub/$ch/video/lesson.mp4"
  [ -f "$doc" ] || return 0
  if [ -f "$mp4" ] && [ "$mp4" -nt "$doc" ]; then return 0; fi

  for st in extract_narration build_slides synthesize_narration build_subtitles render_frames build_video; do
    if ! node platform/pipeline/$st.js "$dept/$sub" --chapter "$ch" >> "$LOG" 2>&1; then
      echo "$dept/$sub/$ch 失败于 $st" >> "$FAILED"
      return 1
    fi
  done
  if [ -f "$mp4" ]; then
    local dur
    dur=$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$mp4" 2>/dev/null || echo 0)
    echo "OK $dept/$sub/$ch $(printf '%.0f' "${dur:-0}")s" >> scratch/batch_render_done.txt
  fi
  return 0
}

export -f chain_one
export LOG FAILED

depts=$( [ -n "$DEPT" ] && echo "$DEPT" || ls departments )
for d in $depts; do
  [ -d "departments/$d" ] || continue
  echo "=== 院系 $d  $(date '+%F %H:%M')" | tee -a "$LOG"
  for s in $(ls "departments/$d"); do
    [ -d "departments/$d/$s/chapters" ] || continue
    for c in $(ls "departments/$d/$s/chapters"); do
      echo "$d $s $c"
    done
  done | xargs -P "$JOBS" -n 3 bash -c 'chain_one "$0" "$1" "$2"'
done

echo "=== 完成 $(date '+%F %H:%M')" | tee -a "$LOG"
[ -s "$FAILED" ] && { echo "失败清单：$FAILED"; exit 1; }
exit 0
