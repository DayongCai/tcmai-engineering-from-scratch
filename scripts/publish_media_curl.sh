#!/usr/bin/env bash
# scripts/publish_media_curl.sh <dept>/<subject>
#
# 用 curl 把某门课的分卷推到 tcm-course-media 的 media-v1 Release。
# 为什么不用 publish_release_github.py：它走 urllib，大文件必然
# `http.client.IncompleteRead`（实测 545 MB 连续两次失败）；curl 一次过。
#
# 幂等规则：
#   1) 远端同名附件字节数与本地一致 → 跳过
#   2) 不一致 → 按「名字」删掉远端同名附件（不用缓存 id，避免删错代次）→ 重传
#   3) 若仍 422（上次中断留下的空壳）→ 刷新列表再删一次，重传一次
#
# Windows 坑：curl -o /dev/null 在 MSYS 下返回 23（写失败），故所有输出落临时文件。
set -u
cd "$(dirname "$0")/.." || exit 1

COURSE="${1:?用法: publish_media_curl.sh <dept>/<subject>}"
TOK="$(cat .github-token)"
API=https://api.github.com/repos/DayongCai/tcm-course-media
UP=https://uploads.github.com/repos/DayongCai/tcm-course-media
H_AUTH="Authorization: Bearer $TOK"
H_ACC="Accept: application/vnd.github+json"

REL_ID=460690089
BUNDLE_DIR="D:/tcm-release/${COURSE//\//__}"
SUBJ="$(basename "$COURSE")"
SINK="${LOCALAPPDATA:-/tmp}/Temp/curl_sink.txt"
mkdir -p "$(dirname "$SINK")" 2>/dev/null || true
: > "$SINK"

[ -d "$BUNDLE_DIR" ] || { echo "✗ 没有分卷目录：$BUNDLE_DIR（先跑 pack_release --course $COURSE）"; exit 1; }

fetch_assets() {
  curl -sS --max-time 90 -H "$H_AUTH" -H "$H_ACC" "$API/releases/tags/media-v1" -o "$SINK" 2>/dev/null
  node -e '
const fs=require("fs");
const j=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
const m={};(j.assets||[]).forEach(a=>{(m[a.name]=m[a.name]||[]).push({id:a.id,size:a.size});});
fs.writeFileSync("scratch/.rel_assets.json",JSON.stringify(m));
' "$SINK" 2>/dev/null || echo '{}' > scratch/.rel_assets.json
}

remote_sizes() {
  node -e 'const m=require("./scratch/.rel_assets.json");const e=m[process.argv[1]]||[];console.log(e.map(x=>x.size).join(","))' "$1" 2>/dev/null
}

delete_name() {
  local ids id code
  ids=$(node -e 'const m=require("./scratch/.rel_assets.json");const e=m[process.argv[1]]||[];console.log(e.map(x=>x.id).join(" "))' "$1" 2>/dev/null)
  [ -n "$ids" ] || return 0
  for id in $ids; do
    code=$(curl -sS -X DELETE -H "$H_AUTH" -H "$H_ACC" -o "$SINK" -w "%{http_code}" "$API/releases/assets/$id")
    [ "$code" = "204" ] && echo "  - 旧附件 $1 已删（id $id）"
  done
}

post_asset() {
  curl -sS --retry 3 --retry-delay 8 --max-time 3600 -X POST \
    "$UP/releases/$REL_ID/assets?name=$2" \
    -H "$H_AUTH" -H "$H_ACC" -H "Content-Type: application/octet-stream" \
    --data-binary @"$1" -o "$SINK" -w "%{http_code}"
}

put_asset() {
  local path="$1" name="$2" size rem code
  [ -f "$path" ] || return 0
  size=$(stat -c %s "$path")
  rem=$(remote_sizes "$name")
  if [ -n "$rem" ] && echo ",$rem," | grep -q ",$size,"; then echo "  = $name 已在（$size 字节）"; return 0; fi
  if [ -n "$rem" ]; then delete_name "$name"; fetch_assets; fi
  code=$(post_asset "$path" "$name")
  if [ "$code" = "422" ]; then
    echo "  ! $name 422，刷新列表再删一次重传"
    fetch_assets; delete_name "$name"; fetch_assets
    code=$(post_asset "$path" "$name")
  fi
  if [ "$code" = "201" ] || [ "$code" = "200" ]; then
    echo "  ↑ $name http=$code $size 字节"
  else
    echo "  ✗ $name http=$code"
    return 1
  fi
}

fetch_assets
rc=0
for f in "$BUNDLE_DIR"/*.tar; do
  [ -f "$f" ] || continue
  put_asset "$f" "$(basename "$f")" || rc=1
done
put_asset "D:/tcm-media/$COURSE/publish.json" "$SUBJ-publish.json" || rc=1
# 全库级清单（bundle-index / index-global）每门课都改一遍，并行上传必撞 422；
# 默认不在这里传，收口时用 scripts/publish_global_index.sh 统一传一次。
if [ "${PUBLISH_GLOBAL:-0}" = "1" ]; then
  put_asset "D:/tcm-release/bundle-index.json" "bundle-index.json" || rc=1
  put_asset "D:/tcm-media/index.json" "index-global.json" || rc=1
fi

if [ $rc -eq 0 ]; then echo "✓ $COURSE 已发布"; else echo "✗ $COURSE 有附件未上传"; fi
exit $rc
