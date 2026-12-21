<p align="center">
  <img src="assets/banner.svg" alt="中医药 · 从零工程 — tcmai-engineering-from-scratch" width="100%">
</p>

<p align="center">
  <b>中医药 · 从零起步的工程化教育体系</b><br/>
  <sub>1 领域 · 9 院系 · 189 学科 · 10 学期 · 5 阶段（生长壮老已）</sub>
</p>

<!-- COUNTS:START (由 scripts/build_catalog.js 生成 — 请勿手工编辑) -->
**9** 院系 &nbsp;·&nbsp; **189** 学科 &nbsp;·&nbsp; **2173** 章节 &nbsp;·&nbsp; **11547** 学时 &nbsp;·&nbsp; 已建 **2173** 章 &nbsp;·&nbsp; 视频 **2173** / 教材章节 **2032**
<!-- COUNTS:END -->

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1a1a1a?style=flat-square" alt="MIT License"></a>
  <a href="ROADMAP.md"><img src="https://img.shields.io/badge/%E5%AD%A6%E7%A7%91-189-3553ff?style=flat-square" alt="189 subjects"></a>
  <a href="departments/README.md"><img src="https://img.shields.io/badge/%E9%99%A2%E7%B3%BB-9-3553ff?style=flat-square" alt="9 departments"></a>
  <a href="platform/"><img src="https://img.shields.io/badge/%F0%9F%8E%AC-tcmP%20%E8%A7%86%E9%A2%91%E5%B9%B3%E5%8F%B0-3553ff?style=flat-square" alt="tcmP"></a>
  <a href="textbooks/"><img src="https://img.shields.io/badge/%F0%9F%93%9A-textbooks%20%E6%95%99%E6%9D%90-3553ff?style=flat-square" alt="textbooks"></a>
</p>

```text
░░░▒▒▒░░░▒▒▒░░░▒▒▒░░░▒▒▒░░░▒▒▒░░░▒▒▒░░░▒▒▒░░░▒▒▒░░░▒▒▒░░░▒▒▒░░░▒▒▒░░░▒▒▒░░░▒▒▒░░░▒▒▒░░░▒▒▒░░░▒▒▒░░░▒▒▒
```

> **从零起步，生长壮老已，终成医圣。**
>
> 中医药院校教的是"知道什么"，工程教育要的是"能造出什么"。这个项目把两者焊在一起：
> 一门学科，从经典原文出发，一路推到可运行的系统。189 门学科，2169 个章节，
> 每个章节都留下一个能塞进临床工作流的产出物 —— Prompt、Skill、Agent、MCP 服务或临床工具。
>
> 两类交付物：**[tcmP]** 网络视频教育平台 · **[textbooks]** 189 门学科教材。
>
> 免费，开源，MIT。在你自己的机器上跑。
>
> 🚀 **第一次来**：读 [`docs/QUICKSTART.md`](docs/QUICKSTART.md) —— 30 分钟在这台机器上跑通 `npm run check`（含 Node ≥22.5 / Python ≥3.12 / `requirements.txt` 依赖表 / 无本机媒体时 `TCMAI_NO_MEDIA=1` 的用法）。

---

## 这个项目解决什么问题

中医药数字化卡在两个断层上：

| 断层 | 表现 | 本项目的答案 |
|------|------|-------------|
| **语义断层** | 「肝主疏泄」写不进模型，因为它不是一个可计算对象 | 每个中医概念必须给出**形式化表示**，且能**回指**到经典原文 |
| **能力断层** | 会背方剂的人不会写代码，会写代码的人不懂辨证 | 189 门学科按学期排课，中医与工程双线并进，第 7 学期汇聚于「大语言模型与中医智能体」 |

传统教材止步于"理解"。这里每章都要跑得起来：**读原文 → 形式化 → 从零实现 → 用成熟库验证 → 留下产出物**。

---

## 内容设计：1 领域 → 9 院系 → 189 学科

> 学科元组第 10 位是 `prereq`（先修图，286 条边）；院系内排课按学期的同时按先修链深度排序，
> 第 9 学期是轮转/专业实践、第 10 学期是毕业设计与知识移交。

