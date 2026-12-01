# -*- coding: utf-8 -*-
"""为「课程 slug ↔ standards 目录」建别名表（standards/subject-alias.json）。

为什么需要：一批课的章代码改成「只读本章正文 + quiz」，不再引用 standards，
于是脚本按「代码里的 standards/x 引用」解析时全部落空，台账误报「缺单元层」。

判据（数据驱动，不猜）：拿课程 chapters.json 的章标题，与各 standards/<x>/units.json 里
units[].chapterTitle / units[].title 做标题重合统计；重合 ≥2 个不同章题才认，
取重合最高者，并在 evidence 里记下命中的章题。
"""
import io, json, os, re, sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CUR = json.load(io.open(os.path.join(ROOT, 'curriculum.json'), encoding='utf-8'))
OUT = os.path.join(ROOT, 'standards', 'subject-alias.json')
HANZI = re.compile(r'[\u4e00-\u9fff]')


def norm(t):
    t = re.sub(r'[（(].*?[)）]', '', str(t or ''))
    return re.sub(r'[\s\d\.．、·:：]', '', t)


def core(t):
    """章题主干：去「第N章」前缀与「：」后的副标题，再做 norm。

    教材章题写「第4章 血液循环」，课程章题写「血液循环：泵血·血管·调节·器官循环」——
    同一章、两种写法。只做精确比对会全部落空（生理学 11 章对 11 章，交集 0），
    加上主干比对才能认上，而且仍要求 ≥2 章命中，不靠单章碰运气。
    """
    t = re.sub(r'^第\s*[0-9０-９一二三四五六七八九十百千]+\s*[章节篇部]\s*[、\.．:：]?\s*', '', str(t or ''))
    t = re.split(r'[：:]', t)[0]
    return norm(t)


def load(p):
    try:
        return json.load(io.open(p, encoding='utf-8'))
    except Exception:
        return None


def book_of(name):
    """从 底本.json 的 book 或 source.file 抽书名（qhzy-中医基础理论.xlsx → 中医基础理论）。"""
    books = set()
    d = load(os.path.join(ROOT, 'standards', name, '底本.json'))
    if isinstance(d, dict):
        if d.get('book'):
            books.add(str(d['book']).strip())
        src = d.get('source') or {}
        f = src.get('file') or src.get('path') or ''
        m = re.search(r'qhzy-([^.\/]+)', str(f))
        if m:
            books.add(m.group(1).strip())
    U = load(os.path.join(ROOT, 'standards', name, 'units.json')) or {}
    src = U.get('source') or {}
    f = src.get('file') if isinstance(src, dict) else ''
    m = re.search(r'qhzy-([^.\/]+)', str(f or ''))
    if m:
        books.add(m.group(1).strip())
    return {b for b in books if len(b) >= 4}


# 预读每个 standards 目录：书名 + 章题
std_index = {}
for name in sorted(os.listdir(os.path.join(ROOT, 'standards'))):
    p = os.path.join(ROOT, 'standards', name, 'units.json')
    if not os.path.exists(p):
        continue
    U = load(p)
    if not U:
        continue
    titles, cores = set(), set()
    for u in U.get('units', []):
        for k in ('chapterTitle', 'title'):
            v = norm(u.get(k))
            if len(v) >= 4:
                titles.add(v)
            c = core(u.get(k))
            if len(c) >= 3:
                cores.add(c)
    std_index[name] = {'titles': titles, 'cores': cores, 'books': book_of(name)}

OVR = (load(os.path.join(ROOT, 'data', 'subject-alias-overrides.json')) or {}).get('subjects', {})

