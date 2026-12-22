# QUICKSTART —— 30 分钟在这台机器上把 tcmai-engineering-from-scratch 跑起来

> 面向：第一次克隆这个仓库的人。照做即可跑到 `npm run check` 全绿。
> 所有命令都在仓库根目录执行。

## 0. 你需要什么

| | 要求 | 为什么 |
|---|---|---|
| **Node** | **≥ 22.5**（`node:sqlite` 的 FTS5 从 22.5 才有；`package.json` `engines` 已收紧到 ≥22.5，`scripts/check_backend.js` 也按 22.5 判） | 跑 `tests/run_all.js`、`scripts/icd11_terms.js`、站点构建 |
| **Python** | **≥ 3.12** | `npm run check` 里 ~40 步是 `python scripts/*.py` |
| **Python 包** | `python -m pip install -r requirements.txt`（核心只有 `openpyxl`） | 读 xlsx 底本 / 知识树 |
| **ffmpeg / ffprobe** | 可选 | 只有媒体管线（配音 / 成片 / HLS / `test_media_delivery` 的抽检）要 |
| **Chrome** | 可选 | 只有 `node scripts/render_videos.js` / 幻灯片截图要 |
| **xelatex（TeX Live）** | 可选 | 只有教材 PDF 出卷（`textbooks/build_book.js`）要 |
| **Git** | 任意 | |

**不需要** `npm install`：本仓库 `dependencies` 与 `devDependencies` 都是空的（零 npm 依赖）。`node_modules/` 若出现，是历史上装过又删的残留。

## 1. 克隆 & 装依赖

```bash
git clone https://github.com/DayongCai/tcmai-engineering-from-scratch.git
cd tcmai-engineering-from-scratch
python -m pip install -r requirements.txt
node --version    # 要 ≥ 22.5
python --version  # 要 ≥ 3.12
```

## 2. 补齐「不入库的派生数据」（一次性，~1 分钟）

仓库刻意**不**入库一批可从公开源重放的派生数据（版权 / 体积原因）。缺它们时对应门会红，补法：

```bash
node scripts/icd11_client.js --ensure      # 下 ICD-11 上游快照（19.4 MB，无需凭据，带 sha256 校验）并建 data/icd11 本地库
node scripts/icd11_terms.js                # 建 data/icd11/term-index（~30 s）
node scripts/build_dsu_descriptions.js     # 建 standards/semtensor/descriptions/dsu-descriptions.json
node scripts/import_materials.js --from-sources   # 从仓库内 standards/materials/<slug>/sources/ 重放 13 份 content.json
```

这四步是幂等的；已经生成过再跑也安全（`--from-sources` 已实测重跑后 `git status` 无变化）。

## 3. 跑测试（`tests/run_all.js` 跑 106 个套件，~10 分钟）

```bash
node tests/run_all.js      # 等价于 npm test；逐套件一行，失败时打印 not ok 明细
# 或只跑快套件（跳过大章节代码执行）：
node tests/run_all.js --fast
```

## 4. 跑全量门（117 步，~15 分钟）

```bash
npm run check
```

**机器上没有本机媒体（没有 `D:/tcm-media` 成片 / 没有 `platform/courses/**/video/*.mp4`）时**，加环境变量让媒体门显式跳过（打印 `SKIP` 原因，不是假绿）：

```bash
TCMAI_NO_MEDIA=1 npm run check
```

`TCMAI_NO_MEDIA=1` 的效果（逐条写在测试/脚本里）：

| 门 | 行为 |
|---|---|
| `tests/test_binglishengli_narration.js` | 诚实字段 / yaml 状态 / 配音字幕 / 成片 4 块打印 `⏭ 跳过` |
| `tests/test_neike_chapters.js`、`tests/test_yaoli_chapters.js` | `#11 成片` 用 `node:test` 的 `skip` 跳过 |
| `tests/test_media_delivery.js` | 无 `D:/tcm-media` 时整门返回；无 `RELEASE_ROOT/bundle-index.json` 时 `#11` 跳过 |
| `scripts/build_video_ledger.js --check` | 打印 `SKIP: TCMAI_NO_MEDIA=1` 并 exit 0（不逐门比「台账 rendered ≠ 实测 0」） |
| `scripts/build_binglishengli_course_yaml.py`、`build_yaoli_course_yaml.py`、`build_neike_course_yaml.py` 的 `--check` | 打印 `SKIP course.yaml 校核` 并 exit 0（盘上没成片/幻灯片，按盘状态没法复核） |

⚠ `TCMAI_NO_MEDIA=1` 是**机器状态声明**，不是开关：它跳过的是「需要本机成片/配音」的断言；内容、结构、账本类断言照跑。

