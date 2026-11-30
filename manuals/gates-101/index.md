# 门禁 101

这个仓库有 12,300 多个文件、2,169 章正文、205 套底本数据。改动一次正文，可能同时影响五处：
章节测试里钉的体量数字、`dist/` 里的课程表、站点的 `data.js`、README 的计数块、教材汇总。
靠人记住这些不现实，所以每一类都做成一道门。

这本手册讲的是：**一道门各自在拦什么、它红了该怎么读**。每条命令的输出都是本机真实运行的结果，
由 `capture.js` 重出并比对——如果某条命令的输出变了而正文没改，`--check` 会判红。

## 一、门禁在一条命令里

### 1.1 门禁的作用不是防人，是防「下次的我」

这仓库踩过的坑都很具体：73 个临时文件以 `_tmp_` 名字进过库、5 个 0 字节文件是
`node -e "…" > 文件` 引号断裂的残骸、825 章引用过没写篇名的《素问》、1538 章明明写了
免责声明却被正则判成缺失。这些都不是人故意做错，是**改了 A 忘了 B**。

门的写法因此有一条硬要求：**判据要能自己复算**。不是「检查有没有写免责声明」，
而是「用重算的结果与磁盘上的值比对」——重算结果不同就红，红得没有争议。

### 1.2 `npm run check` 把全部门串起来

```bash
npm run check          # 结构 → 契约 → 反造假 → 产物 → 整洁度，一路 && 串下去
npm run check:av       # 另一条线：音画台账（--deep 才查多媒体）
npm run check:docs     # 文档质量（与 audit_curriculum 不是一回事）
```

它是一串 `&&`：**前面一道红，后面的门根本不跑**。这是有意的——结构都不对的时候，
讨论引文是否可核没有意义。所以读红的第一步永远是「它是第几道」。

### 1.3 三层，各自的判据不一样

| 层 | 问的问题 | 红了说明 |
|---|---|---|
| 结构门 | 课程树/路径/契约形状对不对 | 数据或脚手架出了问题，内容再对也没用 |
| 契约门 | 每章的正文、代码、小测、产出物是否自洽 | 内容是「写了」，但经不起复算 |
| 反造假门 | 引文、署名、证候归属是否可回溯 | 这是最严重的一类，机器只能判它判得了的部分 |

## 二、结构门

### 2.1 课程树审计：`audit_curriculum.js`

拦的是 `curriculum.json` 与实际目录的偏离：某门学科登记了 12 章但盘上只有 10 章、
章节号跳号、`chapters.json` 与 `curriculum.json` 的学科名不一致。

<!-- run: node scripts/audit_curriculum.js -->
```console
· 01-zhongyi 选修 5 门（不计入必修基准）
   · 02-zhongyao 选修 3 门（不计入必修基准）
   · 06-guanli 选修 9 门（不计入必修基准）
   · 07-zhineng 选修 1 门（不计入必修基准）
   · 先修覆盖率 100% = 172 / (189 − 17 已登记根课)
═══ tcmai-engineering-from-scratch · 课程审计 ═══

  ✅ L0 先修图: 294 条边 · 根课 17（登记 17）· 最长先修链 7 层 · 跨院系 55 条 · 覆盖率 100%
  ✅ L0 数据层: 9 院系 / 189 学科 / 学期与类型字段全部合法
  ✅ L1 结构层: 已落盘院系/学科的 README + meta.json + 章节知识结构齐备
  ✅ L2 契约层: 2169 个已建章节通过 docs/quiz/outputs 契约
  ✅ L3 内容层: 2169 个已建章节通过 引文/免责/代价与边界/篇幅 校验

─── 统计 ───
  院系 9 · 学科 189 · 章节目标 2169 · 已建章节 2169
  提示 0 · 错误 0

✅ 审计通过
```

读法：`提示` 是「可以但现在别」的事（比如某章还没建），`错误` 是必须停下来的。
两者都为 0 才算过。

### 2.2 脚手架路径：`check_scaffold_paths.py`

拦的是正文里引用的 `standards/…` 路径。规则是：一门课引用的底本目录必须是
**该课众数**，或者在 `meta.json` / `standards/__crossrefs.json` 里备案说明。
不是「不许引别的」——是「引了别的要说清为什么」，否则半年后没人知道这个路径是不是笔误。

<!-- run: python scripts/check_scaffold_paths.py --quiet -->
```console
路径无残留（189 个学科全部通过）。
```

读法：红了会给「学科 · 章节 · 引用路径 · 该课众数」四列。90% 的情况是把
`standards/xxx` 写成了近似的 `standards/xx`，改路径；剩下 10% 是真要跨课引用，去备案。

### 2.3 课程契约：`test_curriculum_contract.js`

