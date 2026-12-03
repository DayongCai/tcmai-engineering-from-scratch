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
