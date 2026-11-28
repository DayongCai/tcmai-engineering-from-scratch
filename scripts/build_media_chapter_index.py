#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""scripts/build_media_chapter_index.py —— 章节级二级索引：让 App 按字节偏移单章点播。

现状：发布物是「每课一包」的 tar（193 卷 / 34.7 GB），App 只能整包下载。
本脚本不改发布物，只补两层索引：

  1. `<分卷名>.idx.json`   每个分卷内每个文件的 {路径, 偏移, 字节}；
                          App 按 Range 请求 偏移..偏移+字节-1 即可取出单个文件，
                          不必下载整包（GitHub 附件支持 Range）。
  2. `media-chapters.json`  章节 → {课程, 分卷, 索引文件, 时长, 字节, 文件数}。

tar 内偏移口径：`o` 是**数据起始**（已跳过 512 字节头），`s` 是字节数，
所以 `Range: bytes=o-(o+s-1)` 拿到的就是该文件本体。

用法：python scripts/build_media_chapter_index.py [--release-dir D:/tcm-release]
"""
import argparse
import hashlib
import json
import os
import sys
import tarfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def part_dir(release, course):
    return os.path.join(release, course.replace('/', '__'))


def scan_tar(path):
    """返回 (files, bytes)。files: [{p, o, s}]；目录项跳过。"""
    files = []
    with tarfile.open(path, 'r:') as tf:
        for m in tf.getmembers():
            if not m.isfile():
                continue
            files.append({'p': m.name, 'o': m.offset + 512, 's': m.size})
    return files, os.path.getsize(path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--release-dir', default='D:/tcm-release')
    a = ap.parse_args()
    release = a.release_dir
    idx_dir = os.path.join(release, 'media-index')
    os.makedirs(idx_dir, exist_ok=True)

    bundle_path = os.path.join(release, 'bundle-index.json')
    bundle = json.load(open(bundle_path, encoding='utf-8'))

    parts_out = []
    chapters_out = []
    total_files = 0

    for b in bundle['bundles']:
        course = b['course']
        for p in b['parts']:
            tar_path = os.path.join(part_dir(release, course), p['file'])
            if not os.path.exists(tar_path):
                print(f'  ⚠ 缺分卷 {tar_path}', file=sys.stderr)
                continue
            files, size = scan_tar(tar_path)
            total_files += len(files)
            idx_name = p['file'].replace('.tar', '.tar.idx.json')
            idx = {
                'schema': 'tcm-part-index/1',
                'part': p['file'],
                'course': course,
                'bytes': size,
                'sha256': p.get('sha256', ''),
                'note': 'o=tar 内数据起始偏移（已跳过 512 字节头），s=字节数；Range: bytes=o-(o+s-1) 即取该文件本体。',
                'files': files,
            }
            idx_path = os.path.join(idx_dir, idx_name)
            with open(idx_path, 'w', encoding='utf-8', newline='\n') as f:
                json.dump(idx, f, ensure_ascii=False, separators=(',', ':'))
                f.write('\n')
            idx_bytes = os.path.getsize(idx_path)
            parts_out.append({
                'name': p['file'], 'course': course, 'bytes': size,
                'idx': idx_name, 'idxBytes': idx_bytes, 'files': len(files),
            })
            # 章节 → 分卷（按 tar 内路径前缀归属）
            for ch in p.get('chapters', []):
                prefix = f"{course}/{ch['slug']}/"
                ch_files = [x for x in files if x['p'].startswith(prefix) or x['p'] == prefix.rstrip('/')]
                chapters_out.append({
                    'course': course,
                    'n': ch.get('no') or ch.get('n'),
                    'slug': ch['slug'],
                    'title': ch.get('title', ''),
                    'sec': round(ch.get('durationSec', 0), 1),
                    'bytes': sum(x['s'] for x in ch_files),
                    'part': p['file'],
                    'idx': idx_name,
                    'files': len(ch_files),
                })
            print(f'  {p["file"]}  {size/1048576:.1f} MB · {len(files)} 文件 · idx {idx_bytes/1024:.0f} KB', flush=True)

    chapters_out.sort(key=lambda c: (c['course'], c['n'] or 0))
    doc = {
        'schema': 'tcm-media-chapters/1',
        'generatedAt': __import__('datetime').datetime.now().strftime('%Y-%m-%d'),
        'note': ('章节级二级索引：先按 course/slug 找到章节，再用 part.idx.json 里的偏移做 Range 请求，'
                 '即可单章点播而不必下载整包。本资料为人类共同知识财产的整理与再表述，不署个人姓名与职务。'),
        'totals': {
            'courses': len({c['course'] for c in chapters_out}),
            'chapters': len(chapters_out),
            'parts': len(parts_out),
            'files': total_files,
        },
        'parts': parts_out,
        'chapters': chapters_out,
    }
    out = os.path.join(release, 'media-chapters.json')
    with open(out, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(f'✅ {out}')
    print(f'   {doc["totals"]["courses"]} 门 · {doc["totals"]["chapters"]} 章 · '
          f'{doc["totals"]["parts"]} 卷 · {doc["totals"]["files"]} 文件 · '
          f'{(os.path.getsize(out))/1024:.0f} KB')


if __name__ == '__main__':
    main()
