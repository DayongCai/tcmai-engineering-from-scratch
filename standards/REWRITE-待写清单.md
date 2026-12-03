# 判断层待写清单（按系）

本清单由 `node scripts/build_rewrite_backlog.js` 生成，判据与 `scripts/report_textbook_depth.js` 相同：
教材章里既无 `## N.x` 注入块、也无章首块/按语的，才进「待写」。

- 已完工：**88 门 / 1422 章**
- 待写：**12 门 / 213 章 / 426 段**（预计 **55.4 万汉字**，按判断层 2600 汉字/章估）

口径说明：

- 一段 = 一章的 N.2 或 N.5（各 ≥200 汉字是硬门，实际写到 2,600 汉字/章才算达标）；
- 「无 plan」= 这门课连 `standards/<slug>/rewrite-plan.json` 都还没有，补前要先跑
  `node scripts/make_rewrite_skeleton.js <dept>/<subject> <slug> "<书名>"`；
- 「草稿」= 已有 plan 但 N.2/N.5 没写满，可直接派给写手；
- handbook（结课/轮转/实践）按体例例外不计。

## 按系汇总

| 系 | 门 | 章 | 缺口段 | 预计汉字 |
|---|--:|--:|--:|--:|
| 04-gushang | 2 | 28 | 56 | 7.3 万 |
| 07-zhineng | 3 | 76 | 152 | 19.8 万 |
| 08-wuguan | 2 | 24 | 48 | 6.2 万 |
| 09-jichu | 5 | 85 | 170 | 22.1 万 |

## 04-gushang（2 门 / 28 章 / 56 段 / 约 7.3 万汉字）

| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |
|---|---|--:|--:|--:|--:|---|
| 中医正骨学（06-zhongyi-zhenggu-xue） | `standards/zhenggu` | 15 | — | 30 | 3.90 万 | 草稿 15/15 N.3 |
| 骨科影像诊断学（09-guke-yingxiang-zhenduan） | `standards/gushang-yingxiang` | 13 | — | 26 | 3.38 万 | 草稿 13/13 N.3 |

## 07-zhineng（3 门 / 76 章 / 152 段 / 约 19.8 万汉字）

| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |
|---|---|--:|--:|--:|--:|---|
| 中医信息学（17-zhongyi-xinxi-xue） | `standards/zhongyi-xinxi-xue` | 34 | — | 68 | 8.84 万 | 草稿 6/34 N.3 |
| 中医智能设备与可穿戴设备（03-zhongyi-zhineng-shebei） | `standards/zhongyi-zhineng-yiqi` | 26 | — | 52 | 6.76 万 | 草稿 6/26 N.3 |
| 机器学习（16-jiqi-xuexi） | `standards/jiqi-xuexi` | 16 | — | 32 | 4.16 万 | 草稿 16/16 N.3 |

## 08-wuguan（2 门 / 24 章 / 48 段 / 约 6.2 万汉字）

| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |
|---|---|--:|--:|--:|--:|---|
| 中医耳鼻喉科学（07-zhongyi-erbihou-xue） | `standards/zhongyi-erbihou-xue` | 12 | — | 24 | 3.12 万 | 草稿 10/12 N.3 |
| 中医眼科学（06-zhongyi-yanke-xue） | `standards/zhongyi-yanke-xue` | 12 | — | 24 | 3.12 万 | 草稿 10/12 N.3 |

## 09-jichu（5 门 / 85 章 / 170 段 / 约 22.1 万汉字）

| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |
|---|---|--:|--:|--:|--:|---|
| 疾病学基础（14-jibing-xue-jichu） | `standards/jibing-xue-jichu` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 流行病学（15-liuxingbing-xue） | `standards/liuxingbing-xue` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 正常人体学（05-zhengchang-renti-xue） | `standards/zhengchang-renti-xue` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 医学生物学（04-yixue-shengwu-xue） | `standards/yixue-shengwu-xue` | 16 | — | 32 | 4.16 万 | 草稿 16/16 N.3 |
| 免疫学基础与病原生物学（13-mianyi-bingyuan-shengwu） | `standards/mianyi-bingyuan-shengwu` | 15 | — | 30 | 3.90 万 | 草稿 15/15 N.3 |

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