**另一类不入库的输入：OCR 原页缓存 `scratch/zgh_ocr/ocr/`**（《中医证候学》逐框 JSON，只在本机）。
缺它时相关门**显式打印 SKIP 并 exit 0**，不假装通过：
`zgh_ocr/parse_gl.py` / `parse_biblio.py` / `parse_appendix.py`（`--check`）、`verify_weihou_pages.py`（降为「只核产物自洽」）。

## 5. 常见问题

**`✗ node:sqlite 不可用（需要 Node ≥ 22.5）`** → Node 版本太低（22 < 22.5；Ubuntu 默认 20 更不行）。装 Node 22.x 最新版或 24。

**`ENOENT data/icd11/term-index/meta.json`** → 你跳过了第 2 步，回去跑 `icd11_client.js --ensure` + `icd11_terms.js`。

**`缺 standards/semtensor/descriptions/dsu-descriptions.json`** → 跑 `node scripts/build_dsu_descriptions.js`。

**`母本不存在：E:\textbooks\qhzy-*.xlsx`（或某张 `test_*_text` 红）** → 那是本机原始工作簿（不入库）的指纹门；干净检出上自动 `skip`。若你真有这些工作簿，把 `TEXTBOOKS_DIR` 指过去。

**`python: command not found`** → Windows 上装 Python 时勾了 PATH 才有 `python`；否则把 `python` 换成 `py` 或 `python3` 放 PATH 前。

**跑 check 到一半失败，怎么找断点？** `npm run check` 是 `&&` 链，断了就是第一条 `✗` —— 直接看上一条命令的 stderr。想分层跑可用 `package.json` 里 `*:check` 的单项命令（例：`npm run content:board:check`、`npm run knowledge:check`）。

**不想联网跑（CI 同款）** → `.github/workflows/curriculum.yml` 的 `full-tests` job 是标准答案：前置 5 步生成物（catalog / outputs_index / dashboard / site pages / site build）+ 第 2 步的派生数据 + `TCMAI_NO_MEDIA=1 node tests/run_all.js`。该 job 自 2026-12-21 起是**阻断门**（105 通过 · 0 失败，已去掉 `continue-on-error`）。

## 6. 目录速览

| 路径 | 是什么 |
|---|---|
| `departments/<院系>/<学科>/chapters/<章>/` | 课程章节（`docs/zh.md`、`quiz.json`、`code/main.js`、`outputs/`） |
| `textbooks/<院系>/<学科>/` | 教材正文（按学科） |
| `standards/` | 底本 / 单元层 / 证据 / 知识树 / 语义张量（`semtensor/`） |
| `platform/` | tcmP 视频平台（`courses/` 讲稿与幻灯片、`pipeline/` 六段管线、`release-bundle.json`） |
| `site/` | 静态站点生成物（`node site/build.js` 重出） |
| `scripts/` | 生成器 / 校验器（`*:check` 都在 `package.json`） |
| `tests/` | 106 个 `test_*.js`（`tests/run_all.js` 统一跑） |
| `dist/`、`data/` | 看板 / 目录（生成物，入库）；`data/icd11/` 与 `…/content.json` 等不入库 |

## 7. 想再省事的作弊码

```bash
# 只重生成「生成物」再校核（改了 data/standards 之后）
node scripts/build_catalog.js && node scripts/build_outputs_index.js && node scripts/build_dashboard.js && node site/pages.js && node site/build.js

# 跑某一道门
node tests/test_knowledge_tree.js
node --test tests/test_media_delivery.js

# 重建看板
node scripts/build_content_board.js --check

# 全量对账 media-v1 的 580 个发布附件（逐卷 size + sha256 digest；需要 .github-token）
node scripts/verify_dept_uploads.js --all
```

## 8. 给 coding agent 的入口（5 分钟正确开工）

| 入口 | 一句话 |
|---|---|
| [../AGENTS.md](../AGENTS.md) | 规范入口（标准名；同文详细版 [AGENT-ENTRY.md](AGENT-ENTRY.md)） |
| [../llms.txt](../llms.txt) | 机器可读发现索引 |
| `npm run agent:check` | 一条命令开工自检（运行时 / 入口文件 / 派生数据 / MCP 自检） |
| `npm run agent:evals` | 模型行为门（11 条用例，幻觉率上限 0，产物可加 `--trace`） |
| [../skills/README.md](../skills/README.md) | skill 包（Agent Skills 格式：`skills/tcmai-*`） |
| [../evals/README.md](../evals/README.md) | 行为门口径（对齐 07-zhineng 第 9/10/12 章）与 traces 格式 |