aliases, stats = {}, defaultdict(int)
for dept in CUR['departments']:
    for sub in dept['subjects']:
        slug = sub[0]
        bare = re.sub(r'^\d{2}-', '', slug)
        if any(os.path.exists(os.path.join(ROOT, 'standards', n, 'units.json')) for n in (slug, bare)):
            stats['own'] += 1
            continue
        cp = os.path.join(ROOT, 'departments', dept['slug'], slug, 'chapters.json')
        if not os.path.exists(cp):
            stats['no-chapters'] += 1
            continue
        C = load(cp) or {}
        mine = {norm(c.get('title')) for c in C.get('chapters', []) if len(norm(c.get('title'))) >= 4}
        mine_core = {core(c.get('title')) for c in C.get('chapters', [])}
        mine_core = {c for c in mine_core if len(c) >= 3}
        title = str(sub[1] or '').strip()
        best, ev = None, None
        for name, idx in std_index.items():
            for b in idx['books']:
                if b == title or (len(b) >= 4 and (b in title or title in b)):
                    hit = mine & idx['titles']
                    score = (len(hit), len(b))
                    if best is None or score > best[0]:
                        best = (score, name)
                        ev = '书名「%s」对课程名「%s」%s' % (b, title, ('；章题另重合 %d' % len(hit)) if hit else '')
        if best is None:
            for name, idx in std_index.items():
                hit = mine & idx['titles']
                if len(hit) >= 2 and (best is None or len(hit) > best[0][0]):
                    best = ((len(hit), 0), name)
                    ev = '章题重合 %d 个：%s' % (len(hit), '、'.join(sorted(hit)[:4]))
        if best is None:
            for name, idx in std_index.items():
                hit = mine_core & idx['cores']
                if len(hit) >= 2 and (best is None or len(hit) > best[0][0]):
                    best = ((len(hit), 1), name)
                    ev = '章题主干重合 %d 个：%s' % (len(hit), '、'.join(sorted(hit)[:4]))
        if best is None and slug in OVR:
            # 自动判据认不上，但人工核对确属同一套底本（证据写在 overrides 里）
            aliases[slug] = {'units': OVR[slug]['units'], 'evidence': OVR[slug]['evidence']}
            stats['alias'] += 1
            continue
        if best is None:
            stats['unmatched'] += 1
            continue
        name = best[1]
        aliases[slug] = {'units': name, 'evidence': ev}
        stats['alias'] += 1

# 第二遍：无 chapters.json 的课，按「书名 == 课程名」唯一命中直接落别名
book_index = {}
for name, idx in std_index.items():
    for b in idx['books']:
        book_index.setdefault(b, []).append(name)
for dept in CUR['departments']:
    for sub in dept['subjects']:
        slug, title = sub[0], str(sub[1] or '').strip()
        if slug in aliases:
            continue
        bare = re.sub(r'^\d{2}-', '', slug)
        if any(os.path.exists(os.path.join(ROOT, 'standards', n, 'units.json')) for n in (slug, bare)):
            continue
        cands = [c for c in book_index.get(title, []) if c in std_index]
        if len(cands) == 1:
            aliases[slug] = {'units': cands[0], 'evidence': '书名「%s」与课程名完全一致（唯一命中）' % title}
            stats['alias'] += 1

doc = {
    'schema': 'subject-alias/v1',
    'note': ('课程 slug → standards 目录。判据是章题重合 ≥2，evidence 记命中的章题；'
             '只在「自有目录不存在」时使用，自有目录优先。'),
    'generatedBy': 'scripts/build_subject_alias.py',
    'subjects': aliases,
    'stats': dict(stats),
}
if '--check' in sys.argv:
    old = io.open(OUT, encoding='utf-8').read() if os.path.exists(OUT) else ''
    new = json.dumps(doc, ensure_ascii=False, indent=1)
    if old == new:
        print('✓ 别名表一致：%d 条（自有 %d / 别名 %d / 未匹配 %d）' % (
            len(aliases), stats['own'], stats['alias'], stats['unmatched']))
        raise SystemExit(0)
    print('✗ standards/subject-alias.json 与重算不一致')
    raise SystemExit(1)

io.open(OUT, 'w', encoding='utf-8', newline='\n').write(json.dumps(doc, ensure_ascii=False, indent=1))
print('✓ 写 standards/subject-alias.json：别名 %d 条 · 自有 %d · 未匹配 %d' % (
    len(aliases), stats['own'], stats['unmatched']))
for k, v in list(aliases.items())[:8]:
    print('  ', k, '→', v['units'], '|', v['evidence'])
