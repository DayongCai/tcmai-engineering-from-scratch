# 判断层待写清单（按系）

本清单由 `node scripts/build_rewrite_backlog.js` 生成，判据与 `scripts/report_textbook_depth.js` 相同：
教材章里既无 `## N.x` 注入块、也无章首块/按语的，才进「待写」。

- 已完工：**100 门 / 1635 章**
- hand 属主：**3 门**（判断层在 `textbook-hand.json`，教材由 build_textbook_from_units 渲染；plan 里的 chapters 仅存副本，标注 authority=hand）：机器学习、中医信息学、中医智能设备与可穿戴设备
- 待写：**0 门 / 0 章 / 0 段**（预计 **0.0 万汉字**，按判断层 2600 汉字/章估）

口径说明：

- 一段 = 一章的 N.2 或 N.5（各 ≥200 汉字是硬门，实际写到 2,600 汉字/章才算达标）；
- 「无 plan」= 这门课连 `standards/<slug>/rewrite-plan.json` 都还没有，补前要先跑
  `node scripts/make_rewrite_skeleton.js <dept>/<subject> <slug> "<书名>"`；
- 「草稿」= 已有 plan 但 N.2/N.5 没写满，可直接派给写手；
- handbook（结课/轮转/实践）按体例例外不计。

## 按系汇总

| 系 | 门 | 章 | 缺口段 | 预计汉字 |
|---|--:|--:|--:|--:|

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
