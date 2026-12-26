#!/usr/bin/env bash
# scripts/rerender_stale_narration.sh —— W2：重跑「旧音频错配」章（默认队列 = check_narration_audio_rate.js >8 字/秒 的章）
#
# 用法：
#   bash scripts/rerender_stale_narration.sh [--limit N] [--workers K] [--queue <清单>]
#
# 每个待修章做的事（全部幂等、可续跑）：
#   1) 删掉该章 narration/audio 下旧 mp3 / .txt.sha1（旧音频来源不明，不能留；sha1 是被旧规则洗白的新文字哈希）
#   2) synthesize_narration.js --chapter   （修正后的规则：无旁注=过期；失败最多重试 3 次）
#   3) build_subtitles.js --chapter → build_video.js --chapter（字幕与成片按新配音时长重出）
#   4) 删掉 build_video 留下的 part-*.mp4（半套分片会让 test_platform_pipeline 判红）
#   5) check_narration_audio_rate.js --chapter 复验 字/秒 ≤ 8 才把 key 写进 scratch/narration_rerender_done.txt
#
# 状态：scratch/narration_rerender_done.txt（一行一个 dept/subject/chapter，已修完）
# 日志：scratch/narration_rerender.log（逐章阶段输出）
# 锁：  scratch/narration_rerender.lock（同机只允许一个实例）
set -u
cd "$(dirname "$0")/.." || exit 1
export PATH="/c/Users/user/AppData/Local/Programs/Python/Python312:$PATH"
export PATH="/c/Users/user/AppData/Local/Programs/Python/Python312/Scripts:$PATH"
export PATH="/c/Users/user/AppData/Local/ffmpeg:$PATH"

LIMIT=0; WORKERS=2; QUEUE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --limit) LIMIT="$2"; shift 2;;
    --workers) WORKERS="$2"; shift 2;;
    --queue) QUEUE="$2"; shift 2;;
    *) echo "未知参数 $1"; exit 2;;
  esac
done

STATE=scratch
mkdir -p "$STATE"
LOCK="$STATE/narration_rerender.lock"
if ! mkdir "$LOCK" 2>/dev/null; then
  PID=$(cat "$LOCK/pid" 2>/dev/null || echo 0)
  if [ "${PID:-0}" -gt 0 ] && kill -0 "$PID" 2>/dev/null; then
    echo "已有实例在跑 (pid=$PID)，退出"; exit 0
  fi
  rm -rf "$LOCK"; mkdir "$LOCK" || exit 0
fi
echo $$ > "$LOCK/pid"
trap 'rm -rf "$LOCK"' EXIT

LOG="$STATE/narration_rerender.log"
DONE="$STATE/narration_rerender_done.txt"
COURSES_TOUCHED="$STATE/narration_rerender_courses.txt"
STARTED="$STATE/narration_rerender_started.txt"
touch "$DONE" "$COURSES_TOUCHED" "$STARTED"
REPORT=data/narration-rate-suspect.json

if [ -z "$QUEUE" ]; then
  node scripts/check_narration_audio_rate.js --json="$REPORT" > /dev/null 2>&1 || { echo "体检脚本失败"; exit 1; }
  node -e "const j=require('./$REPORT'); for (const c of j.chapters) console.log(c.key)" > "$STATE/narration_rerender_all.txt"
  QUEUE="$STATE/narration_rerender_all.txt"
fi

# 过滤已完成的；再按 --limit 截断
grep -vxF -f "$DONE" "$QUEUE" 2>/dev/null | awk 'NF' > "$STATE/narration_rerender_pending.txt"
TOTAL=$(wc -l < "$STATE/narration_rerender_pending.txt" | tr -d ' ')
if [ "$LIMIT" -gt 0 ] 2>/dev/null; then
  head -n "$LIMIT" "$STATE/narration_rerender_pending.txt" > "$STATE/narration_rerender_take.txt"
else
  cp "$STATE/narration_rerender_pending.txt" "$STATE/narration_rerender_take.txt"
fi
N=$(wc -l < "$STATE/narration_rerender_take.txt" | tr -d ' ')
echo "$(date '+%F %T') 开始：队列待修 $TOTAL 章 · 本轮取 $N 章 · workers=$WORKERS"

