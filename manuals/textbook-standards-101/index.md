# 教材底本 101

前两本讲「门怎么判」和「人怎么交」，这本讲**数据从哪来**：`standards/` 那一层里，哪些是母本教材派生的、
哪些是正文自算的、哪些是共享数据；`units.json` 与 `底本.json` 各记什么；改了底本要跑哪四道校验。

这一层是全仓最容易看晕的地方：216 个目录里既有 205 门课的底本，也混着 ICD-11 快照说明、
语义张量键、证候辞典数据、中药共享库。它也不是「一份数据」，而是**四种角色的混合体**。

## 一、这一层是什么

### 1.1 四个角色共存于 `standards/`

| 角色 | 例子 | 特征 |
|---|---|---|
| 课程底本 | `standards/24-zhongyi-jiankang-guanli/units.json` | 一门课一套，单元带出处与汉字数 |
| 共享数据 | `standards/zhongyao/{drugs,gates,pairing}.json` | 跨课共用，有 `底本.json` 但没有 `units.json` |
| 外源索引 | `standards/external-books/` | 外部书目的检索与摘录 |
| 服务定义 | `standards/icd11/`、`standards/semtensor/` | 检索栈与嵌入层，不是课程内容 |

所以「standards 里有多少数据」这个问题，得先问是哪个角色——这正是报表脚本存在的原因。

### 1.2 一张报表看清现状

<!-- run: node scripts/report_standards.js -->
```console
standards/ 底本层：222 个课程目录
  有 units.json   207 门
  有 底本.json     88 门
  materials        19 套
  单元合计       21,964 条
  汉字合计    37,339,686
  无 units.json    15 个（01-zhongyi-jichu-lilun、03-zhongguo-yixue-shi、25-guanli-shixi-shijian、26-guanli-biye-sheji、endpoints、external-books、icd11、knowledge-structure、leijing-tuyi、semtensor、shanghanlun、shequ-huli、zhenghou-cidian、zhongyao、zhongyi-gejia）
                  —— 多为无母本课程（正文自写/手册线）或共享数据目录（zhongyao 有底本无 units）
```

读法：`有 units.json` 的课数是底本层的主干；`底本.json` 只 88 门有，因为它是**骨架摘要**，
不是每门课都需要（见第四节）；`materials` 是外源语料库（见第六节）。

## 二、units.json：一个单元长什么样

### 2.1 顶层：一门课的底本摘要

```json
{
  "subject": "24-zhongyi-jiankang-guanli",
  "title": "中医健康管理学",
  "views":   { "制度与规则": ["制度","政策","法规","规定","标准","职责"], "…": [] },
  "levels":  { "理论与辨识": [1,2,3,4], "干预": [5,6,7,8,9], "…": [] },
  "source":  { "kind": "textbook", "file": "qhzy-中医健康管理.xlsx", "sheetCount": 18, "groups": [[1],[2]] },
  "counts":  { "chapters": 18, "units": 198, "hanzi": 297188 },
  "units":   [ … ],
  "chapters":[ … ]
}
```

三个字段值得单独说：

- **`views` / `levels`** 是这门课的「三辨」与「教学位面」骨架。章节里的统计（主导一辨、主导位面）
  都从这两个字典取键，所以它们是**契约**：改键名会让下游统计全变。
- **`source`** 记录这份底本从哪来。形态不统一是历史事实——`kind: textbook` 是从母本 xlsx 派生，
  `kind: synthesized` 是正文自算后合成的，也有的直接是一句中文说明。手册不粉饰这一点。
- **`counts`** 是派生器写进去的现算值。报表脚本直接取它，不重算正文——避免与派生器口径打架。

### 2.2 单元：带出处的一节

```json
{
  "chapter": "3", "chapterTitle": "…", "sub": "3.2", "sec": "3.2.1 …", "secNo": "3.2",
  "title": "3.2.1 …", "locator": "教材·第3章·3.2", "source": "qhzy-….xlsx:第3章·3.2",
  "body": "…正文…", "brief": "…摘要…", "hanzi": 1234,
  "segments": [ … ], "measure": { … }, "prose": { … }
}
```

`body` 是逐字原文（底本层的证据），`hanzi` 与 `segments` 是派生物，`locator` / `source` 是可追溯的坐标。
**底本层保留原著署名**（主编/版次/ISBN）——那是「逐字可查」的依据，去名脚本不得越过这一层
（`check_anon_names` 有反向守卫，见《门禁 101》4.2）。

## 三、三种来源，三种派生器

### 3.1 一张对照表

| 来源 | 派生器 | 底本特征 |
|---|---|---|
| 母本教材 xlsx | `python scripts/build_textbook_units.py` | `source.kind = textbook`，坐标指向 xlsx 的章·节 |
| 正文自算 | 各课的 `scratch/mk_units_from_docs.py` 类脚本 | `底本.json` 的 `note` 写「无独立母本，底本即课程正文」 |
| 外源语料 | `python scripts/build_kouqiang_sources.py` 等 | `standards/materials/**`，与 units 分开 |

### 3.2 派生器加 `--check` 幂等

三种都走同一个模式：**派生器 + `--check` 幂等**。改了什么就重跑什么，
`--check` 发现磁盘与重算结果不一致就红。这条规矩让「底本」不是一份静态快照，而是可重建的产物。

