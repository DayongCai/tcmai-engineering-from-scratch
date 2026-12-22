---
name: tcmai-evidence-gates
description: Use when writing or editing textbooks, lectures, citations or numeric values in this repo — verbatim citation, value caliber, generator ownership, and the model-behavior gate.
---

# tcmai-evidence-gates

改教材/讲义/引文/数值前加载；这个仓的门很密，先对口径再动笔。

## 四条证据口径

1. **引文逐字比底本**：行里的「…」（≥12 字）必须在底本里逐字命中；去名说明放引号外（引号内只留原文）。
2. **量值不裸写**：非引文行不写剂量 / 时点 / 数值；数值口径门（B 支）会拦。
3. **不许编造**：没有的证候/方剂/条号就写「未收录/未登记」，不补近义名。`evals/cases.json` 的 `boundary-no-fabrication` 用例在守这条；幻觉率上限 0。
4. **出处可回查**：`教材·第N章·N.M` / `外源·笈成·<书名> 第N条` 等 locator 必须指得回底本；单元层落位进 `units.json` 的口径。

## 生成物归属（改了正文要重出）

- 教材 md 多数是**生成物**：不要手改；改生成器（`scripts/build_*textbook*.py|js`）再重出，`--check` 不漂移。手写槽只有 `standards/<subject>/textbook-hand.json`（`FORKING.md` 登记）。
- 改完源后重出生成物：`node scripts/build_catalog.js && node scripts/build_outputs_index.js && node scripts/build_dashboard.js && node site/pages.js && node site/build.js`
- 本机无媒体 / 无 OCR 缓存时：相应门打印 `SKIP`（`TCMAI_NO_MEDIA=1 npm run check`），不是通过。

## 模型行为门（P1）

`npm run agent:evals` → 跑 `scripts/run_evals.js --check`：11 条用例（接口注解 / 成功路径 / 拒答 / 幂等 / 上限 / 安全分流 / 可读错误），指标 passRate 与 hallucinationRate（拒答失败=编造，上限 0）。口径对齐 `07-zhineng · 10-llm-yu-zhongyi-zhinengti` 第 9 章（测不出幻觉率不该进临床）、第 10 章（接口即约束）、第 12 章（不能给建议）。

## 收尾查单

```bash
npm run agent:check
npm run agent:evals
npm run check            # 117 步
```