```mermaid
graph TD
  D["中医药领域<br/>1 domain"] --> A1["☯️ 中医系<br/>18+4 学科"]
  D --> A2["🌾 中药系<br/>17+3 学科"]
  D --> A3["🪡 针灸系<br/>22 学科"]
  D --> A4["🦴 骨伤系<br/>17 学科"]
  D --> A5["🩺 护理系<br/>27 学科"]
  D --> A6["📊 管理系<br/>17+9 学科"]
  D --> A7["🤖 智能系<br/>18+1 学科"]
  D --> A8["👁️ 五官口腔系<br/>17 学科"]
  D --> A9["🧬 基础医学院<br/>17 学科"]
  A1 --> C["189 学科<br/>2169 章节<br/>11547 学时"]
  A2 --> C
  A3 --> C
  A4 --> C
  A5 --> C
  A6 --> C
  A7 --> C
  A8 --> C
  A9 --> C
```

| # | 院系 | 定位 | 学科 | 学时 | 章节 |
|---|------|------|------|------|------|
| 1 | ☯️ [中医系](departments/01-zhongyi/) | 理法方药的内核：基础理论、经典、临床各科 | 18+5 | 1458 | 291 |
| 2 | 🌾 [中药系](departments/02-zhongyao/) | 本草、方剂与中药全产业链 | 18+3 | 1368 | 235 |
| 3 | 🪡 [针灸系](departments/03-zhenjiu/) | 经络腧穴—刺法灸法—针灸治疗—推拿康复 | 22 | 1386 | 228 |
| 4 | 🦴 [骨伤系](departments/04-gushang/) | 正骨理筋—骨病退变—运动损伤与康复工程 | 17 | 1152 | 150 |
| 5 | 🩺 [护理系](departments/05-huli/) | 中医护理特色技术 + 现代护理全科能力 | 27 | 1494 | 348 |
| 6 | 📊 [管理系](departments/06-guanli/) | 中医药治理、政策、教育与卫生信息化 | 17+9 | 1296 | 292 |
| 7 | 🤖 [智能系](departments/07-zhineng/) | 中医 × AI：架构、数据、模型、设备与治理 | 18+1 | 1260 | 166 |
| 8 | 👁️ [五官口腔系](departments/08-wuguan/) | 眼、耳鼻喉、口腔三科的经典辨证与现代诊疗 | 17 | 1098 | 144 |
| 9 | 🧬 [基础医学院](departments/09-jichu/) | 形态·功能·病理·药理四条基线：中医概念落地前的正常与异常人体图景 | 17 | 1035 | 315 |
| | **合计** | | **189**（必修 171 + 选修 18） | **11547** | **2169** |

完整清单与学期排课见 **[九院系地图](departments/README.md)** 与 **[ROADMAP.md](ROADMAP.md)**。

---

## 课程进度：生长壮老已 × 10 学期

