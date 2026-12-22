# 口袋书 MCP（pocket-manual）

18 门实践课的手册（130 章，handbook-v2）、证候库（132 证）与方症索引（1,860 条）
本来是网页里的静态内容。这个服务把它们变成**能问的工具**：挂到任何支持 MCP 的客户端，
学生在科室里问一句，就得到章定位、清单、证—方对照，而不是翻目录。

零依赖，纯 stdio JSON-RPC。**只读**，不改任何数据；所有返回逐字取自仓内文件，不做推断。

## 六件工具

| 工具 | 作用 | 数据来源 |
|---|---|---|
| `manual_search` | 手册全文检索，返回章定位 + 片段（可按课程过滤） | `data/handbook/*.json` |
| `manual_chapter` | 取整章手册 H.1–H.7 | 同上 |
| `course_map` | 某门课的章清单（标注是否已有判断层） | 同上 |
| `zheng_lookup` | 证候 → 门类 / 常见病 / 常用方 / 所属课程章 | `standards/zhenghou/证候库.json` |
| `fang_lookup` | 方名 → 所主证候（1,860 条反查） | `standards/zhenghou-cidian/方症索引.json` |
| `symptom_triage` | 口语主诉 → 危象分流 + 别名归一 | `standards/zhenghou-cidian/口语别名.json` |

`symptom_triage` 的分工写死在数据里：**危象词只做安全分流，不参与辨证计分，宁可误报**。
命中「晕倒 / 不省人事 / 冷汗淋漓」这类词时，服务返回「先立即就医」，不给辨证结论。

## 带注解 + 回执契约（2026-12-22 起）

六件工具的 `tools/list` 都带 MCP `annotations`：`title` 中文名、`readOnlyHint: true`、`destructiveHint: false`、`idempotentHint: true`、`openWorldHint: false`——
客户端据此知道「这个服务只读、可幂等重试、不访问外网」，可以放心自动调用（《07-zhineng · 10-llm-yu-zhongyi-zhinengti》第 10 章「接口即约束」的做法）。

`tools/call` 的回执统一带状态码：

```jsonc
// 成功
{ "ok": true, "source": "standards/zhenghou/证候库.json", "hits": [ … ], "query": "气滞血瘀" }
// 失败（未收录 / 未找到 / 参数为空）—— 这就是拒答，不要换个近义名再试
{ "ok": false, "reason": "证候库未收「…」（共 132 证）", "hint": "检查参数是否来自仓内枚举…", "error": "证候库未收「…」（共 132 证）" }
```

原字段（`hits` / `total` / `error` …）全部保留，不破现有调用方。行为门（拒答 / 幂等 / 上限 / 安全分流 / 注解）的 11 条用例见 [evals/README.md](../../evals/README.md)，跑 `npm run agent:evals`。

## 挂载

```jsonc
// Claude Desktop / Cursor / Hermes 的 MCP 配置
{
  "mcpServers": {
    "pocket-manual": {
      "command": "node",
      "args": ["E:/tcmai-engineering-from-scratch/mcp/pocket-manual/server.js"]
    }
  }
}
```

## 自检与测试

```bash
node mcp/pocket-manual/server.js --selftest   # 6 件工具各打一次，全绿退出 0
node --test tests/test_pocket_manual.js        # 走真实 stdio 协议（initialize/tools/list/tools/call）
```

两个都接在 `npm run check` 里。自检跑不动，说明数据被改名或删了——这是数据层的门，不是服务层的门。

## 边界

- 不生成新的中医知识：没有的证候就回「未收录」，没有的方就回空，不猜。
- 不做诊断：`symptom_triage` 只给分流建议，`zheng_lookup` 只给库里的事实。
- 不含患者数据：全部来自公开教材与证候词典，无个人健康信息。
