---
name: tcmai-entry
description: Use when working inside the tcmai-engineering-from-scratch repo — 5-minute start, hard rules, how to verify before finishing.
---

# tcmai-entry

在 `tcmai-engineering-from-scratch` 仓库里做任何改动前加载本 skill。

## 5 分钟开工

1. 读规范入口：`docs/AGENT-ENTRY.md`（硬规则 + 地图）；环境与 `TCMAI_NO_MEDIA=1` 详见 `docs/QUICKSTART.md`。
2. 跑自检：`npm run agent:check` —— 缺派生数据它会直接给出要跑的 4 条命令（icd11_client `--ensure` / icd11_terms / build_dsu_descriptions / import_materials `--from-sources`）。
3. （可选）把仓内工具挂给 agent：`mcp/pocket-manual/server.js`（只读六件工具，带 annotations）；见 `mcp/pocket-manual/README.md`。

## 硬规则（踩了返工最久）

- **生成物不手改**：`dist/`、`site/*.html`、`textbooks/**` 的生成 md、`standards/**` 的生成 json 都是脚本产物；改生成器再重出，并 `--check` 不漂移。
- **教材正文只走生成器槽位**：`FORKING.md` 的口径（`textbook-hand.json` 是允许的手写槽）。
- **不编造**：引文逐字比底本；未收录就回「未收录」；非引文行不写剂量/数值。
- **跳过要显式**：无本机媒体 / 无 OCR 原页缓存时门会打印 `SKIP` 并 exit 0，不许当「通过」。
- **提交走**：分支 → commit → push → PR；CI 11→12 个 job 全绿才可合（`npm test 全量` 106 套件为阻断门）。

## 改完怎么验

```bash
node tests/test_<对应套件>.js        # 单项
npm run check                        # 117 步全量门（无媒体：TCMAI_NO_MEDIA=1 npm run check）
npm run agent:evals                  # 涉及智能体工具/规则时：11 条行为用例，幻觉率上限 0
```

## 地图

- 课程章节：`departments/<院系>/<学科>/chapters/<章>/`（`docs/zh.md`、`quiz.json`、`code/main.js`）
- 教材：`textbooks/<院系>/<学科>/`（多为生成物）
- 底本 / 证候词典 / 语义张量：`standards/`
- 视频平台：`platform/courses/<院系>/<学科>/`（`course.yaml`、`narration/lesson.json`、`slides/`）
- 门与生成器：`scripts/`；测试：`tests/`（`node tests/run_all.js`）
