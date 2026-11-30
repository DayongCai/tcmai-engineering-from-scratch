# 章节契约 101

《门禁 101》讲的是「一道门怎么判」，这本讲**人怎么交**：一章从脚手架到合并，六个文件各自要满足什么，
哪一步该跑哪条命令，红了先改哪里。

本仓现在有 2,169 章，每章都长成同一个形状。形状是门禁守出来的，不是靠自觉——
所以照着这本走，最少的路也能过。

## 一、一章由什么组成

### 1.1 六个文件，两个索引

```text
departments/<NN-dept>/<MM-subject>/chapters/<NN-chapter-slug>/
  docs/zh.md            正文（人写；九段骨架）
  code/main.js          可运行脚本（人写；从本章正文现算）
  code/main.test.js     验收测试（人写；钉住体量与结构）
  quiz.json             小测 6 题（人写）
  exercises.md          练习（人写）
  outputs/
    prompt-<base>.md    提示词（人写或生成后改）
    skill-<base>.md     技能（同上）
```

两个索引由脚手架维护，不进章节目录：

```text
departments/<NN-dept>/<MM-subject>/chapters.json   # 本章序号、slug、标题
departments/<NN-dept>/<MM-subject>/meta.json       # 学科元数据（含章节列表）
```

### 1.2 谁生成、谁手写

| 文件 | 谁写 | 判断标准 |
|---|---|---|
| `docs/zh.md` | 人 | 九段骨架齐全，内容可回指出处 |
| `code/main.js` | 人 | 打印的每个数字都能从正文复算 |
| `code/main.test.js` | 人（数字可由脚本重钉） | 断言覆盖规模/结构/quiz/边界 |
| `quiz.json` | 人 | 6 题，三段齐备，选项与答案合规 |
| `exercises.md` | 人 | 题面能在正文里找到依据 |
| `outputs/*` | 人 | 入口真实（引用的章节目录存在） |
| `chapters.json` / `meta.json` | 脚手架 + `scripts/sync_chapter_titles.js` | 与正文标题一致 |

### 1.3 目录名的规则

`NN-english-slug`：两位数字 + 全英文小写 slug，连字符分隔。**目录名就是章号**，
章节测试会用它比对 `chapters.json` 里的 `n` 与 `docs/zh.md` 的 H1。写错了不是风格问题，
是 `test_curriculum_contract` 直接红。

## 二、第一步：脚手架

### 2.1 三个参数

```bash
node scripts/scaffold_chapter.js <deptSlug>/<subjectSlug> <NN-slug> "章节标题"
```

例：`node scripts/scaffold_chapter.js 01-zhongyi/01-zhongyi-jichu-lilun 11-demo-contract "演示：章节契约"`

它会拒绝三类输入：slug 不合 `NN-english-slug`、学科不在 `curriculum.json`、目录已存在。

### 2.2 先用 `--dry` 看清单

`--dry` 只报「会生成什么」，一个字节都不写。手册里这条就靠它做可核示例：

<!-- run: node scripts/scaffold_chapter.js 01-zhongyi/01-zhongyi-jichu-lilun 11-demo-contract "演示：章节契约" --dry -->
```console
试运行（--dry，未写盘）：departments/01-zhongyi/01-zhongyi-jichu-lilun/chapters/11-demo-contract
  章节号  11 · slug 11-demo-contract · 标题 演示：章节契约
  将生成  6 个文件
    docs/zh.md            九段骨架：H1 章题 / MOTTO+PROBLEM / 双根因定位 / 参考件状态
                          / 4–8 个内容小节 / 代价与边界 / 资料来源（主要参考）
    code/main.js          从正文现算规模、关键词、门禁、算术，并打印教学样例
    code/main.test.js     钉住体量与结构断言（正文改了要重钉）
    quiz.json             6 题：pre 1 / check 3 / post 2，每题 4 选项
    exercises.md          练习，题面可回指正文
    outputs/              prompt-<base>.md 与 skill-<base>.md
  并更新  departments/01-zhongyi/01-zhongyi-jichu-lilun/chapters.json 与 meta.json
```

### 2.3 生成之后还缺什么

脚手架只保证**形状**能过 `audit_curriculum`，内容全是占位：