拦的是「元组形状」：院系/学科/章节的编号、slug、必填字段、章节数与学时的加总关系。
它和审计的分工是——审计看**内容层的偏离**，契约测试看**结构层的字段**。

<!-- run: node tests/test_curriculum_contract.js | tail -5 | head -4 -->
```console
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

## 三、契约门

### 3.1 章节代码可执行：`test_chapter_code.js`

这是最重的一道门：2,169 章，每章跑一次 `node code/main.js` 与 `node --test code/main.test.js`，
共 13,015 个子测试。它验证的不是「代码写得好看」，是**正文里承诺的命令真的能跑，
跑出来的数字与正文一致**。

它慢（本机约 11–13 分钟），所以 CI 里单独成 job，与内容审计并行跑。

**它红了先别改正文**。绝大多数情况是「正文改了、钉值没跟着重算」，正确动作是
`npm run repin:chapters`（它只重钉体量与结构类数字，不碰引文接地条数、算术量、quiz 题数）。
如果 repin 说「非体量数字断言 → 需人工」，那才是内容问题。

### 3.2 习题同源：`check_chapter_exercises.js`

拦的是习题与正文脱钩：脚手架残留的占位题干、题型不全、解释太短、
判据在正文里找不到（题目考的东西正文没讲）。

<!-- run: node scripts/check_chapter_exercises.js -->
```console
扫描已登记科目 189 门 / 2169 章（跳过未登记 10 门）
✅ 习题与正文同源（无脚手架残留、题型齐、解释够长、判据可在正文找到）
```

### 3.3 产出物同源：`check_chapter_outputs.js`

每章 `outputs/` 下的 `prompt-*.md` / `skill-*.md` 是可复用交付物。这道门查它们
不是模板复制：入口真实（引用的章节目录存在）、声明数字与实测一致、引用可核。

<!-- run: node scripts/check_chapter_outputs.js -->
```console
扫描已登记科目 189 门 / 2169 章
✓ 章节 outputs 与正文同源（无脚手架残留、入口真实、声明数字与实测一致、引用可核）
```

## 四、反造假门

### 4.1 引文可核：`test_content_review.js`

这门的边界值得单独说，因为它最容易写成「逼人编造」的门：

- **只判能核的**：本仓存有全文的典籍（素问/灵枢/伤寒论/金匮要略），如果正文里
  《书名》后紧跟直引，而这段引文在底本里唯一属于某一篇、正文又没写篇名，才判红。
- **核不到的进人工清单**，不判红：书级提及（《说文》《尔雅》《康熙字典》没有「篇」这一级）、
  底本未收、同文多篇——判红只会逼人写一个他没把握的篇名。

判据的这段注释写在 `tests/test_content_review.js` 里，附实测数字（825 章命中、697 个书名）。

### 4.2 去名与底本署名：`check_anon_names.js`

三层口径：成稿层（docs/quiz/textbooks/narration）不署个人姓名与职称；底本层
（`standards/**/{units,底本}.json`）**保留**原著署名——那是「逐字可查」的证据本身。
这道门有两个方向：正向扫黑名单，反向守「底本署名不被误伤」。

### 4.3 证候辞典四层

数据层（18+ 件辞典的幂等重建）→ 编码器（12 门黄金样例 + 两条危候 + 负例）→
接口（`/health /encode /search /hou /openapi.json` 自检）→ 百姓页（页面内核 == 接口结论）。
四层在 CI 里是一个 job，任何一层红都停。

## 五、产物门

### 5.1 `dist/` 与 `outputs/` 的白名单

生成物只能落在登记过的地方：`dist/` 六件、`outputs/` 三件。多一个文件就红。
这样「临时产物」不会以「反正没人管」的方式留在根目录。

### 5.2 站点产物：`test_site_artifacts.js`

重跑 `site/pages.js` + `site/build.js`，比对产物形状：`data.js` 能被解析、章节数与
`curriculum.json` 一致、`content-index.js` 的 key 都能在正文里找到对应文件。

### 5.3 README 计数漂移：`check_readme_counts.js`

README 里的「9 院系 · 189 学科 · 2169 章节 · 11547 学时」是从 `catalog.json` 现算的。
这道门只比数字，不改文案；main 上它会自愈（`--fix` 后由 CI 提交），PR 上只提示。

<!-- run: node scripts/check_readme_counts.js -->
```console
✅ README 计数与 catalog 一致
   9 院系 · 189 学科 · 2169 章节 · 11547 学时
