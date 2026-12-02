# 判断层待写清单（按系）

本清单由 `node scripts/build_rewrite_backlog.js` 生成，判据与 `scripts/report_textbook_depth.js` 相同：
教材章里既无 `## N.x` 注入块、也无章首块/按语的，才进「待写」。

- 已完工：**41 门 / 709 章**
- 待写：**59 门 / 930 章 / 1856 段**（预计 **241.3 万汉字**，按判断层 2600 汉字/章估）

口径说明：

- 一段 = 一章的 N.2 或 N.5（各 ≥200 汉字是硬门，实际写到 2,600 汉字/章才算达标）；
- 「无 plan」= 这门课连 `standards/<slug>/rewrite-plan.json` 都还没有，补前要先跑
  `node scripts/make_rewrite_skeleton.js <dept>/<subject> <slug> "<书名>"`；
- 「草稿」= 已有 plan 但 N.2/N.5 没写满，可直接派给写手；
- handbook（结课/轮转/实践）按体例例外不计。

## 按系汇总

| 系 | 门 | 章 | 缺口段 | 预计汉字 |
|---|--:|--:|--:|--:|
| 01-zhongyi | 11 | 140 | 276 | 35.9 万 |
| 02-zhongyao | 4 | 51 | 102 | 13.3 万 |
| 03-zhenjiu | 7 | 86 | 172 | 22.4 万 |
| 04-gushang | 2 | 28 | 56 | 7.3 万 |
| 05-huli | 12 | 204 | 408 | 53.0 万 |
| 06-guanli | 13 | 236 | 472 | 61.4 万 |
| 07-zhineng | 3 | 76 | 152 | 19.8 万 |
| 08-wuguan | 2 | 24 | 48 | 6.2 万 |
| 09-jichu | 5 | 85 | 170 | 22.1 万 |

## 01-zhongyi（11 门 / 140 章 / 276 段 / 约 35.9 万汉字）

| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |
|---|---|--:|--:|--:|--:|---|
| 中医各家学说（15-zhongyi-gejia-xueshuo） | `standards/?（无 plan）` | 14 | 24215 | 28 | 3.64 万 | 无 plan |
| 中医儿科学（13-zhongyi-erke-xue） | `standards/erke` | 14 | — | 28 | 3.64 万 | 草稿 14/14 N.3 |
| 中医内科学（10-zhongyi-neike-xue） | `standards/neike` | 14 | — | 28 | 3.64 万 | 草稿 14/14 N.3 |
| 中医妇科学（12-zhongyi-fuke-xue） | `standards/fuke` | 13 | — | 26 | 3.38 万 | 草稿 13/13 N.3 |
| 中医外科学（11-zhongyi-waike-xue） | `standards/waike` | 13 | — | 26 | 3.38 万 | 草稿 13/13 N.3 |
| 中医骨病学（18-zhongyi-gubing-xue） | `standards/gubing` | 12 | — | 24 | 3.12 万 | 草稿 9/12 N.3 |
| 中医精神病学（20-zhongyi-jingshenbing-xue） | `standards/jingshen` | 12 | — | 24 | 3.12 万 | 草稿 7/12 N.3 |
| 中医急诊学（17-zhongyi-jizhen-xue） | `standards/jizhen` | 12 | — | 24 | 3.12 万 | 草稿 10/12 N.3 |
| 中医老年病学（19-zhongyi-laonianbing-xue） | `standards/laonian` | 12 | — | 24 | 3.12 万 | 草稿 4/12 N.3 |
| 温病学（09-wenbing-xue） | `standards/wenbing` | 12 | — | 24 | 3.12 万 | 草稿 10/12 N.3 |
| 伤寒论（07-shanghanlun） | `standards/?（无 plan）` | 12 | 8319 | 20 | 2.60 万 | 无 plan |

## 02-zhongyao（4 门 / 51 章 / 102 段 / 约 13.3 万汉字）

| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |
|---|---|--:|--:|--:|--:|---|
| 临床中药学（16-linchuang-zhongyaoxue） | `standards/linchuang-zhongyao` | 15 | — | 30 | 3.90 万 | 草稿 0/15 N.3 |
| 药用植物学（02-yaoyong-zhiwu-xue） | `standards/yaoyong-zhiwu-xue` | 12 | — | 24 | 3.12 万 | 草稿 12/12 N.3 |
| 中药药剂学（09-zhongyao-yaoji-xue） | `standards/zhongyao-yaoji` | 12 | — | 24 | 3.12 万 | 草稿 0/12 N.3 |
| 中药资源学（04-zhongyao-ziyuan-xue） | `standards/zhongyao-ziyuan` | 12 | — | 24 | 3.12 万 | 草稿 12/12 N.3 |

## 03-zhenjiu（7 门 / 86 章 / 172 段 / 约 22.4 万汉字）

| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |
|---|---|--:|--:|--:|--:|---|
| 中医气功学（04-qigong-xue） | `standards/qigong` | 13 | — | 26 | 3.38 万 | 草稿 13/13 N.3 |
| 实验针灸学（10-shiyan-zhenjiu-xue） | `standards/shiyan-zhenjiu` | 13 | — | 26 | 3.38 万 | 草稿 13/13 N.3 |
| 小儿推拿学（20-xiaoer-tuina-xue） | `standards/?（无 plan）` | 12 | 12193 | 24 | 3.12 万 | 无 plan |
| 推拿手法学（06-tuina-shoufa-xue） | `standards/shoufa` | 12 | — | 24 | 3.12 万 | 草稿 0/12 N.3 |
| 推拿学（05-tuina-xue） | `standards/tuina` | 12 | — | 24 | 3.12 万 | 草稿 0/12 N.3 |
| 各家针灸学说（17-gejia-zhenjiu-xueshuo） | `standards/zhenjiu-gejia` | 12 | — | 24 | 3.12 万 | 草稿 12/12 N.3 |
| 推拿治疗学（19-tuina-zhiliao-xue） | `standards/zhiliao` | 12 | — | 24 | 3.12 万 | 草稿 0/12 N.3 |

## 04-gushang（2 门 / 28 章 / 56 段 / 约 7.3 万汉字）

| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |
|---|---|--:|--:|--:|--:|---|
| 中医正骨学（06-zhongyi-zhenggu-xue） | `standards/zhenggu` | 15 | — | 30 | 3.90 万 | 草稿 15/15 N.3 |
| 骨科影像诊断学（09-guke-yingxiang-zhenduan） | `standards/gushang-yingxiang` | 13 | — | 26 | 3.38 万 | 草稿 13/13 N.3 |

## 05-huli（12 门 / 204 章 / 408 段 / 约 53.0 万汉字）

| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |
|---|---|--:|--:|--:|--:|---|
| 儿科护理学（10-erke-huli-xue） | `standards/erke-huli` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 妇产科护理学（09-fuchanke-huli-xue） | `standards/fuchanke-huli` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 护理管理学（13-huli-guanli-xue） | `standards/huli-guanli-xue` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 护理伦理与法规（14-huli-lunli-fagui） | `standards/huli-lunli-fagui` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 护理人文修养与沟通（19-huli-renwen-goutong） | `standards/huli-renwen-goutong` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 内科护理学（07-neike-huli-xue） | `standards/neike-huli` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 社区护理学（11-shequ-huli-xue） | `standards/shequ-huli-xue` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 外科护理学（08-waike-huli-xue） | `standards/waike-huli` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 中医护理学基础（01-zhongyi-huli-jichu） | `standards/zhongyi-huli-jichu` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 中医护理技术（04-zhongyi-huli-jishu） | `standards/zhongyi-huli-jishu` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 中医心理学（06-zhongyi-xinli-xue） | `standards/zhongyi-xinli-xue` | 12 | — | 24 | 3.12 万 | 草稿 12/12 N.3 |
| 中医养生学（05-zhongyi-yangsheng-xue） | `standards/zhongyi-yangsheng-xue` | 12 | — | 24 | 3.12 万 | 草稿 12/12 N.3 |

## 06-guanli（13 门 / 236 章 / 472 段 / 约 61.4 万汉字）

| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |
|---|---|--:|--:|--:|--:|---|
| 医院管理学（06-yiyuan-guanli-xue） | `standards/06-yiyuan-guanli-xue` | 20 | — | 40 | 5.20 万 | 草稿 10/20 N.3 |
| 医学统计学（01-yixue-tongjixue） | `standards/01-yixue-tongjixue` | 18 | — | 36 | 4.68 万 | 草稿 10/18 N.3 |
| 卫生事业管理（04-weisheng-shiye-guanli） | `standards/04-weisheng-shiye-guanli` | 18 | — | 36 | 4.68 万 | 草稿 8/18 N.3 |
| 医疗保险与卫生经济（09-yiliao-baoxian-jingji） | `standards/09-yiliao-baoxian-jingji` | 18 | — | 36 | 4.68 万 | 草稿 8/18 N.3 |
| 医学信息管理（10-yixue-xinxi-guanli） | `standards/10-yixue-xinxi-guanli` | 18 | — | 36 | 4.68 万 | 草稿 8/18 N.3 |
| 管理学基础（17-guanli-xue-jichu） | `standards/17-guanli-xue-jichu` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 管理心理学（18-guanli-xinli-xue） | `standards/18-guanli-xinli-xue` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 社会医学（19-shehui-yixue） | `standards/19-shehui-yixue` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 卫生法学（20-weisheng-fa-xue） | `standards/20-weisheng-fa-xue` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 医学伦理学（21-yixue-lunli-xue） | `standards/21-yixue-lunli-xue` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 医药人力资源管理（22-yiyao-renli-ziyuan） | `standards/22-yiyao-renli-ziyuan` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 医院会计与财务管理（23-yiyuan-kuaiji-caiwu） | `standards/23-yiyuan-kuaiji-caiwu` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 中医健康管理（24-zhongyi-jiankang-guanli） | `standards/24-zhongyi-jiankang-guanli` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |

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