- `docs/zh.md` 里是【章节标题】【一句话点明学习者的痛点】这类方括号占位；
- `quiz.json` 六题全同构，答案分布是脚手架给的，**必须改**（同一位置连着答对会被 `content_review` 记一笔）；
- `exercises.md` 与 `outputs/` 是模板文本，`check_chapter_exercises` 会因为「脚手架残留」直接红。

所以脚手架的下一句提示永远是那一条：填 MOTTO/PROBLEM/双根因，然后跑审计。

## 三、docs/zh.md 的骨架

现行骨架（不是 `templates/chapter-template.md` 那份早期模板，两者不一样）：

```text
# 第 N 章 · <一句判断式标题>

> **MOTTO:** 「一句经典原文」——《出处·篇名》
>
> **PROBLEM:** 具体到数字的痛点（不是「很重要」，是「132 个证候对应 82 个病名」）

**双根因定位:** 环境逼迫（…）+ 知识积累（…）

**参考件状态:** 本课程有没有足本参考件；引用了什么、缺什么、哪些是教学设定

## 一、…            ← 4–8 个内容小节，每节都承载一个可复算的判断
## 二、…
## 代价与边界        ← 明确的失效场景与临床/法律边界
## 资料来源（主要参考）← 底本与外源，逐条可查
```

四条硬约束（都在门禁里）：

1. **小节 4–8 个**（含「代价与边界」「资料来源」）。少于此是没写完，多于此是没收住。
2. **必须出现「代价与边界」**。章节测试会断言这个标题存在。
3. **必须写免责/边界声明**，`content_review` 认的是语义不是固定句式——
   「不构成诊断依据、治疗建议或用药指征」这类变体也算。
4. **引文要么写全篇名，要么别写书名号引直引**。只写《素问》又紧跟直引，会在底本里被判「唯一属于某篇却没写篇名」。

## 四、quiz.json：六题与答案分布

```json
{
  "title": "与 chapters.json 一致",
  "lesson": "<本章 slug>",
  "questions": [ { "stage": "pre|check|post", "q": "…", "options": ["…","…","…","…"], "correct": 0, "explain": "…" } ]
}
```

六条判据：

| 判据 | 要求 | 谁在查 |
|---|---|---|
| 题数 | 恰好 6 | `test_chapter_code` / `content_review` |
| 三段 | pre ≥1、check ≥3、post ≥1（现行分布 1/3/2） | 同上 |
| 选项 | 每题 4 个 | 同上 |
| `correct` | 0–3 的整数 | 同上 |
| 解释 | ≥30 汉字 | 同上 |
| check 题接地 | 正确选项里的 4 字词能在正文找到 | 同上 |

「接地」这条最容易被忽略：check 题考的是**正文里讲过的东西**，所以正确选项的关键词必须
出现在正文里。判据是取正确选项的 4 字连续片段，看有多少能在正文命中——命中 0 就是没接地。

## 五、code/：算得出才算写完

### 5.1 `main.js` 打印什么

一章的脚本不是「示例代码」，是**这一章的复算器**。它读 `docs/zh.md` 与 `quiz.json`，打印：

```text
正文 N 汉字 · M 段 · 二级节 K 个
表 X 张：…
判据清单 … 条（逐条在正文定位）
本章算术（全部从正文解析后计算）：
  …
quiz 6 题（pre 1 / check 3 / post 2）· 答案 …
※ 以上数字由本章正文与 quiz 现算，改正文后重跑即可复核。
※ 本章为教学材料，不构成临床判断依据…
```

两条要求：**每个数字都从正文现算**（不写死）、**结尾必须带边界声明**。
后者是 `test_chapter_code` 的断言之一。

### 5.2 `main.test.js` 钉什么

测试钉的是「正文有多大、结构是什么」：

- 体量：汉字数、段落数、小节数、平均段长、实质段数
- 结构：小节标题数组、表格行列、引书列表
- quiz：题数、选项、答案分布、最短解释
- 边界：必须有「代价与边界」、必须有免责声明

**钉体量数字是故意的**：正文一改就该红，逼你回去确认「这个变化是我要的吗」。

### 5.3 为什么会有 `repin`

全局性改动（加一节、改抬头、去名）会让几百章同时红。这时不该逐章改数字，
而是跑：

```bash
npm run repin:chapters        # = node scripts/repin_chapter_tests.js --fix
```

它**只**重钉体量与结构类数字，且现算：