参照 [ai-engineering-from-scratch](https://aiengineeringfromscratch.com/) 的 phase → lesson 进度模型，
本项目的进度轴不是"课程顺序"，而是**双根因共振**：知识积累（K）× 环境逼迫（E）。

```mermaid
graph LR
  A["🌱 生 · 启蒙<br/>第1–4学期<br/>大一–大二"] --> B["🌿 长 · 积累<br/>第5–6学期<br/>大三"]
  B --> C["🌳 壮 · 鼎盛<br/>第7–8学期<br/>大四"]
  C --> D["🍂 老 · 固化<br/>第9学期<br/>大五上"]
  D --> E["🔄 已 · 转型<br/>第10学期<br/>大五下"]
```

| 阶段 | 学期 | 学年 | 环境逼迫 | 知识积累 | 产出类型 |
|------|------|------|---------|---------|---------|
| 🌱 生（启蒙） | 1–4 | 大一–大二 | ★★★★★ | ★★★☆☆ | 📋 概念卡 / 术语表 / Prompt 模板 |
| 🌿 长（积累） | 5–6 | 大三 | ★★★☆☆ | ★★★★★ | 🛠️ 辨证模板 / 知识库 / Skill |
| 🌳 壮（鼎盛） | 7–8 | 大四 | ★★☆☆☆ | ★★★★☆ | 🤖 智能体 / 🔌 MCP 服务 |
| 🍂 老（固化） | 9 | 大五上 | ★★★☆☆ | ★☆☆☆☆ | ⚙️ 临床轮转手册 / 系统 |
| 🔄 已（转型） | 10 | 大五下 | ★★★★☆ | ☆☆☆☆☆ | 🧰 毕业设计 / 工具箱 |

核心方程（与 [医圣成长 · tcm-textbooks](https://github.com/DayongCai) 同源）：

```math
K(t) = \sum_i 知识学分_i \cdot e^{-age_i / \tau_{knowledge}}
E(t) = \sum_i 环境逼迫_i \cdot e^{-age_i / \tau_{pressure}}
R(t) = K(t) \cdot E(t) \cdot \sin\!\big(\arctan2(K, E)\big)
\quad\text{当 } R > \theta \Rightarrow \text{涌现事件}
```

---

## 两类交付物

### 🎬 [tcmP] 网络视频教育平台

参照 `ai-engineering-from-scratch` 站点架构：静态站点 + 构建期数据管线 + 交互式课程页。

```text
site/            静态站点：课程目录 / 学科页 / 章节页 / 路线图 / 图灵式交互图
  build.js       curriculum.json + dist/catalog.json + glossary → data.js
platform/        视频生产与播放：讲稿 → TTS 旁白 → 渲染 MP4 → 课程页嵌入
  courses/<dept>/<subject>/course.yaml   课程元数据 + 章节→视频映射
```

- 每章一集视频，讲稿由 `docs/zh.md` 派生，**单一事实来源**，不重复维护
- 交互式实验台：章节页内嵌可运行的 BUILD IT 代码
- 进度只存在浏览器本地，无需注册

```bash
npm run site     # 构建站点 → site/data.js
npm run serve    # 本地预览 http://localhost:7788
```

### 📚 [textbooks] 189 门学科教材

每章一份教材稿，与课程文档同源不同体：文档讲"怎么做"，教材讲"为什么这样做"。
**现状（2026-11-15 实测）：128 门有稿 / 2,596 章 / 3,527 万字**，覆盖 189 门学科里的 128 门；
其余 61 门是派生/合成课（正文复用母课，见 [textbooks/README.md](textbooks/README.md) 的四层分账）。

```text
textbooks/<dept>/<subject>/
├── 00-前言.md
├── 01-第1章-<标题>.md      # 源正文层：来源表名 + sha256 + 本章字数，可逐章复算
├── figures/                # Mermaid / SVG / matplotlib，源文件与产物成对
└── build/                  # 五卷汇总（不入库，--all 约 10 秒重建）
```

```bash
npm run deliver              # 一次性：重建站点投影 + 五卷教材 + 自检（章数/一致性/图对账）
npm run textbooks:book -- --all        # 只出五卷：build/volume-{1..5}-*.{md,html}
npm run textbooks:book:check           # 校核：2,596 章口径 + 图对账 + 事实一致性（有问题退出码 1）
npm run textbooks:board                # 教材看板：9 院系 × 189 学科的逐门对账
```

单文件 HTML 是**成品**（自包含、可离线双击、目录可点、带免责）；PDF 需 `pandoc`（本机缺失，缺时不生成占位件）。

#### 已有外部教材稿（导入，非手写）

`textbooks/07-zhineng/05-zhongyi-zhishi-tupu/` 是由桌面资料 `中医知识树.xlsx`
**导入**的完整教材（4 篇 10 章 49 节）。这类教材稿是**生成物，不要手改**：

```bash
node scripts/import_knowledge_tree.js          # 重新导入
node scripts/import_knowledge_tree.js --check  # 只校核不写文件
```

导入层的机器可读产物（五级骨架、八域学科分布、出处指纹、与源体系的分歧项）在
`standards/knowledge-tree/`。与本院系体系「两端一致、中间不一致」的五项差异逐条记在
`tree-schema.json` 的 `discrepancies`，**未做任何自动对齐**。

---

## 章节契约（每章必须满足）

这是整个项目的质量门。`scripts/audit_curriculum.js` 在 CI 上强制校验：

```text
departments/NN-<dept>/MM-<subject>/
├── README.md            学科大纲（生成）
├── meta.json            机器可读元数据（生成）
├── chapters.json        章节索引（脚手架维护）
└── chapters/NN-<slug>/
    ├── docs/zh.md       MOTTO · PROBLEM · 双根因 · CONCEPT · BUILD IT · USE IT · SHIP IT
    ├── code/            main.* + 测试，自终止、退出码 0
    ├── quiz.json        恰好 6 题 = 1 pre + 3 check + 2 post
    └── outputs/         可复用产出物（prompt / skill / agent / mcp）
```

三层审计：

| 层 | 校验内容 | 阻断 |
|----|---------|------|
| L0 数据层 | `curriculum.json` 数量、唯一性、元组形状、取值域 | ✅ 是 |
| L1 结构层 | 目录与源数据对齐、命名规范、README/meta.json 齐备 | ✅ 是 |
| L2 契约层 | 已建章节的 docs/quiz/outputs 契约 | ✅ 是 |

```bash
npm run audit    # 三层审计
npm test         # 单元测试
npm run check    # audit + README 计数一致性
```

---

## 从哪开始

| 你的身份 | 建议入口 |
|---------|---------|
| 🥼 中医药专业学生 | 第 1 学期 [中医基础理论](departments/01-zhongyi/01-zhongyi-jichu-lilun/) → 按学期推进 |
| 💻 有编程基础的开发者 | 第 3 学期 [医学人工智能导论](departments/07-zhineng/01-yixue-rengong-zhineng-daolun/) 切入，按需回溯中医基础 |
| 🤖 AI 工程师 | 第 7 学期 [大语言模型与中医智能体](departments/07-zhineng/10-llm-yu-zhongyi-zhinengti/) 切入，逆向补中医语义 |
| 👩‍🏫 教材编者 | [templates/](templates/) + [CONTRIBUTING.md](CONTRIBUTING.md) 的章节契约 |
| 🎬 视频制作者 | [platform/README.md](platform/README.md) 的制作流水线 |
| 🏫 院校课程设计者 | [learning-paths/](learning-paths/) 的学分路径 |

第一次跑通，只需要 Node.js：

```bash
git clone <本仓库> && cd tcmai-engineering-from-scratch
node scripts/build_catalog.js
node departments/01-zhongyi/01-zhongyi-jichu-lilun/chapters/01-yin-yang-er-fenlei/code/main.js
```

第二行跑通之后，你已经用代码解释了「阴阳」。剩下 1085 个章节带你走到「医圣」。

想看站点但不想起服务器？打一个单文件快照，直接双击打开：

```bash
node site/pages.js && node site/build.js
node site/snapshot.js
# → site/snapshot/index.html （单文件，离线可用，无需服务器）
```

---

## 仓库结构

```text
tcmai-engineering-from-scratch/
├── curriculum.json           ← 单一事实来源：课程树（院系/学科/章节/学时）
├── README.md                 门面（计数块自动同步）
├── ROADMAP.md                院系/学科/章节状态追踪
├── CONTRIBUTING.md           贡献者与 AI agent 的操作手册（含章节契约 + 命名规则）
├── dist/                     生成物统一落点（见下方说明，禁止手改）
│   ├── catalog.json          全量课程表 + 进度（机器可读，站点上游）
│   ├── dashboard.html        工程看板（套件/门禁/工作流）
│   ├── textbook-board.html   教材看板（源表→底本/外源/手册）
│   ├── content-board.html    专业内容看板（中医药七层内容与缺口）
│   └── kt-history.html       知识树断代史（单文件，离线可开）
├── departments/              9 院系 × 15–25 必修 + 选修 × N 章节
├── learning-paths/           学分路径（临床型 / 工程型 / 科研型 / 教学型）
├── glossary/                 中医术语表 + AI 术语表 + 对照表
├── templates/                学科模板 / 章节模板 / quiz schema
├── scripts/                  Node 工具链（无第三方依赖）
├── site/                     [tcmP] 静态站点
├── platform/                 [tcmP] 课程与视频生产
├── textbooks/                [textbooks] 教材与出版流水线
├── tests/                    CI 门控与人机闭环审核
├── assets/                   横幅、知识树、图片
├── outputs/                  生成物：全库产出物索引（index.json / index.html / README.md）
├── manuals/                  工程手册（一本一目录；生成页落 site/manuals.html）
└── .github/workflows/        curriculum.yml（审计 / 整洁度 / 计数同步 / 站点重建）
```

**本机目录**（磁盘上有、从不入库）：`node_modules/`、`.cache/`、`.refcache/`、
`scratch/`（草稿 + `zgh_ocr/` 数据落点）、`.github-token`。
新的一次性文件请写到仓库外，别写进仓库 —— 判据与删除方式见
[CONTRIBUTING.md「本机目录」](CONTRIBUTING.md#本机目录磁盘上有从不入库)。

**根目录为什么这么干净**：根目录只放人写的东西（`curriculum.json`、`package.json`、几份 md），
生成物一律落 `dist/` —— 明细见 [dist/README.md](dist/README.md)。这条规则由门禁强制：

```bash
node scripts/check_root_hygiene.js   # 根目录只许登记过的名字；dist/ 只许登记的生成物
```

`npm run check` 与 CI（`.github/workflows/curriculum.yml`）都会跑它，
所以「临时文件被顺手推到 main」这件事在会合前就会被拦下。

---

## 工程手册（`manuals/`）

照 [aiengineeringfromscratch.com/manuals](https://aiengineeringfromscratch.com/manuals) 的组织方式：
**一本手册讲一个主题，讲到这一个确切的版本为止**。与课程正文不同，手册讲的是「这套工程怎么运转」——
每道门在拦什么、红在哪儿、怎么读。

四条约定（写在 [manuals/README.md](manuals/README.md)）：

1. **命令块必须是真实输出**：正文里 `<!-- run: <命令> -->` 下的 ```console 块由
   `capture.js` 执行该命令后写入，`--check` 重跑比对，不一致就 exit 1。CI 有独立 job 守它。
2. **数字只从命令里来**：不在正文手写「189 门学科」这类数字，要么是命令输出的一部分，要么由命令现算。
3. **生成页可重建**：`site/manuals.html` 与 `site/manual-<slug>.html` 由 `scripts/build_manuals.js`
   从 `manuals/*/{manual.json,index.md}` 生成，`--check` 会拦住手改。
4. **PDF 跟代码同版本，留在站点目录**：`site/manuals-pdf/<slug>.pdf` 由浏览器 print-to-pdf 生成，
   `manifest.json` 记着每本 PDF 的源文件指纹——正文改了没重出 PDF，`manuals:check` 会点名提示
   （不阻断：重出需要浏览器，不该因为机器上没 Chrome 就把 PR 卡死），CI 的 rebuild 会补上。
   手册不进 release：书的成品（几十 MB）才走 `tcm-course-books`，手册要的是「跟着 diff 一起变」。

```bash
npm run manuals              # 生成站点页（跑遍 manuals/*/manual.json）
npm run manuals:check        # 命令块 + 生成页 + PDF 指纹三向比对（CI 跑这个）
npm run manuals:pdf          # 重出三本 PDF（需 Chrome / Edge / Chromium）
node manuals/<slug>/capture.js --write      # 重出某本手册的命令块
```

已发布三本（在线阅读：`site/manuals.html`）：

- [门禁 101](manuals/gates-101/index.md) —— 一百零二道检查各自在拦什么，红了怎么读；
- [章节契约 101](manuals/chapter-contract-101/index.md) —— 一章从脚手架到合并，六个文件各自要满足什么；
- [教材底本 101](manuals/textbook-standards-101/index.md) —— 数据从哪来：`units.json` / `底本.json` /
  三种派生器 / 手册线，以及改了底本要跑什么。

> **想把这份仓库改造成另一门领域的课程？** 见 [FORKING.md](FORKING.md) ——
> 从参考项目出发的实际流程、该保留与该替换的分界、不能省的质量门，
> 以及六条踩过的坑（每条附本仓库的真实数字）。

---

## 与上游项目的关系

| 上游 | 本项目继承 | 本项目改造 |
|------|-----------|-----------|
| [ai-engineering-from-scratch](https://aiengineeringfromscratch.com/) | phase→lesson 结构、章节契约、静态站点 + CI 重建、learning-paths、glossary、Build It / Use It 双段 | 领域从 AI 换成中医药；进度轴从"20 phase 线性"换成"8 院系 × 10 学期"；新增教材交付轨道 |
| 医圣成长 · tcm-textbooks（本机工作区 `E:/医圣成长/tcm-textbooks`，不入库） | 双根因共振模型、MOTTO/PROBLEM/CONCEPT/BUILD IT/USE IT/SHIP IT 章节骨架、生长壮老已五阶段、中医↔AI 桥梁表 | 从 22 课扩展到 120 学科 × 1086 章节；新增视频平台与教材出版两条交付线 |

---

## 许可

MIT License · 见 [LICENSE](LICENSE)

> 本项目是独立的社区教育项目，不代表任何院校、学会或监管机构的立场。
> 全部内容仅用于教育目的，**不构成临床诊疗建议**。任何基于本项目代码的临床决策，
> 必须由具备执业资格的医师复核。