fix_one() {
  local dept="$1" subject="$2" chapter="$3"
  local key="$dept/$subject/$chapter"
  local audioDir="platform/courses/$key/narration/audio"
  {
    echo "=== $(date '+%F %T') START $key"
  } >> "$LOG"
  # 先验 1：口播速度（章级 ≤8 字/秒）；先验 2：每段 audio/ 文件真的在且 ≥1 KB（体检只看 lesson.json，
  # 文件被删/失败段还留着旧 audioSeconds 时体检会误判，所以这里必须再验一遍文件）。
  AUDIO_RATE_OK=0
  if node scripts/check_narration_audio_rate.js --chapter "$key" > /dev/null 2>&1; then AUDIO_RATE_OK=1; fi
  if ! node -e "
      const fs=require('fs'),path=require('path');
      const j=require('./platform/courses/$key/narration/lesson.json');
      const ad='./platform/courses/$key/narration/audio';
      const miss=[];
      for(const s of j.segments){
        const nnn=String(s.n).padStart(3,'0');
        const ok=['.mp3','.wav'].some(ext=>{try{return fs.statSync(path.join(ad,nnn+ext)).size>=1024}catch(e){return false}});
        if(!ok||s.audioSeconds==null||!(s.audioSeconds>0))miss.push(s.n);
      }
      if(miss.length){console.error('缺失音频段',miss);process.exit(1)}
    " > /dev/null 2>&1; then AUDIO_FILES_OK=0; else AUDIO_FILES_OK=1; fi
  if [ "$AUDIO_RATE_OK" = "1" ] && [ "$AUDIO_FILES_OK" = "1" ]; then
    echo "--- $(date '+%F %T') audio already ok, skip synth: $key" >> "$LOG"
  else
    # 只有「第一次修这章」且体检判定异常（旧音频+被洗白的旁注）才整章清空；
    # 部分失败再进来（或只是缺文件）时保留已合成的段，靠 .txt.sha1 旁注让 synthesize 只补缺的段。
    if ! grep -qxF "$key" "$STARTED" 2>/dev/null; then
      if [ "$AUDIO_RATE_OK" != "1" ]; then
        rm -f "$audioDir"/*.mp3 "$audioDir"/*.txt.sha1 "$audioDir"/*.wav
      fi
      echo "$key" >> "$STARTED"
    fi
    if ! node platform/pipeline/synthesize_narration.js "$dept/$subject" --chapter "$chapter" >> "$LOG" 2>&1; then
      echo "=== $(date '+%F %T') FAIL synth $key" >> "$LOG"; return 1
    fi
    if ! node -e "
      const fs=require('fs'),path=require('path');
      const j=require('./platform/courses/$key/narration/lesson.json');
      const ad='./platform/courses/$key/narration/audio';
      const miss=[];
      for(const s of j.segments){
        const nnn=String(s.n).padStart(3,'0');
        const ok=['.mp3','.wav'].some(ext=>{try{return fs.statSync(path.join(ad,nnn+ext)).size>=1024}catch(e){return false}});
        if(!ok||s.audioSeconds==null||!(s.audioSeconds>0))miss.push(s.n);
      }
      if(miss.length){console.error('缺失音频段',miss);process.exit(1)}
    " >> "$LOG" 2>&1; then
      echo "=== $(date '+%F %T') FAIL missing-audio $key" >> "$LOG"; return 1
    fi
  fi
  if ! node platform/pipeline/build_subtitles.js "$dept/$subject" --chapter "$chapter" >> "$LOG" 2>&1; then
    echo "=== $(date '+%F %T') FAIL subtitles $key" >> "$LOG"; return 1
  fi
  if ! node platform/pipeline/build_video.js "$dept/$subject" --chapter "$chapter" >> "$LOG" 2>&1; then
    echo "=== $(date '+%F %T') FAIL video $key" >> "$LOG"; return 1
  fi
  rm -f platform/courses/"$key"/video/part-*.mp4
  # 成片后再跑一次字幕：字幕在成片前生成（要嵌轨），但 videoSeconds 只有成片存在时才量得出
  if ! node platform/pipeline/build_subtitles.js "$dept/$subject" --chapter "$chapter" >> "$LOG" 2>&1; then
    echo "=== $(date '+%F %T') FAIL subtitles-refresh $key" >> "$LOG"; return 1
  fi
  if ! node scripts/check_narration_audio_rate.js --chapter "$key" >> "$LOG" 2>&1; then
    echo "=== $(date '+%F %T') FAIL verify-rate $key" >> "$LOG"; return 1
  fi
  if grep -qxF "$key" "$DONE" 2>/dev/null; then :; else echo "$key" >> "$DONE"; fi
  if grep -qxF "$dept/$subject" "$COURSES_TOUCHED" 2>/dev/null; then :; else echo "$dept/$subject" >> "$COURSES_TOUCHED"; fi
  echo "=== $(date '+%F %T') OK $key" >> "$LOG"
  return 0
}
export -f fix_one
export LOG DONE COURSES_TOUCHED STARTED

cat "$STATE/narration_rerender_take.txt" | xargs -r -P "$WORKERS" -I{} bash -c 'IFS=/ read -r d s c <<< "{}"; fix_one "$d" "$s" "$c"'

# 收尾：每章时长变了 → 回写各门 course.yaml 的 measured_minutes/video 状态（test_platform_pipeline 要对账；
# 按课程去重、在所有 worker 结束后串行做，避免两个 worker 同时写同一份 yaml 互相覆盖）
if [ -s "$COURSES_TOUCHED" ]; then
  sort -u "$COURSES_TOUCHED" | while read -r course; do
    python scripts/sync_course_yaml_media.py "$course" >> "$LOG" 2>&1 || echo "=== $(date '+%F %T') FAIL course-yaml $course" >> "$LOG"
  done
fi

DONEN=$(wc -l < "$DONE" | tr -d ' ')
echo "$(date '+%F %T') 本轮结束：累计已修 $DONEN 章（/ 队列 $(wc -l < "$QUEUE" | tr -d ' ')）"
tail -3 "$LOG" | cut -c1-160
