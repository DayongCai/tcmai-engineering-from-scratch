# 贡献手册

> 贡献者与 AI agent 的操作手册。动这个仓库之前先读它。
> （本文件即本仓库的 agent 操作规范；仓库内不另设 AGENTS.md。）

这个仓库是**课程**，不是 SaaS。学科与章节本身就是产品。下面每一条规则，都是为了让
**187 门学科（含选修 17）、2037 个章节**在多年协作之后仍然保持一致。

---

## 哲学

**从零起步，生长壮老已，终成医圣。**

每一门学科，都从经典原文出发，一路推到可运行的系统。先用手写代码把中医概念的数学形式
实现一遍，再调用成熟库跑同一件事，让框架不再是黑箱。**BUILD IT / USE IT** 双段是脊柱。
每一章都留下一个可复用产出物：Prompt、Skill、Agent、MCP 服务，或一个临床工具。

两条交付轨道：

| 轨道 | 代号 | 目录 | 产物 |
|------|------|------|------|
| 网络视频教育平台 | **[tcmP]** | `site/` + `platform/` | 静态课程站、章节视频、交互式实验台 |
| 学科编写教材 | **[textbooks]** | `textbooks/` | 每章 ≈6000 字教材稿，汇成 PDF/EPUB 分卷 |

---

## 仓库布局

```text
curriculum.json            # 单一事实来源：课程树（院系/学科/章节/学时）
ROADMAP.md                 # 生成物：三层状态追踪（勿手工编辑）
dist/                      # 生成物落点（勿手工编辑；见 dist/README.md）
  catalog.json             #   全量课程表 + 进度
  dashboard.html           #   工程看板
  textbook-board.html      #   教材看板
  content-board.html       #   专业内容看板
  kt-history.html          #   知识树断代史
CONTRIBUTING.md            # 本文件
departments/
  NN-dept-slug/
    README.md              # 生成物：院系索引
    MM-subject-slug/
      README.md            # 生成物：学科大纲
      meta.json            # 生成物：机器可读元数据
      chapters.json        # 脚手架维护：章节索引
      chapters/
        NN-chapter-slug/
          docs/zh.md       # 章节讲解（正本）
          code/            # 实现 + 测试
          quiz.json        # 恰好 6 题
          exercises.md     # 练习
          outputs/         # 可复用产出物
learning-paths/*.json      # 学分路径
glossary/                  # 中医术语 + AI 术语 + 对照
templates/                 # 学科模板 / 章节模板 / quiz schema
scripts/                   # Node 工具链
site/                      # [tcmP] 静态站点
platform/                  # [tcmP] 课程与视频生产
textbooks/                 # [textbooks] 教材与出版流水线
tests/                     # CI 门控 + 人机闭环审核
sources/                   # 外部原件（xlsx/ppt/pdf；文件名保持来源原样，见硬规则 6）
standards/                 # 底本层：units.json / 典籍全文 / ICD-11 快照说明
data/                      # 数据台账（toc / 链 / 视频清单等，多为生成物）
assets/                    # 横幅、知识树、图片
docs/                      # 项目级文档（口径、开源与署名等）
outputs/                   # 生成物：全库产出物索引三件
  index.json               #   机器可读索引（站点与看板直接引用此路径）
  index.html               #   自包含浏览页
  README.md                #   人读索引
.github/workflows/curriculum.yml
```

### 本机目录（磁盘上有、从不入库）

| 名字 | 是什么 | 谁能删 |
| --- | --- | --- |
| `node_modules/` | npm 依赖（本仓脚本不用第三方包，只有站点工具会装） | 可删，`npm i` 重装 |
| `.cache/` | `external_batch` 的运行时租约 | 可删 |
| `.refcache/` | 上游参考仓库的浅克隆（1.4 MB，`PORTING.md` 新鲜度比对用） | 可删，下次自动重建 |
| `scratch/` | 本机草稿与 **`zgh_ocr/` 数据落点**（`scripts/zgh_ocr/*` 默认路径） | 除 `zgh_ocr/` 外可清；清前先看 `scratch/zgh_ocr/README.md` |
| `.github-token` | 本地发布令牌 | 可删，但发布脚本要用 |

