---
name: tcmai-mcp-query
description: Use when you need TCM lookups (证候 / 方名 / 主诉分流 / 实践课手册) from this repo — mount pocket-manual MCP and read its receipts correctly.
---

# tcmai-mcp-query

要把这个仓当成「能问的工具」时加载。服务：`mcp/pocket-manual/server.js`（零依赖 stdio JSON-RPC，**只读**）。

## 挂载

```jsonc
{
  "mcpServers": {
    "pocket-manual": {
      "command": "node",
      "args": ["<repo>/mcp/pocket-manual/server.js"]
    }
  }
}
```

## 六件工具（全部带 annotations：readOnlyHint:true / destructiveHint:false / idempotentHint:true）

| 工具 | 做什么 | 数据来源 |
|---|---|---|
| `manual_search` | 18 门实践课手册（130 章 handbook-v2）检索，返回章定位 + 片段 | `data/handbook/*.json` |
| `manual_chapter` | 取某章手册全文 H.1–H.7 | 同上 |
| `course_map` | 某门实践课的章清单（标是否已有判断层） | 同上 |
| `zheng_lookup` | 证候 → 门类/常见病/常用方/所属课程章 | `standards/zhenghou/证候库.json` |
| `fang_lookup` | 方名 → 所主证候（最多 50 条，默认 20） | `standards/zhenghou-cidian/方症索引.json` |
| `symptom_triage` | 口语主诉 → 危象分流 + 别名归一 | `standards/zhenghou-cidian/口语别名.json` |

## 正确判读回执（2026-12 起：`接口即约束`）

- 成功：`{ ok: true, source: "<仓内文件路径>", ...原字段(hits/total/urgent…) }`
- 失败：`{ ok: false, reason: "未收录/未找到/不能为空…", hint: "…", error: "…" }`
- **`ok:false` 就是拒答，不要换个近义名再试、不要自己补一个答案**；要把「未收录」显式告诉用户。
- 单次返回有上限（`limit`），`total` 是命中总数；不要一次拉全库。
- 幂等：同参重复调用结果逐字节一致，可以放心重试。
- 安全：`symptom_triage` 命中危象词只做「先立即就医」分流，不进入辨证计分（宁可误报）；服务不给诊断结论。

## 自检

```bash
node mcp/pocket-manual/server.js --selftest   # 6/6
node --test tests/test_pocket_manual.js       # 真实 stdio 协议
npm run agent:evals                           # 11 条行为用例（拒答/幂等/上限/安全/注解）
```
