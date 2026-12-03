# 判断层待写清单（按系）

本清单由 `node scripts/build_rewrite_backlog.js` 生成，判据与 `scripts/report_textbook_depth.js` 相同：
教材章里既无 `## N.x` 注入块、也无章首块/按语的，才进「待写」。

- 已完工：**98 门 / 1575 章**
- 待写：**2 门 / 60 章 / 120 段**（预计 **15.6 万汉字**，按判断层 2600 汉字/章估）

口径说明：

- 一段 = 一章的 N.2 或 N.5（各 ≥200 汉字是硬门，实际写到 2,600 汉字/章才算达标）；
- 「无 plan」= 这门课连 `standards/<slug>/rewrite-plan.json` 都还没有，补前要先跑
  `node scripts/make_rewrite_skeleton.js <dept>/<subject> <slug> "<书名>"`；
- 「草稿」= 已有 plan 但 N.2/N.5 没写满，可直接派给写手；
- handbook（结课/轮转/实践）按体例例外不计。

## 按系汇总

| 系 | 门 | 章 | 缺口段 | 预计汉字 |
|---|--:|--:|--:|--:|
| 07-zhineng | 2 | 60 | 120 | 15.6 万 |

## 07-zhineng（2 门 / 60 章 / 120 段 / 约 15.6 万汉字）

| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |
|---|---|--:|--:|--:|--:|---|
| 中医信息学（17-zhongyi-xinxi-xue） | `standards/zhongyi-xinxi-xue` | 34 | — | 68 | 8.84 万 | 草稿 6/34 N.3 |
| 中医智能设备与可穿戴设备（03-zhongyi-zhineng-shebei） | `standards/zhongyi-zhineng-yiqi` | 26 | — | 52 | 6.76 万 | 草稿 6/26 N.3 |

## 怎么补

```bash
# 无 plan 的课：先出骨架（章号取自教材文件，不猜）
node scripts/make_rewrite_skeleton.js <dept>/<subject> <slug> "<书名>"
# 有 plan 的课：直接派分片，写完合并注入
node scripts/merge_rewrite_parts.js <slug>
python scripts/apply_rewrite_block.py --slug <slug>
node tests/test_rewrite_blocks.js
node scripts/build_rewrite_backlog.js   # 刷新本清单
```
