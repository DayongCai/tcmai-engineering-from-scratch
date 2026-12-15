#!/usr/bin/env bash
# scripts/report_dept_done.sh <dept>
# 等该院系的收口跑完（scratch/watch_<dept>.log 出现 "pipeline rc="），
# 然后打出：分卷字节数、远端 media-v1 附件核对、本机 check 结果。
set -u
cd "$(dirname "$0")/.." || exit 1
DEPT="${1:?用法: report_dept_done.sh <dept>}"
LOG="scratch/watch_${DEPT}.log"

# 等收口结束（最长 36 小时）
for _ in $(seq 1 2160); do
  grep -q "pipeline rc=" "$LOG" 2>/dev/null && break
  sleep 60
done

grep -q "pipeline rc=" "$LOG" || { echo "$DEPT 收口未在 36 小时内完成"; exit 2; }
RC=$(sed -n 's/.*pipeline rc=\([0-9]*\).*/\1/p' "$LOG" | tail -1)

echo "=== $DEPT 收口 rc=$RC"
echo
echo "本地分卷："
for d in "D:/tcm-release/${DEPT}__"*; do
  [ -d "$d" ] || continue
  for f in "$d"/*.tar; do
    [ -f "$f" ] || continue
    printf "  %-58s %12s 字节\n" "$(basename "$f")" "$(stat -c %s "$f")"
  done
done

echo
echo "远端 media-v1 核对："
TOK="$(cat .github-token)"
curl -sS --max-time 120 -H "Authorization: Bearer $TOK" -H "Accept: application/vnd.github+json" \
  https://api.github.com/repos/DayongCai/tcm-course-media/releases/tags/media-v1 -o scratch/.rel_final.json 2>/dev/null
node -e '
const fs=require("fs");
const j=JSON.parse(fs.readFileSync("scratch/.rel_final.json","utf8"));
const dept=process.argv[1];
const mine=(j.assets||[]).filter(a=>a.name.startsWith(dept.replace(/-[a-z].*/,""))||a.name.includes(dept.replace(/^[0-9]+-/,"")));
const pref=(j.assets||[]).filter(a=>a.name.includes("-v1-part-")||a.name.includes("-publish.json"));
let n=0,tot=0;
for(const a of (j.assets||[])){
  if(!a.name.match(new RegExp(dept.replace(/[^a-z0-9-]/gi,"")))) continue;
  n++;tot+=a.size;console.log("  "+String(a.size).padStart(12)+"  "+a.name);
}
console.log(`  小计 ${n} 个附件 · ${(tot/1048576).toFixed(1)} MB`);
console.log(`  全 release 附件总数 ${(j.assets||[]).length}`);
' "$DEPT" 2>/dev/null || echo "  （远端核对失败）"

echo
echo "本机检查："
grep -E "^✗|❌|DRIFT" "scratch/check_${DEPT}.out" 2>/dev/null | head -5 || echo "  无红灯记录"
tail -1 "scratch/check_${DEPT}.out" 2>/dev/null
