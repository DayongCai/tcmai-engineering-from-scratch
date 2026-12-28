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
# 串行锁：publish_media_curl 用 scratch/.rel_page_*.json / .rel_assets.json / curl_sink.txt 共享临时文件，
# 两个院系并行上传会互相覆盖清单 → 误删/误报 422/上传失败（2026-12-28 三 lane 并发实测 11 门失败）。
# 用目录锁把「抓清单→删旧→上传」整段串行化；持锁进程死了自动清锁。
LOCK="scratch/publish_media.lock"
while ! mkdir "$LOCK" 2>/dev/null; do
  LPID=$(cat "$LOCK/pid" 2>/dev/null || echo 0)
  if [ "${LPID:-0}" -gt 0 ] && ! kill -0 "$LPID" 2>/dev/null; then rm -rf "$LOCK"; continue; fi
  echo "… 等待另一个 publish_media_curl 完成 (pid=${LPID:-?})"
  sleep 10
done
echo $$ > "$LOCK/pid"
trap 'rm -rf "$LOCK"' EXIT
BUNDLE_DIR="D:/tcm-release/${COURSE//\//__}"
SUBJ="$(basename "$COURSE")"
SINK="${LOCALAPPDATA:-/tmp}/Temp/curl_sink.txt"
mkdir -p "$(dirname "$SINK")" 2>/dev/null || true
: > "$SINK"

[ -d "$BUNDLE_DIR" ] || { echo "✗ 没有分卷目录：$BUNDLE_DIR（先跑 pack_release --course $COURSE）"; exit 1; }

fetch_assets() {
  # 2026-12-18：release-tag 端点在 HTTP/2 下多次 `curl: (56) schannel: server closed abruptly`
  # （响应 500+ 附件 / 370 KB+），抓不到清单 → 旧同名附件删不掉 → 重传 422。
  # 改成：--http1.1 + 分页拉 /releases/<id>/assets?per_page=100&page=N，逐页落盘再合并。
  rm -f scratch/.rel_page_*.json
  local page=1 code n
  while [ "$page" -le 15 ]; do
    code=$(curl -sS --http1.1 --max-time 90 --retry 3 --retry-delay 5 -H "$H_AUTH" -H "$H_ACC" \
      "$API/releases/$REL_ID/assets?per_page=100&page=$page" \
      -o "scratch/.rel_page_$page.json" -w '%{http_code}' 2>/dev/null)
    if [ "$code" != "200" ]; then rm -f "scratch/.rel_page_$page.json"; break; fi
    n=$(node -e 'const a=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));console.log(a.length)' \
      "scratch/.rel_page_$page.json" 2>/dev/null || echo 0)
    [ "${n:-0}" -lt 100 ] && break
    page=$((page+1))
  done
  node -e '
const fs=require("fs"),path=require("path");
const m={};
for (const f of fs.readdirSync("scratch").filter((x)=>/^\.rel_page_\d+\.json$/.test(x))) {
  const arr=JSON.parse(fs.readFileSync(path.join("scratch",f),"utf8"));
  for (const a of arr) (m[a.name]=m[a.name]||[]).push({id:a.id,size:a.size,digest:a.digest||"",state:a.state||""});
}
if (!Object.keys(m).length) process.exit(1);
fs.writeFileSync("scratch/.rel_assets.json", JSON.stringify(m));
' 2>/dev/null || echo '{}' > scratch/.rel_assets.json
}

remote_sizes() {
  node -e 'const m=require("./scratch/.rel_assets.json");const e=m[process.argv[1]]||[];console.log(e.map(x=>x.size).join(","))' "$1" 2>/dev/null
}

# 远端同名附件是否已与本地同内容：size 相同 **且** digest（若有）等于本地 sha256。
# 只用 size 判会漏掉「字节数相同但内容变了」（2026-12-16 实测 publish.json 改时长后仍 10580 字节，
# 被「已在」，远端一直挂着旧清单）。
remote_same() {
  local name="$1" size="$2" sha="$3"
  node -e '
const m=require("./scratch/.rel_assets.json");
const e=(m[process.argv[1]]||[]);
const size=Number(process.argv[2]), sha=process.argv[3];
const hit=e.some(x=>x.state==="uploaded" && x.size===size && x.digest==="sha256:"+sha);
console.log(hit?"1":"0");
' "$name" "$size" "$sha" 2>/dev/null || echo 0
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
  # 用 -T 流式上传：--data-binary @file 会把整份文件读进内存，
  # 16 GB 机器上被渲染批占满时直接报 "curl: option --data-binary: out of memory"。
  curl -sS --retry 3 --retry-delay 8 --max-time 3600 -X POST \
    "$UP/releases/$REL_ID/assets?name=$2" \
    -H "$H_AUTH" -H "$H_ACC" -H "Content-Type: application/octet-stream" \
    -T "$1" -o "$SINK" -w "%{http_code}"
}

put_asset() {
  local path="$1" name="$2" size sha rem code
  [ -f "$path" ] || return 0
  size=$(stat -c %s "$path")
  sha=$(sha256sum "$path" | cut -d' ' -f1)
  rem=$(remote_sizes "$name")
  if [ -n "$rem" ] && [ "$(remote_same "$name" "$size" "$sha")" = "1" ]; then echo "  = $name 已在（$size 字节，内容一致）"; return 0; fi
  if [ -n "$rem" ]; then delete_name "$name"; fetch_assets; fi
  code=$(post_asset "$path" "$name")
  # 100（服务端中途断开）/ 空码 都是 Flaky 上传：等 15 秒、清同名、再传，最多 4 轮。
  local attempt=0
  while [ "$code" != "201" ] && [ "$code" != "200" ] && [ "$code" != "422" ] && [ $attempt -lt 4 ]; do
    attempt=$((attempt + 1))
    echo "  ! $name http=$code，15s 后重试（第 $attempt 轮）"
    sleep 15
    fetch_assets; delete_name "$name"; fetch_assets
    code=$(post_asset "$path" "$name")
  done
  if [ "$code" = "422" ]; then
    echo "  ! $name 422，刷新列表再删一次重传"
    fetch_assets; delete_name "$name"; fetch_assets
    code=$(post_asset "$path" "$name")
  fi
  if [ "$code" = "422" ]; then
    # 并发上传/列表延迟常让重试仍回 422，而附件其实已落（2026-12-15 实测 03-zhenjiu 08/18 两门）。
    # 幂等重判：远端已有同名附件且字节数与本地一致，就算成功，不再误报「上传失败」。
    fetch_assets
    rem=$(remote_sizes "$name")
    if [ -n "$rem" ] && [ "$(remote_same "$name" "$size" "$sha")" = "1" ]; then
      echo "  ↑ $name http=422 但远端同名附件内容一致（$size 字节），视为已上传"
      code=200
    fi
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
