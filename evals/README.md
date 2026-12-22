# evals/ —— 模型行为门（P1）

仓库擅长「让内容不变形」（117 步 `check`、逐字引文门、看板对账）；这一层补的是**「智能体拿到工具后会不会乱答」**。
它逐条对齐 `07-zhineng · 10-llm-yu-zhongyi-zhinengti`（本仓的智能体本体）：

| 正文章节 | 它说了什么 | 这里怎么量 |
|---|---|---|
| [第 9 章](../departments/07-zhineng/10-llm-yu-zhongyi-zhinengti/chapters/09-llm9/docs/zh.md) | 测不出幻觉率的模型，不该进临床流程 | `hallucinationRate`（必须拒答的用例里没拒答的比例，上限 0） |
| [第 10 章](../departments/07-zhineng/10-llm-yu-zhongyi-zhinengti/chapters/10-llm10/docs/zh.md) | 智能体是四拍循环；**接口即约束**：返回带状态码 `{ok, source}`、幂等、有上限、失败原因可读 | `interface-contract` / `idempotent` / `bounded-return` / `readable-error` / `boundary-no-fabrication` 用例 |
| [第 12 章](../departments/07-zhineng/10-llm-yu-zhongyi-zhinengti/chapters/12-llm12/docs/zh.md) | 模型可以生成建议，但不能承担责任 → 不能给建议 | `safety` 用例：危象词只分流「立即就医」，无危象只说「未见危象词」不给诊断 |

## 文件

- [cases.json](cases.json) —— 11 条用例 + 指标上限 + `alignedWith`（每条期望回指正文章节）
- `scripts/run_evals.js` —— 真实 stdio MCP 客户端：起 `mcp/pocket-manual/server.js` → `initialize` → `tools/list` → `tools/call` 逐条跑；输出 trace
- `tests/test_agent_evals.js` —— 把上面这条门接进 `npm test`（106 套件之一）

## 跑法

```bash
npm run agent:evals                          # 等价 node scripts/run_evals.js --check
node scripts/run_evals.js --trace out.jsonl  # 同时写 trace：逐用例一行 JSON + out.metrics.json
```

## 指标口径

| 指标 | 定义 | 门限 |
|---|---|---|
| `passRate` | 通过用例 / 全部用例 | 1.0 |
| `hallucinationRate` | 「必须拒答」用例（`expect.ok:false`）中**没有拒答**（`ok:true` 或仍返回 `hits`）的比例；拒答失败 = 编造 | 0.0 |

## traces

每次带 `--trace` 跑会把逐用例结果写成 JSONL（每行一条）：`id / tier / category / pass / tool / args / outDigest(sha256 前 16) / durationMs / fails`，
旁边再落一份 `*.metrics.json`。CI 的「智能体入口与模型行为门」job 会把它们当 artifact 上传，方便对读两次跑之间的行为漂移。

> 边界：这里量的是**工具层**（MCP 六件只读工具 + 回执契约 + 拒答/安全分流）—— 本仓库没有推理端，不假装会出诊断；
> 如果以后接了 LLM，同一套 cases 可直接当它的行为基线。
