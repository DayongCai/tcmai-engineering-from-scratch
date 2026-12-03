# 判断层待写清单（按系）

本清单由 `node scripts/build_rewrite_backlog.js` 生成，判据与 `scripts/report_textbook_depth.js` 相同：
教材章里既无 `## N.x` 注入块、也无章首块/按语的，才进「待写」。

- 已完工：**40 门 / 599 章**
- 待写：**60 门 / 1036 章 / 2072 段**（预计 **269.4 万汉字**，按判断层 2600 汉字/章估）

口径说明：

- 一段 = 一章的 N.2 或 N.5（各 ≥200 汉字是硬门，实际写到 2,600 汉字/章才算达标）；
- 「无 plan」= 这门课连 `standards/<slug>/rewrite-plan.json` 都还没有，补前要先跑
  `node scripts/make_rewrite_skeleton.js <dept>/<subject> <slug> "<书名>"`；
- 「草稿」= 已有 plan 但 N.2/N.5 没写满，可直接派给写手；
- handbook（结课/轮转/实践）按体例例外不计。

## 按系汇总

| 系 | 门 | 章 | 缺口段 | 预计汉字 |
|---|--:|--:|--:|--:|
| 01-zhongyi | 3 | 48 | 96 | 12.5 万 |
| 02-zhongyao | 12 | 173 | 346 | 45.0 万 |
| 03-zhenjiu | 3 | 52 | 104 | 13.5 万 |
| 04-gushang | 3 | 39 | 78 | 10.1 万 |
| 05-huli | 10 | 180 | 360 | 46.8 万 |
| 06-guanli | 12 | 218 | 436 | 56.7 万 |
| 07-zhineng | 3 | 76 | 152 | 19.8 万 |
| 08-wuguan | 2 | 24 | 48 | 6.2 万 |
| 09-jichu | 12 | 226 | 452 | 58.8 万 |

## 01-zhongyi（3 门 / 48 章 / 96 段 / 约 12.5 万汉字）

| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |
|---|---|--:|--:|--:|--:|---|
| 金匮要略（08-jingui-yaolue） | `standards/jingui` | 24 | — | 48 | 6.24 万 | 薄 · n2 中位 454 |
| 医古文（02-yi-gu-wen） | `standards/yiguwen` | 12 | — | 24 | 3.12 万 | 薄 · n2 中位 589 |
| 中医证候学（14-zhongyi-zhenghou-xue） | `standards/zhenghou` | 12 | — | 24 | 3.12 万 | 薄 · n2 中位 411 |

## 02-zhongyao（12 门 / 173 章 / 346 段 / 约 45.0 万汉字）

| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |
|---|---|--:|--:|--:|--:|---|
| 方剂学（03-fangjixue） | `standards/fangji` | 24 | — | 48 | 6.24 万 | 薄 · n2 中位 223 |
| 药事管理学（18-yaoshi-guanli-xue） | `standards/yaoshi-guanli` | 20 | — | 40 | 5.20 万 | 薄 · n2 中位 491 |
| 中药商品学（17-zhongyao-shangpin-xue） | `standards/zhongyao-shangpin` | 18 | — | 36 | 4.68 万 | 薄 · n2 中位 478 |
| 临床中药学（16-linchuang-zhongyaoxue） | `standards/linchuang-zhongyao` | 15 | — | 30 | 3.90 万 | 草稿 0/15 N.3 |
| 药用植物学（02-yaoyong-zhiwu-xue） | `standards/yaoyong-zhiwu-xue` | 12 | — | 24 | 3.12 万 | 草稿 12/12 N.3 |
| 中药分析学（10-zhongyao-fenxi-xue） | `standards/zhongyao-fenxi` | 12 | — | 24 | 3.12 万 | 薄 · n2 中位 258 |
| 中药化学（06-zhongyao-huaxue） | `standards/zhongyao-huaxue` | 12 | — | 24 | 3.12 万 | 薄 · n2 中位 226 |
| 中药鉴定学（05-zhongyao-jianding-xue） | `standards/zhongyao-jianding` | 12 | — | 24 | 3.12 万 | 薄 · n2 中位 222 |
| 中药炮制学（08-zhongyao-paozhi-xue） | `standards/zhongyao-paozhi` | 12 | — | 24 | 3.12 万 | 薄 · n2 中位 239 |
| 中药药剂学（09-zhongyao-yaoji-xue） | `standards/zhongyao-yaoji` | 12 | — | 24 | 3.12 万 | 草稿 0/12 N.3 |
| 中药药理学（07-zhongyao-yaoli-xue） | `standards/zhongyao-yaoli` | 12 | — | 24 | 3.12 万 | 薄 · n2 中位 223 |
| 中药资源学（04-zhongyao-ziyuan-xue） | `standards/zhongyao-ziyuan` | 12 | — | 24 | 3.12 万 | 草稿 12/12 N.3 |

