# 智能体入口（AGENT-ENTRY）—— 任何 coding agent 5 分钟正确开工

> 你是被派来改这个仓的 coding agent？按这个文件走，不要先翻全库。
> 本仓的正文自己写着「智能体是什么」（`departments/07-zhineng/10-llm-yu-zhongyi-zhinengti/chapters/10-llm10/docs/zh.md`：
> 观察→计划→调用→校验的四拍循环、接口即约束），这份入口就按那套本体写：先验证，再动手。
>
> **为什么文件名不是 `AGENTS.md`**：那个名字被本机工具的保护策略挡住（需要用户显式批准才能写）。
> 如果你用的 agent 只认 `AGENTS.md`，把本文件复制/链接成该名即可（或让维护者批一次写入）。

## 1. 五分钟开工

```bash
git clone https://github.com/DayongCai/tcmai-engineering-from-scratch.git
cd tcmai-engineering-from-scratch
python -m pip install -r requirements.txt          # 核心只有 openpyxl；Node ≥22.5 / Python ≥3.12
node scripts/icd11_client.js --ensure              # 派生数据（不入库）：ICD-11 快照
node scripts/icd11_terms.js                        # 术语索引（约 30 s）
node scripts/build_dsu_descriptions.js             # 证候描述
node scripts/import_materials.js --from-sources    # 13 份 content.json
npm run agent:check                                # 一键自检：环境 / 入口文件 / 派生数据 / MCP 自检
npm run check                                      # 117 步全量门（无本机媒体：TCMAI_NO_MEDIA=1 npm run check）
```

完整说明（含 `TCMAI_NO_MEDIA=1` 逐条行为、OCR 缓存缺失时哪些门会 SKIP）见 [QUICKSTART.md](QUICKSTART.md)。
不想 clone 就让模型先认路：根目录 [llms.txt](../llms.txt)。

**自检过不了怎么办**：`npm run agent:check` 会直接打印缺什么、跑哪条命令补。不要跳过它去硬跑 `npm run check`。

## 2. 硬规则（先看再动手，踩了返工最久）

| 规则 | 说明 / 依据 |
|---|---|
| **生成物不手改** | `dist/`、`textbooks/*/…` 里的生成 md、`site/*.html`、`standards/**` 里标注生成的 json 都是脚本产物；改生成器再重出，并用 `--check` 确认不漂移。改完源后按 [QUICKSTART.md](QUICKSTART.md) 第 7 节重出生成物 |
| **给教材补正文只走生成器槽位** | 见 [FORKING.md](../FORKING.md)（md 的 `--check` 会判漂移；`textbook-hand.json` 是允许的手写槽） |
| **不许编造** | 引文逐字比底本；没有的证候/方剂就回「未收录」（`evals/cases.json` 的拒答用例在守这条） |
| **量值不裸写** | 非引文行不写剂量/时点/数值；数值口径门会拦 |
| **媒体门跳过要显式** | 本机没有成片/配音 / OCR 原页缓存时，相关门打印 `SKIP` 并 exit 0——不许把「跳过」写成「通过」 |
| **提交走仓库流程** | 分支 → commit → push → PR（不要直接改 main）；PR 必须让 CI 全绿（`npm test 全量` 已是阻断门） |

## 3. 地图（只列你会用到的）

| 你要动的东西 | 去哪 |
|---|---|
| 课程章节（正文/习题/代码） | `departments/<院系>/<学科>/chapters/<章>/`（`docs/zh.md`、`quiz.json`、`code/main.js`） |
| 教材正文 | `textbooks/<院系>/<学科>/` —— 多数是生成物，见上面的生成器规则 |
| 底本 / 单元层 / 证候词典 / 语义张量 | `standards/` |
| 视频平台的讲稿与幻灯片 | `platform/courses/<院系>/<学科>/`（`course.yaml`、`narration/lesson.json`、`slides/`） |
| 生成器与门 | `scripts/`（`npm run check` 的 117 步都在 `package.json` 的 `check` 里） |
| 逐条测试 | `tests/`（`node tests/run_all.js`，106 个套件） |

## 4. 智能体同为一等公民（P0 六件 + P1 行为门）

| 入口 | 是什么 | 怎么用 |
|---|---|---|
| 本文件（`docs/AGENT-ENTRY.md`） | 规范入口（`AGENTS.md` 受保护未落地，见文件头说明） | 先读它 |
| [llms.txt](../llms.txt) | 机器可读发现索引（哪些文件最值得先读） | 模型/agent 抓取根路径 |
| [mcp/pocket-manual/README.md](../mcp/pocket-manual/README.md) | 带注解 MCP（六件只读工具：手册检索/整章/课图/证候/方名/主诉分流；每件带 `annotations`，返回 `{ok, source, ...}`） | `node mcp/pocket-manual/server.js`（stdio JSON-RPC） |
| [skills/README.md](../skills/README.md) | skill 包（Agent Skills 格式：`skills/*/SKILL.md`） | 复制 `skills/tcmai-*` 到你的 agent skills 目录 |
| `npm run agent:check` | 一条命令开工自检（脚本 `scripts/agent_check.js`） | 先跑它 |
| CI job「智能体入口与模型行为门」 | 守上面这些入口不被改坏 | 看 `.github/workflows/curriculum.yml` |
| [evals/README.md](../evals/README.md) | **模型行为门**：`evals/cases.json` 11 条用例 + `scripts/run_evals.js`（指标：passRate / hallucinationRate；产物：trace JSONL），口径逐条对齐 `07-zhineng` 第 9/10/12 章 | `npm run agent:evals` |

## 5. 做改动时的最小闭环

1. 改之前：`npm run agent:check`；定位到你要动的文件。
2. 改之后：跑对应单项门（`node tests/test_<x>.js` 或 `npm run <x>:check`），再跑 `npm run check`（117 步）。
3. 涉及智能体工具/规则：跑 `npm run agent:evals`（11 条行为用例，幻觉率上限 0）。
4. 交 PR；等 CI 全绿（11 个 job → 12 个 job，其中 `npm test 全量` 106 套件是阻断门）。
