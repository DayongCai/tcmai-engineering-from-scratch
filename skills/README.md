# skills/ —— tcmai 的 Agent Skills 包

给 coding agent 的 **skill 包**（[Agent Skills](https://agentskills.io) 格式：一个目录一本 `SKILL.md`，带 YAML frontmatter `name` / `description`）。
它和 `manuals/`（给人读的工程手册）、`docs/AGENT-ENTRY.md`（规范入口）是同一层的三件套：
手册讲「人怎么干」、skill 讲「agent 怎么干」，两者都指回同一组门（`npm run check` / `npm run agent:evals`）。

## 包内清单

| skill | 什么时候加载 | 一句话 |
|---|---|---|
| [tcmai-entry/SKILL.md](tcmai-entry/SKILL.md) | 任何在这个仓里动手的活 | 5 分钟开工、硬规则、改完怎么验 |
| [tcmai-mcp-query/SKILL.md](tcmai-mcp-query/SKILL.md) | 要查证候 / 方名 / 主诉分流 / 实践课手册时 | 挂上 `mcp/pocket-manual` 六件只读工具并正确判读 `{ok, source}` 回执 |
| [tcmai-evidence-gates/SKILL.md](tcmai-evidence-gates/SKILL.md) | 要写/改教材、讲义、引文、数值时 | 逐字引文、量值口径、生成物归属、行为门 `npm run agent:evals` |

## 安装

Agent Skills 的加载目录各家不同（例如 Claude Code 的 `~/.claude/skills/`、Hermes 的 `~/.hermes/skills/`）。
把本目录下的 `tcmai-*` 子目录整个复制过去即可；每个 skill 自包含，不互相依赖：

```bash
cp -r skills/tcmai-* <你的 agent skills 目录>/
```

## 维护约定

- 新增 skill 必须同时在 `scripts/agent_check.js` 的清单里登记（否则 `npm run agent:check` 会点名）。
- `SKILL.md` 里的路径链接必须真实存在（`npm run check` 的链接门会扫到本目录）。