**新的一次性文件不要往仓库里写**：放仓库外的归档目录（本次清理的归档在
`E:\tcmai-archive\2026-11-30-root-cleanup\`，含清单与搬回方法）。

---

## 硬规则

1. **一次提交只动一个章节目录。** 一个 10 章的 PR 就是 10 个 commit。
2. **Conventional commit 主题行 ≤72 字符**：`feat(dept-NN/subject-MM): <slug>`。正文解释"为什么"，不解释"是什么"。
3. **图只用 Mermaid 或 SVG。** 禁止 ASCII / Unicode 制表符画框图。
4. **每个围栏代码块必须有语言标签。** 用 `text`、`json`、`javascript`、`python`、`bash`、`console`、`mermaid`、`yaml`。
5. **根目录卫生门（`node scripts/check_root_hygiene.js`，CI 与 `npm run check` 都会跑）。**
   - 根目录只允许登记过的名字（名单在脚本的 `ALLOW` 里）；新增要入库的文件，先在 `ALLOW` 登记、再在本节写清用途。
   - 根目录任何名字**不得含空格、括号、方括号、中点「·」**——这是 `node -e "…" > 文件` 引号断裂的特征。
     历史事故：`(t.match(re)`、`c[x.title]`、`console.log(w+ +(t.match(new` 三个 0 字节文件被 git 跟踪了很久。
   - 根目录不许放 `*.log` / `*.mp4` / `*.mp3` / `*.png` 等派生物：成片走 release，日志与帧都不入库。
   - 临时文件**写到仓库外**（`E:\tcmai-archive\<日期>-<用途>\`），不要用 `_tmp_xxx/`、`.tmp_xxx/`。
     这两个前缀与 `scratch/`、`tmp/` 虽然都被忽略，但根目录多一个目录就多一份"这是什么"的困惑。
   - 这道门还查两件容易漏的事：① `.gitignore` 里 12 条受保护规则是否仍在（删一行会静默放开临时文件）；
     ② 有没有「已被忽略却仍被跟踪」的文件 —— 那是 `git add -f` 的痕迹，也是临时文件真的溜进 main 的唯一现实路径。
6. **文件命名一律英文小写 + 连字符**：`NN-chapter-slug`（`NN` 两位数字、`slug` 全小写连字符，如 `03-zang-fu-bian-zheng`）。
   章节内容用中文写在 `docs/zh.md` 里，**文件名不出现中文**（唯一的例外是根目录的 `补源约定.md`，已登记）。
   脚本用 `动作_对象.js|py`（`build_catalog.js`、`check_root_hygiene.js`、`sync_course_yaml_media.py`），测试用 `test_<主题>.js`。
   - **允许字符**：`a-z` `0-9` `-` `_` `.`（点只用于扩展名）。**禁止**大写、空格、半角括号/方括号/花括号、中点「·」、中文。
     例外只有两处：根目录 `补源约定.md`（已登记），以及 `sources/**` 下的外部原件
     （`qhzy-黄帝内经(通读注释版).xlsx` 这类文件名必须保持来源原样，改了就与出处 sha256 对不上）。
   - **目录层级**：`departments/NN-dept-slug/MM-subject-slug/chapters/NN-chapter-slug/`，编号两位起、按序不跳号。
   - **章节内固定名**：`docs/zh.md`、`quiz.json`、`exercises.md`、`code/main.js`、`code/main.test.js`、`outputs/prompt-<base>.md`、`outputs/skill-<base>.md`。
   - **这条规则目前靠 review，不设自动门**，原因写在判据里：`sources/**` 是外部原件（必须保持来源原样），
     `standards/materials/**` 与人读交付物里存在 `零基础学 AI.md`、`黄帝内经全文（素问81篇 · 灵枢81篇）.md`
     这类**名字带空格和全角括号才算对**的标题；一旦做成硬门，误报会逼人改掉真名。
     自动门只管一件事：**事故特征名**（半角括号/方括号/花括号、`=>`、`.match(` 等），见硬规则 5。
7. **中医概念必须可回指。** 任何形式化定义都要能指回经典原文、国家标准或权威教材的明确出处。禁止凭印象编造条文。
8. **临床边界必须显式声明。** 任何涉及诊疗的内容，都要写出「本内容不构成临床建议」以及失效场景。
9. **依赖白名单**（见下）。标准库优先。
10. **不提交生成物**：`dist/**`（`catalog.json` 与四份看板）、`outputs/**`（产出物索引三件）、
    `ROADMAP.md`、`departments/**/README.md`、`departments/**/meta.json`、`data/*.json`（台账）
    都由脚本生成、CI 在 main 上重建。
    生成物只由脚本写，人不手改 —— 手改会在下一次 `--check` 判红，因为判据是「重算结果 vs 磁盘」。
    - `outputs/` 为什么不在 `dist/`：站点与看板直接引用 `outputs/index.json` 这个路径，
      挪进 `dist/` 要同步改站点、看板与三份脚本的引用；它同样是生成物，只是路径被历史引用了。
      门禁对 `outputs/` 的约束与 `dist/` 一样：只许出现登记过的文件（`scripts/check_root_hygiene.js` 的 `OUTPUTS_ALLOW`）。
11. **改了正文，就要重钉章节测试的体量数字**：每章 `code/main.test.js` 里钉着「正文 N 汉字 / M 段 / K 节」，
    这是故意的（正文改了就该报红）。全局性改动（加小节、改抬头、去名）会让 2000 多章同时变红 ——
    跑 `npm run repin:chapters`（= `node scripts/repin_chapter_tests.js --fix`），它会**现算**新值并只改体量类断言：
    - 改：汉字数 / 段数 / 节数 / 平均段长 / 实质段 / 表格行列数
    - **不改**：引文接地条数、算术量、quiz 题数与选项分布 —— 那些属于内容判据，变了必须人看
    跑完必须 `git diff` 复核（应当只有体量数字在动），再提交。
12. **有几样东西看起来该忽略，但故意不忽略** —— 每一件都有「忽略会坏掉什么」：

    | 路径 | 为什么不忽略 | 谁保证它不跑偏 |
    | --- | --- | --- |
    | `site/data.js` | `site/index.html` 直接 `<script src="data.js">`，站点**没有构建步骤**（GitHub Pages 直接吐 `site/`）。忽略它等于把线上站点打空 | CI 的 `site-artifacts` job 重跑 `site/build.js` 后比对；手改判红 |
    | `sources/**` 的外部原件 | 文件名必须保持来源原样（`qhzy-黄帝内经(通读注释版).xlsx`），改一个字符就与出处 sha256 对不上 | `source-map.json` 里的指纹 |
    | `standards/**/{units,底本}.json` | 底本层保留原著署名，是「逐字可查」的证据本身 | `scripts/check_anon_names.js` 的反向守卫 |
    | `dist/**`、`outputs/**` | 人要双击打开看，CI 重建后提交 | `check_root_hygiene.js` 的白名单 + 各脚本的 `--check` |

    真要忽略其中任何一个，先回答「线上/证据/可复现哪一样会坏」，再改本节与对应脚本。

---

## 依赖白名单

| 语言 | 允许 |
|------|------|
| JavaScript / Node 20+ | 仅标准库（`node:*`）；生成物脚本不加第三方依赖 |
| Python 3.10+ | `numpy`, `scikit-learn`, `matplotlib`, `networkx`, `pytest`，其余标准库 |
| 深度学习（可选） | `torch` —— 仅在 USE IT 段落出现，且必须有纯 numpy / 纯 JS 回退 |

如果某个方案需要白名单之外的东西，跳过它，理由写「为教学清晰起见，保持标准库优先」。

---

## 章节契约

### `docs/zh.md` 必需段落

```markdown
# 第 N 章 · <标题>

> **MOTTO:** <一句经典原文或核心箴言>
>
> **PROBLEM:** <一句话点明学习者的痛点>
>
> **双根因定位:** 环境逼迫("<具体场景压力>") + 知识积累(<知识点A> × <知识点B> = <涌现能力>)

## 课程信息        ← 表格：学科/院系/章序号/阶段/产出类型/预估时长
## 课程结构        ← MOTTO → PROBLEM → CONCEPT → BUILD IT → USE IT → SHIP IT
## 学习目标        ← 4–6 条，动词开头
## 核心概念        ← 中医 / AI / 对应关系表 / mermaid 图
## BUILD IT        ← 从零实现（白名单依赖，中文注释）
## USE IT          ← 成熟库验证同一结论
## SHIP IT         ← 产出物链接
## 验证            ← 可复制的命令 + 预期输出
## 练习            ← 指向 exercises.md
## 进阶思考        ← 3 条迁移性问题
```

审计脚本硬性检查 `MOTTO`、`PROBLEM`、`环境逼迫`、`知识积累` 四个关键词存在。

### `quiz.json` schema

```json
{
  "lesson": "<章节目录名>",
  "title": "<章节标题>",
  "subject": "<学科目录名>",
  "questions": [
    {"stage": "pre",   "question": "...", "options": ["a","b","c","d"], "correct": 0, "explanation": ""},
    {"stage": "check", "question": "...", "options": ["a","b","c","d"], "correct": 1, "explanation": ""},
    {"stage": "check", "question": "...", "options": ["a","b","c","d"], "correct": 2, "explanation": ""},
    {"stage": "check", "question": "...", "options": ["a","b","c","d"], "correct": 3, "explanation": ""},
    {"stage": "post",  "question": "...", "options": ["a","b","c","d"], "correct": 0, "explanation": ""},
    {"stage": "post",  "question": "...", "options": ["a","b","c","d"], "correct": 1, "explanation": ""}
  ]
}
```

**恰好 6 题：1 pre + 3 check + 2 post。** `correct` 从 0 开始计数，必须是 0..3 的整数。
`options` 必须恰好 4 项。站点渲染器只认这个形状，旧的 `q/choices/answer` 写法会静默崩溃。

### `code/`

- 在语言的规范命令下端到端跑通，退出码 0。
- **自终止 demo**。不许无限读 stdin，不许在缺少 API key 时挂住。
- 头部 4–6 行注释，引用本章 `docs/zh.md` 路径、以及用到的经典出处或规范编号。
- `code/main.test.js` 或 `code/tests/` 至少 5 个确定性测试。
- 输出必须包含本章的核心结论，让学习者能肉眼确认。

### `outputs/`

**必须恰好两个文件**（`scripts/audit_curriculum.js` 的 L2 层强制校验，不是「目录存在」就算过）：

| 文件 | 要求 |
|---|---|
| `prompt-<base>.md` | 有 H1、有 `## 用途` 段、正文 ≥ 300 字 |
| `skill-<base>.md` | YAML frontmatter 含 `name` / `description` / `version`；`name` 必须等于 `<base>` |

其中 `<base>` = 章目录名去掉 `NN-` 前缀（章 `01-yin-yang-er-fenlei` → `prompt-yin-yang-er-fenlei.md`）。

产出物是**能被直接拿去用**的东西，不是本章代码的抄本。
这两件产物正是「工程化」与「讲课」的分界 —— 一个空的 `outputs/` 目录会让
「每章都产出提示词与技能」这句话变成假话，所以它必须是硬门。

（`agent-<base>.md` / `mcp-<base>.md` 是允许的额外产物，但不替代上面两件。）

---

## 元组字段说明（`curriculum.json`）

`subjectTuple` 定义了紧凑数组的字段顺序，改动它必须同步 `scripts/lib.js` 的 `expand()`：

| 字段 | 含义 | 取值 |
|------|------|------|
| `slug` | 学科目录名 | `NN-english-name`，全小写连字符 |
| `title` | 中文名 | 与院校培养方案一致 |
| `en` | 英文名 | |
| `type` | 类型 | `Core` / `Build` / `Reference` / `Clinic` |
| `semester` | 建议学期 | `1..10` |
| `hours` | 学时 | 正整数 |
| `chapters` | 章节目标数 | 正整数 |
| `bridge` | 中医 → AI 桥梁 | 「中医概念→方法 / …」 |
| `elective` | 选修标记（第 9 位） | `true` = 选修；不占院系必修规模基准 |
| `prereq` | 先修学科（第 10 位） | slug 数组；裸 slug = 同院系，含 `dept/` = 跨院系；**先修学期必须严格早于本课** |

`prereq` 的三条硬规则由 `scripts/audit_curriculum.js` L0 把关（引用不存在的课 / 前置排在本课之后 / 成环），
排课顺序由 `scripts/build_textbook_board.js` 按先修链深度生成。
**`prereq` 为空不是默认值，而是一个需要裁定的状态**：真根课必须登记到 `data/prereq-roots.json` 并写清「前置在哪个体系里」，
未登记的空值会被审计报成漏声明。改边有两种做法：直接改 `curriculum.json` 的元组，或改 `scripts/migrate_prereq.js` 的表后重跑（幂等，`--dry` 只校验）。

---

## 每个 PR 的本地校验

```bash
node scripts/build_catalog.js
node scripts/build_roadmap.js
node scripts/build_doc_indexes.js
node scripts/audit_curriculum.js          # 阻断
node scripts/check_readme_counts.js       # 咨询性；main 上自愈
node tests/run_all.js

# 对你动过的每一个章节：
node departments/NN-<dept>/MM-<subject>/chapters/NN-<slug>/code/main.js
node --test departments/NN-<dept>/MM-<subject>/chapters/NN-<slug>/code/
```

CI 门（`.github/workflows/curriculum.yml`）：

| Job | 触发 | 行为 |
|-----|------|------|
| `hygiene` | push + PR | 根目录 + `dist/` 整洁度（`check_root_hygiene.js`）。**阻断**，秒级出结果。 |
| `audit` | push + PR | `audit_curriculum.js` + 契约/术语/内容复核测试。**阻断**。 |
| `chapters` | push + PR | 逐章跑 `main.js` 与单元测试（`test_chapter_code.js`）。**阻断**。 |
| `site-artifacts` | push + PR | 构建站点并校验生成物形状。**阻断**。 |
| `zhenghou` | push + PR | 证候辞典四层（数据 → 编码器 → 接口 → 百姓页）。**阻断**。 |
| `textbooks` | push + PR | 教材汇总与事实校核。**阻断**。 |
| `video-pipeline` | push + PR | 讲稿/幻灯片/免责声明卡（不含成片）。**阻断**。 |
| `video-render` | push + PR | 画面帧与静音成片。**非阻断**（未在真实 runner 上验证过，见 workflow 注释）。 |
| `counts-drift` | PR | 仅提示；main 合并时自愈 |
| `rebuild-artifacts`（仅 main） | push to main | 重建 `dist/` / ROADMAP / 院系索引 / 站点数据，自改 README 计数块并提交 |

### main 分支保护（GitHub Ruleset `28364688`）

规则集 `main：CI 必需检查（整洁度 + 站点 + 证候 + 教材 + 讲稿）` 已生效，作用于默认分支：

| 规则 | 效果 |
|---|---|
| `required_status_checks` | 合并 PR 前必须通过：`仓库整洁度（根目录 + dist/）`、`tcmP 站点构建与生成物校验`、`证候辞典：数据 / 编码器 / 接口 / 百姓页`、`textbooks 教材汇总与事实校核`、`tcmP 讲稿与幻灯片（不含成片）` |
| `deletion` | 禁止删除 `main` |
| `non_fast_forward` | 禁止强推 / 重写历史 |
| bypass | 仓库管理员（`DayongCai`）可直推 —— 保留一条应急通道，日常仍建议走 PR |

检查当前状态：

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  https://api.github.com/repos/DayongCai/tcmai-engineering-from-scratch/rules/branches/main
```

**为什么暂未开「必须走 PR」**：CI 的 `rebuild-artifacts` 用 `GITHUB_TOKEN` 直推生成物，
`pull_request` 规则会把这种推送挡下；而 user 仓库的 ruleset **不允许把 GitHub Actions 加进 bypass**
（API 实测 422：`Actor GitHub Actions integration must be part of the ruleset source or owner organization`）。
要打开它，先二选一：

1. 把一个具有 `contents: write` 的 PAT 存成仓库 secret，`rebuild-artifacts` 的 `checkout.token` 换成它；
2. 或把 `rebuild-artifacts` 改成「开一个 PR，由人一键合并」。

任一条做完后，用同一条 PATCH 把 `pull_request` 规则加进 ruleset（`required_approving_review_count: 0`，
即不需要人工批准，但要过 CI）：

```bash
curl -s -X PATCH -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" \
  https://api.github.com/repos/DayongCai/tcmai-engineering-from-scratch/rulesets/28364688 \
  -d '{"rules":[{"type":"pull_request","parameters":{"required_approving_review_count":0,"dismiss_stale_reviews_on_push":false,"require_code_owner_review":false,"require_last_push_approval":false,"required_review_thread_resolution":false}}]}'
```

> 现状提醒：`main` 上 `audit`（内容复核 3 条）与 `chapters`（逐章代码）目前是红的，
> 所以这两条**没有**放进必需检查 —— 把一条长期红的门设成必需，等于把 PR 永久锁死。
> 修绿之后再把它们的 job 名加进 `required_status_checks` 即可。

---

## 自动化边界

**CI 自动处理 —— 你的 PR 不要碰：**

| 表面 | 触发时机 |
|------|---------|
| `dist/catalog.json` 与 `dist/*.html` | 每次 CI job（`rebuild-artifacts` 在 main 上提交） |
| `ROADMAP.md` | push 到 main |
| `departments/**/README.md` | push 到 main |
| `departments/**/meta.json` | push 到 main |
| `site/data.js` | push 到 main |

**共享工具（不要在仓库里另写副本）：**

| 文件 | 来源 | 说明 |
|------|------|------|
| `scripts/dom-shim.js` | skill `curriculum-repo-engineering` | 客户端渲染页面的测试夹具。两份副本必然漂移，漂移的夹具会给出虚假信心 |

改动 `scripts/dom-shim.js` 时，必须在真实构建上重跑一次渲染测试并记录结果 ——
这份 shim 本身没有自动测试，改坏了没人会发现。

**你来处理：**

| 表面 | 时机 |
|------|------|
| `curriculum.json` | 新增 / 调整学科时 |
| 章节目录内容 | 写每一章时 |
| `glossary/*.md` | 引入被两章以上共用的术语时 |
| `learning-paths/*.json` | 新增学分路径时 |

---

## 新增一个章节

```bash
# 1. 脚手架（保证契约形状正确）
node scripts/scaffold_chapter.js 01-zhongyi/01-zhongyi-jichu-lilun 04-jing-qi-xue-ye "精气血津液 → 状态向量"

# 2. 填 docs/zh.md：MOTTO / PROBLEM / 双根因 / CONCEPT / BUILD IT / USE IT / SHIP IT
# 3. 写 code/main.js 与 code/main.test.js（≥5 个测试）
# 4. 写 quiz.json（1 pre + 3 check + 2 post）
# 5. 写 outputs/ 产出物
# 6. 校验
node scripts/audit_curriculum.js

# 7. 原子提交
git add departments/01-zhongyi/01-zhongyi-jichu-lilun/chapters/04-jing-qi-xue-ye
git commit -m "feat(dept-01/subject-01): add 04-jing-qi-xue-ye"
```

## 新增一个学科

`curriculum.json` 是唯一入口。先在里面加一行元组，再：

```bash
node scripts/scaffold_subject.js 01-zhongyi/16-<new-slug>
node scripts/build_catalog.js && node scripts/build_doc_indexes.js
node scripts/audit_curriculum.js
```

**注意计数不变量**：`domain.scale.departments` 与 `departments.length` 必须相等；
`domain.scale.subjects` 与展开后的学科总数必须相等。加学科就必须同步改这两个数字，
否则 L0 审计直接失败。

---

## 与 AI agent 协作

- agent 可以脚手架、填模板、跑审计、生成站点的数据层。
- agent **不可以**编造经典条文、编造临床结论、或伪造跑通的测试输出。
- 任何"我跑通了"的声明，必须附上真实命令与真实输出。
- 涉及中医语义的判断（证候归属、方剂配伍、经典出处），必须由具备中医药背景的人复核。

---

## 与上游的差异记录

| 上游 | 本仓库继承 | 本仓库改造 |
|------|-----------|-----------|
| `ai-engineering-from-scratch` | phase→lesson 结构、章节契约、静态站点 + CI 重建、learning-paths、glossary、Build It / Use It | 领域从 AI → 中医药；进度轴从 20 个线性 phase → 8 院系 × 10 学期；新增教材轨道 |
| `医圣成长/tcm-textbooks` | 双根因共振模型、七段章节骨架、生长壮老已五阶段、中医↔AI 桥梁表 | 22 课 → 120 学科 × 1086 章节；新增视频平台与教材出版两条交付线 |

---

最后审阅：2026-10-12。