✅ FORKING.md 扫描数一致（12324 个 md）
✅ FORKING.md scope 行一致（2169 章节 · 11547 学时）
```

## 六、整洁度门

### 6.1 根目录白名单：`check_root_hygiene.js`

<!-- run: node scripts/check_root_hygiene.js -->
```console
✅ 仓库整洁度：根目录 42 个条目全部在册 · outputs/ 只放索引三件 · .gitignore 受保护规则 12 条全部在位 · 全库已跟踪文件无事故命名/临时文件 · 无 git add -f 痕迹
```

根目录只允许登记过的名字。新增要入库的文件，先在脚本的 `ALLOW` 里登记——
逼一次「它为什么必须在根目录」的决定。

### 6.2 `.gitignore` 是受保护资产

删掉一行 `_tmp*` 规则，原来的门禁**依然全绿**：它只看已跟踪文件，规则没了就等于门开了。
所以 12 条关键规则本身也在校验范围内，缺一条就红。

### 6.3 `git add -f` 的痕迹

`git ls-files -ci --exclude-standard` 能揪出「已被忽略却仍被跟踪」的文件——那是临时文件
溜进 main 的唯一现实路径。这道判据加进来之前，仓库里真的躺着 85 个这样的文件（三个 `_tmp_*` 目录）。

## 七、读红：先定位，再改

### 7.1 第一步永远是「它是第几道」

`npm run check` 红在第 N 道时，后面的门**没有跑过**，所以不能假设它们是对的。
判断顺序：结构 → 契约 → 产物 → 整洁度。反造假门的红单独处理，因为它可能需要回改正文。

### 7.2 诊断优先于猜测：`diag_chapter_fails.js`

章节门一次报几百条时，**不要从 CI 日志里数**。`tests/test_chapter_code.js` 把每章的输出
塞进一条 error，日志只留尾部 50 行——失败子测试的 stack 会被截掉，从日志统计只会得到
「391 条抓不到行号」这种假象（真实数字是 6）。

正确做法是逐章直跑，把真实失败行落成台账：

```bash
node scripts/diag_chapter_fails.js            # 6 并发，约 2.5 分钟，输出 TSV
node scripts/diag_chapter_fails.js --limit=60 # 冒烟
```

### 7.3 三个真实案例

| 现象 | 真正的原因 | 教训 |
|---|---|---|
| 503 章都报「非体量数字断言 → 需人工」 | repin 认不出三种写法：`/2,949 汉字/`（写死在 stdout 正则）、`EXPECT.hanzi`（两边都是变量）、一个 test 里 4–6 条断言（node:test 遇首条失败就抛） | 工具说「需人工」不等于真的是内容问题，先看它认不认这个形态 |
| 12 章 8 条断言全红 | `main.test.js` 来自「教材单元层」模板，要读 `standards/<课>/units.json`；而这两门是手册线实践课，`standards` 下根本没有这个文件 | 两份模板拼在一起时，先问「它们读的是同一份数据吗」 |
| 26/03 的 t 检验一直是 NaN | `(text.match(/…(\\d+)/) \|\| [])[2]` —— 正则只有一个捕获组，`[2]` 恒 undefined | 下标写错不会报错，只会静默算成 NaN；所以要有「算术里不许出现 NaN」这条断言 |

## 八、重出这本手册

### 8.1 每条命令块都由 capture 生成

```bash
node manuals/gates-101/capture.js --check   # 重跑所有 run 标记，与正文比对（CI 跑这个）
node manuals/gates-101/capture.js --write   # 重出（写完必须人读一遍，确认文字讲的就是这个输出）
```

正文里的命令块长这样，`run` 标记是契约，块内容是产物：

```markdown
<!-- run: node scripts/check_root_hygiene.js -->
```console
✗ 整洁度门未通过：1 项
   [根目录目录 "manuals" —— 未在 ALLOW 名单登记] 1 项
      根目录目录 "manuals" —— 未在 ALLOW 名单登记

处理办法：
  · 临时文件/事故文件：`git rm --cached` 后删除，或移进仓库外的归档目录（scratch/ 与 tmp/ 已 gitignore，但根目录外更安全）；
  · 真要入库的新文件：在 scripts/check_root_hygiene.js 的 ALLOW 里登记，并在 CONTRIBUTING.md 写明用途；
  · 命中「已在忽略却仍被跟踪」：`git rm --cached <路径>`（保留磁盘副本）后提交；
  · 命中「.gitignore 缺少受保护规则」：恢复该行，或在 REQUIRED_IGNORES 里显式删掉并说明理由。
```
```

### 8.2 版本行从哪来

页脚的「`v1.44.0 · <commit> · 2026-11-30 · 2026.11`」四个字段分别来自：
`package.json` 的 `version`、`git rev-parse --short HEAD`、capture 运行日期、`manual.json` 的 `edition`。
它们由 `scripts/build_manuals.js` 在生成页面时现取，不手写。