另有三门经典课（素问/灵枢、伤寒论、金匮要略）走 `build_classics_units.py` 与专门的全文派生器，
它们的单元粒度是「篇」而不是「节」——因为经典本来就按篇分。

## 四、底本.json：骨架与出处

`底本.json` 是**轻量骨架**：不存单元正文，只记这门课的章、每章单元数与汉字数，外加来源。

### 4.1 一条 `$generated` 指出该跑什么

```json
{
  "$generated": "python scratch/mk_units_from_docs.py",
  "note": "无独立母本课程：底本即课程正文，按「## 节」切分；底本.json 只记骨架与来源文件。",
  "source": { "type": "派生", "from": "departments/…/chapters/*/docs/zh.md" },
  "counts": { "chapters": 8, "units": 41, "hanzi": 17637 },
  "chapters": [ { "no": 1, "title": "…", "units": 4, "hanzi": 2176 } ]
}
```

`$generated` 是它的关键字段：**记着哪个脚本生成的**。看到这个字段就知道该跑什么来重建，
不用去猜。

### 4.2 为什么只有 84 门有

「哪门课有底本、哪门没有」不构成缺陷——骨架只在需要「先看规模再进正文」的场合才有用。

## 五、母本 xlsx 与 `sources/`

### 5.1 文件名为什么必须原样

母本原件放在 `sources/`，**文件名必须保持来源原样**（`qhzy-黄帝内经(通读注释版).xlsx` 这类），
因为出处用 sha256 对账，改一个字符就对不上。这也是根目录整洁度门为什么对 `sources/**` 放宽半角括号。

### 5.2 一个语料库目录长什么样

一个外源语料库目录长这样：

```text
standards/materials/<库>/
  source-map.json        指纹：源文件 + sha256 + 切分规则
  sources/               可再生的中间件（按需保留）
  <标题>.md              人读全本（交付物）
  content.json           纯派生（几十 MB，gitignore，可由源重跑）
```

`content.json` 不入库的理由写得很直白：它是**纯派生**，重跑一次就有；入库只会让仓库变胖且永远过时。

## 六、外源语料：19 套 materials

### 6.1 与课程底本的分工

`standards/materials/` 现在有 19 套（陈瑞春讲稿、伤寒、音频转写等）。它们与课程底本的区别是：
底本是「一门课照着一本教材」，语料是「一批材料供多门课引用」。所以它们没有 `units.json`，
只有 `source-map.json` + 人读全本 + 摘录。

### 6.2 引用关系由谁记录

引用关系由 `data/external-refs.json` 与各课的 `doc-config.json` 记录，`check_source_paths` 守
「路径形态正确、无重复前缀」。

## 七、手册线：18 门 130 章

有 18 门课（轮转、毕设、实践、handbook）不走母本派生，而是走**手册线**：
数据在 `data/handbook/<dept>__<subject>.json`，由 `scripts/build_handbook_textbooks.js` 生成
`handbook-v1` 结构的教材章（H.1–H.7 七节 + 步骤/清单/失效/考核/模板）。

### 7.1 handbook-v1 的结构

这条线有独立的契约与校验：

<!-- run: node scripts/check_handbook_contract.js -->
```console
═══ 操作型章契约（handbook-v1）═══

  ✅ 18 门 / 130 章全部满足 handbook-v1
  ✅ 结构：H.1–H.7 七节齐全 · 步骤 ≥4 · 清单 ≥6 · 失效 ≥3 · 考核 ≥3 · 模板 ≥4 字段
  ✅ 篇幅与声明：每章 ≥400 汉字，且带免责/边界声明
  ✅ 契约一致：18 门 meta.json 的 textbook.contract = handbook-v1
```

### 7.2 不要用通用生成器覆盖

**不要用通用教材生成器覆盖手册线的产物**——两者结构不同（通用线是 MOTTO/PROBLEM/CONCEPT，
手册线是 H.1–H.7），覆盖会直接让 `check_handbook_contract` 红。

## 八、改了底本要跑什么

底本改动的影响面比正文大：一门课的 `units.json` 变了，教材汇总、链条台账、
站点统计都会跟着变。下面按「我改了什么」列命令。

### 8.1 五类改动对应五条命令

| 我改了什么 | 必须跑 |
|---|---|
| 母本 xlsx（换版、补页） | `python scripts/build_textbook_units.py` → `--check` → `npm run check` |
| 经典课底本（素问/伤寒/金匮） | 对应 `build_*_units.py` 的 `--check`；再跑 `tests/test_*_text.js` |
| `data/handbook/*.json` | `node scripts/build_handbook_textbooks.js` → `check_handbook_contract.js` |
| 外源语料 | `python scripts/import_materials.js` 或对应 `build_*_sources.py --check` |
| 任何底本改动 | `python scripts/build_textbook_chain.py --check`（台账：学科/章/视频对齐）与 `npm run check` |

### 8.2 总账：`chain --check`

最后一行是总账：`build_textbook_chain.py --check` 一旦红，说明底本、章节、视频三者的数量关系断了，
它比任何单课的 `--check` 都先告诉你「整个链条不再自洽」。
