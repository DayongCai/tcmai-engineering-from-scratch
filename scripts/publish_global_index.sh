#!/usr/bin/env bash
# scripts/publish_global_index.sh
# 把全库级两份清单（D:/tcm-release/bundle-index.json、D:/tcm-media/index.json）
# 推到 media-v1。逐门课上传统一跳过它们（见 publish_media_curl.sh），
# 收口时只在这里传一次，避免并发 422。
set -u
cd "$(dirname "$0")/.." || exit 1

TOK="$(cat .github-token)"
API=https://api.github.com/repos/DayongCai/tcm-course-media
UP=https://uploads.github.com/repos/DayongCai/tcm-course-media
REL_ID=460690089
SINK="${LOCALAPPDATA:-/tmp}/Temp/curl_sink.txt"
mkdir -p "$(dirname "$SINK")" 2>/dev/null || true

push() { # $1=path $2=name
  local path="$1" name="$2" size code id
  [ -f "$path" ] || { echo "✗ 缺文件 $path"; return 1; }
  size=$(stat -c %s "$path")
  code=0
  for attempt in 1 2 3 4 5; do
    # 2026-12-18：改用分页+http1.1 的清单抓法（tag 端点在 http2 下会 (56) 断开）
    node scripts/rel_assets.js scratch/.rel_assets_gi.json >/dev/null 2>&1
    id=$(node -e '
const fs=require("fs");
let j={};
try { j=JSON.parse(fs.readFileSync(process.argv[1],"utf8")); } catch {}
const hits=j[process.argv[2]]||[];
console.log(hits.map(a=>a.id).join(" "));
' "scratch/.rel_assets_gi.json" "$name" 2>/dev/null)
    if [ -z "$id" ]; then
      code=$(curl -sS --retry 3 --max-time 900 -X POST "$UP/releases/$REL_ID/assets?name=$name" \
        -H "Authorization: Bearer $TOK" -H "Accept: application/vnd.github+json" \
        -H "Content-Type: application/octet-stream" --data-binary @"$path" -o "$SINK" -w "%{http_code}")
      if [ "$code" = "201" ]; then echo "  ↑ $name http=201 $size 字节"; return 0; fi
    else
      for one in $id; do
        curl -sS -X DELETE -H "Authorization: Bearer $TOK" -H "Accept: application/vnd.github+json" \
          -o "$SINK" "https://api.github.com/repos/DayongCai/tcm-course-media/releases/assets/$one"
      done
    fi
    sleep 5
  done
  echo "  ✗ $name 上传失败（末次 http=$code）"
  return 1
}

rc=0
push "D:/tcm-release/bundle-index.json" "bundle-index.json" || rc=1
push "D:/tcm-media/index.json" "index-global.json" || rc=1
[ $rc -eq 0 ] && echo "✓ 全库清单已更新" || echo "✗ 全库清单有失败"
exit $rc
