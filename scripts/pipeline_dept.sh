#!/usr/bin/env bash
# scripts/pipeline_dept.sh <dept> —— 一个院系跑完重渲后的收口：HLS → 打包 → 上传 → 台账回写
#
#   bash scripts/pipeline_dept.sh 01-zhongyi
#
# 前置：该院系已由 batch_render_videos.sh 全部渲完（本脚本会先核一遍，还有待渲章就退出）。
# 顺序固定：
#   1) 逐课 build_hls.js（切片 + publish.json）
#   2) 逐课 pack_release.js --course（离线分卷）
#   3) 逐课 publish_media_curl.sh（curl 直传，幂等）
#   4) 台账 / 挂接 / 教材链 回写 + npm run check
set -u
cd "$(dirname "$0")/.." || exit 1
export PATH="/c/Users/user/AppData/Local/ffmpeg:$PATH"
export PATH="/c/Users/user/AppData/Local/Programs/Python/Python312:$PATH"

DEPT="${1:?用法: pipeline_dept.sh <dept>}"
LOG=scratch/pipeline_${DEPT}.log
: > "$LOG"

# ① 前置核对：还有待渲章就退出（不给半成品发版）
LEFT=$(node scripts/count_stale_chapters.js "$DEPT" --plain)

if [ "$LEFT" != "0" ]; then
  echo "✗ $DEPT 还有 $LEFT 章待渲，先跑 batch_render_videos.sh $DEPT" | tee -a "$LOG"
  exit 1
fi
echo "=== $DEPT 渲染已齐，开始 HLS / 打包 / 上传 $(date '+%F %H:%M')" | tee -a "$LOG"

for s in $(ls "departments/$DEPT"); do
  [ -d "departments/$DEPT/$s/chapters" ] || continue
  C="$DEPT/$s"
  echo "--- $C" | tee -a "$LOG"
  node platform/pipeline/build_hls.js "$C" >> "$LOG" 2>&1 || echo "  ✗ HLS 失败：$C" | tee -a "$LOG"
  node scripts/purge_stale_audio.js "$C" >> "$LOG" 2>&1
  python scripts/sync_course_yaml_media.py "$C" >> "$LOG" 2>&1 || echo "  ✗ course.yaml 回写失败：$C" | tee -a "$LOG"
  node platform/pipeline/pack_release.js --course "$C" >> "$LOG" 2>&1 || echo "  ✗ 打包失败：$C" | tee -a "$LOG"
  bash scripts/publish_media_curl.sh "$C" >> "$LOG" 2>&1 || echo "  ✗ 上传失败：$C" | tee -a "$LOG"
done

# ④ 台账与派生件（顺序同 rebuild:all：lessons → ledger → links；
#    2026-12-20 实测：links 放在 lessons 之前，check 必报「video-textbook-links 与重算结果不一致」）
bash scripts/publish_global_index.sh >> "$LOG" 2>&1 || echo "  ✗ 全库清单上传失败" | tee -a "$LOG"
node scripts/build_video_lessons.js >> "$LOG" 2>&1
node scripts/build_video_ledger.js >> "$LOG" 2>&1
node scripts/build_video_textbook_links.js >> "$LOG" 2>&1
python scripts/build_textbook_chain.py >> "$LOG" 2>&1
npm run check > scratch/check_${DEPT}.out 2>&1
RC=$?
echo "=== $DEPT 收口完成 rc=$RC  $(date '+%F %H:%M')" | tee -a "$LOG"
grep -E "^✗|❌|DRIFT" scratch/check_${DEPT}.out | head -5
exit $RC