## 03-zhenjiu（3 门 / 52 章 / 104 段 / 约 13.5 万汉字）

| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |
|---|---|--:|--:|--:|--:|---|
| 针灸学（16-zhenjiu-xue） | `standards/zhenjiu-xue` | 30 | — | 60 | 7.80 万 | 薄 · n2 中位 351 |
| 刺法灸法学（07-cifa-jiufa-xue） | `standards/cifa-jiufa` | 12 | — | 24 | 3.12 万 | 薄 · n2 中位 244 |
| 针灸医籍选（03-zhenjiu-yiji-xuan） | `standards/zhenjiu-yiji` | 10 | — | 20 | 2.60 万 | 薄 · n2 中位 246 |

## 04-gushang（3 门 / 39 章 / 78 段 / 约 10.1 万汉字）

| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |
|---|---|--:|--:|--:|--:|---|
| 中医正骨学（06-zhongyi-zhenggu-xue） | `standards/zhenggu` | 15 | — | 30 | 3.90 万 | 草稿 15/15 N.3 |
| 骨科影像诊断学（09-guke-yingxiang-zhenduan） | `standards/gushang-yingxiang` | 13 | — | 26 | 3.38 万 | 草稿 13/13 N.3 |
| 中医骨伤科学基础（03-gushang-kexue-jichu） | `standards/gushang-jichu` | 11 | — | 22 | 2.86 万 | 薄 · n2 中位 246 |

## 05-huli（10 门 / 180 章 / 360 段 / 约 46.8 万汉字）

| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |
|---|---|--:|--:|--:|--:|---|
| 护理学导论（16-huli-xue-daolun） | `standards/huli-daolun` | 18 | — | 36 | 4.68 万 | 薄 · n2 中位 398 |
| 护理心理学（17-huli-xinli-xue） | `standards/huli-xinli-xue` | 18 | — | 36 | 4.68 万 | 薄 · n2 中位 340 |
| 护理综合技能（18-huli-zonghe-jineng） | `standards/huli-zonghe-jineng` | 18 | — | 36 | 4.68 万 | 薄 · n2 中位 351 |
| 急救护理学（20-jijiu-huli-xue） | `standards/jijiu-huli` | 18 | — | 36 | 4.68 万 | 薄 · n2 中位 424 |
| 精神科护理学（23-jingshenke-huli-xue） | `standards/jingshenke-huli-xue` | 18 | — | 36 | 4.68 万 | 薄 · n2 中位 389 |
| 康复护理学（22-kangfu-huli-xue） | `standards/kangfu-huli` | 18 | — | 36 | 4.68 万 | 薄 · n2 中位 372 |
| 老年护理学（21-laonian-huli-xue） | `standards/laonian-huli` | 18 | — | 36 | 4.68 万 | 薄 · n2 中位 351 |
| 内科护理学（07-neike-huli-xue） | `standards/neike-huli` | 18 | — | 36 | 4.68 万 | 薄 · n2 中位 579 |
| 中医护理学（24-zhongyi-huli-xue） | `standards/zhongyi-huli` | 18 | — | 36 | 4.68 万 | 薄 · n2 中位 350 |
| 中医临床护理学（25-zhongyi-linchuang-huli） | `standards/zhongyi-linchuang` | 18 | — | 36 | 4.68 万 | 薄 · n2 中位 368 |