- 改：汉字数 / 段数 / 节数 / 平均段长 / 实质段 / 表格行列
- **不改**：引文接地条数、算术量、quiz 题数与选项分布 —— 那些变了必须人看

跑完必须 `git diff` 复核：应当只有数字在动。

## 六、outputs/：可复用的两件

每章交出两件东西，它们才是「工程化」与「讲课」的分界——代码能跑只证明写对了，
**能交出去复用**才算工程化。

| 产物 | 是什么 | 判据 |
|---|---|---|
| `prompt-<base>.md` | 让大模型按本章判断格式输出的提示词 | 入口真实、声明数字与实测一致 |
| `skill-<base>.md` | 带 frontmatter 的技能，把流程固化成可复用操作 | 同上，且 frontmatter 完整 |

`check_chapter_outputs` 查的就是「不是模板复制」：引用的章节目录要存在、
里面写的数字要能和正文对上、引用要能核。

## 七、本地四道门

### 7.1 习题与产出物

<!-- run: node scripts/check_chapter_exercises.js -->
```console
扫描已登记科目 189 门 / 2169 章（跳过未登记 10 门）
✅ 习题与正文同源（无脚手架残留、题型齐、解释够长、判据可在正文找到）
```

<!-- run: node scripts/check_chapter_outputs.js -->
```console
扫描已登记科目 189 门 / 2169 章
✓ 章节 outputs 与正文同源（无脚手架残留、入口真实、声明数字与实测一致、引用可核）
```

这两道是秒级的，改完正文、quiz、exercises、outputs 都可以先跑它们。

### 7.2 章节代码门

```bash
node tests/test_chapter_code.js    # 2169 章逐章跑 main.js + node --test，本机约 11–13 分钟
```

它红的时候，**先判断是哪一类**：

| 现象 | 正确动作 |
|---|---|
| 只有体量/结构数字不对 | `npm run repin:chapters`，复核 diff |
| 报「非体量数字断言 → 需人工」 | 才是内容问题，看那一条断言在说什么 |
| 一条 test 里连续几条都差 | repin 会转最多 5 圈逐条修；仍不绿就是内容 |
| 整章报 `xxx is not a function` | 契约错配（test 与 main.js 不是一套），别急着改正文 |

最后一条是真事：25/26 两门实践课的 `main.test.js` 来自「教材单元层」模板，
要读 `standards/<课>/units.json`，而那两门在手册线上没有这个文件——12 章 8 条断言全红，
根因是模板错配，不是内容错。

### 7.3 提交前的完整门

```bash
npm run check        # 结构 → 契约 → 反造假 → 产物 → 整洁度 → 手册，一路 &&
```

前面一道红，后面的门不跑。所以读红第一步是「它是第几道」。

## 八、提交与 PR

### 8.1 一条提交只动一章

十条章的 PR 就是十个 commit。理由不是洁癖：`test_chapter_code` 按章报错，
一条提交对应一章，红了能直接 revert 一章而不牵连别的。

### 8.2 主题行

```text
feat(<dept-NN>/<subject-MM>): <chapter-slug>
fix(<dept-NN>/<subject-MM>/<chapter-slug>): <改了什么>
```

主题行 ≤72 字符，正文解释「为什么」，不解释「是什么」。

### 8.3 PR 上会发生什么

main 分支有 ruleset：8 项必需检查（整洁度 / 审计 / 章节 / 站点 / 证候 / 教材 / 讲稿 / 手册）+ 必须走 PR
（`Changes must be made through a pull request.`）。
PR 一开，`hygiene` 会在几秒内先出结果——它只查根目录与生成物目录，
**「有没有把临时文件带进来」这一步几秒就知道**；内容审计与章节门随后并行跑。

### 8.4 一张自查表

| 我改了什么 | 必须跑 |
|---|---|
| 正文 `docs/zh.md` | `repin:chapters` → `test_chapter_code`（该章）→ `check:exercises` / `check:outputs` |
| `quiz.json` | `test_chapter_code`（该章） |
| `exercises.md` / `outputs/` | `check:exercises` / `check:outputs` |
| `code/main.js` | 该章 `node code/main.js` + `node --test code/main.test.js` |
| 一章的标题 | `sync_chapter_titles.js --check` + `audit_curriculum` |
| 全局（加一节 / 去名） | `repin:chapters` → `npm run check` |