## 06-guanli（12 门 / 218 章 / 436 段 / 约 56.7 万汉字）

| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |
|---|---|--:|--:|--:|--:|---|
| 医院管理学（06-yiyuan-guanli-xue） | `standards/06-yiyuan-guanli-xue` | 20 | — | 40 | 5.20 万 | 草稿 10/20 N.3 |
| 医学统计学（01-yixue-tongjixue） | `standards/01-yixue-tongjixue` | 18 | — | 36 | 4.68 万 | 草稿 10/18 N.3 |
| 医疗保险与卫生经济（09-yiliao-baoxian-jingji） | `standards/09-yiliao-baoxian-jingji` | 18 | — | 36 | 4.68 万 | 草稿 8/18 N.3 |
| 医学信息管理（10-yixue-xinxi-guanli） | `standards/10-yixue-xinxi-guanli` | 18 | — | 36 | 4.68 万 | 草稿 8/18 N.3 |
| 公共管理学（16-gonggong-guanli-xue） | `standards/16-gonggong-guanli-xue` | 18 | — | 36 | 4.68 万 | 薄 · n2 中位 357 |
| 管理学基础（17-guanli-xue-jichu） | `standards/17-guanli-xue-jichu` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 管理心理学（18-guanli-xinli-xue） | `standards/18-guanli-xinli-xue` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 社会医学（19-shehui-yixue） | `standards/19-shehui-yixue` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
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

## 09-jichu（12 门 / 226 章 / 452 段 / 约 58.8 万汉字）

| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |
|---|---|--:|--:|--:|--:|---|
| 药理学（12-yaoli-xue） | `standards/yaoli` | 49 | — | 98 | 12.74 万 | 薄 · n2 中位 407 |
| 病理学（10-bingli-xue） | `standards/bingli` | 21 | — | 42 | 5.46 万 | 薄 · n2 中位 376 |
| 生物化学（07-shenghua-xue） | `standards/shenghua-xue` | 21 | — | 42 | 5.46 万 | 薄 · n2 中位 347 |
| 组织学与胚胎学（02-zuzhi-peitai-xue） | `standards/zuzhi-peitai-xue` | 20 | — | 40 | 5.20 万 | 薄 · n2 中位 392 |
| 疾病学基础（14-jibing-xue-jichu） | `standards/jibing-xue-jichu` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 流行病学（15-liuxingbing-xue） | `standards/liuxingbing-xue` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 正常人体学（05-zhengchang-renti-xue） | `standards/zhengchang-renti-xue` | 18 | — | 36 | 4.68 万 | 草稿 18/18 N.3 |
| 医学生物学（04-yixue-shengwu-xue） | `standards/yixue-shengwu-xue` | 16 | — | 32 | 4.16 万 | 草稿 16/16 N.3 |
| 免疫学基础与病原生物学（13-mianyi-bingyuan-shengwu） | `standards/mianyi-bingyuan-shengwu` | 15 | — | 30 | 3.90 万 | 草稿 15/15 N.3 |
| 生理学（06-shengli-xue） | `standards/shengli` | 11 | — | 22 | 2.86 万 | 薄 · n2 中位 231 |
| 人体解剖学（01-renti-jiepou-xue） | `standards/renti-jiepou-xue` | 10 | — | 20 | 2.60 万 | 薄 · n2 中位 263 |
| 局部解剖学（08-jubu-jiepou-xue） | `standards/jubu-jiepou-xue` | 9 | — | 18 | 2.34 万 | 薄 · n2 中位 261 |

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
