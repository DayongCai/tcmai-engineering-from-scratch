# `dist/` —— 生成物落点（全部可重建，禁止手改）

这个目录只放**由脚本生成、随源自动重建**的产物。它们是给人看的，不是源：
改它们不会改变仓库的事实，下一次重建就把改动冲掉。

| 文件 | 生成脚本 | 内容 | 重建命令 |
|---|---|---|---|
| `catalog.json` | `scripts/build_catalog.js` | 全量课程表 + 进度（机器可读，站点的上游） | `npm run catalog` |
| `dashboard.html` | `scripts/build_dashboard.js` | 工程看板：套件 / 门禁 / 工作流 / 内容分布 | `npm run dashboard` |
| `content-board.html` | `scripts/build_content_board.js` | 专业内容完整性看板（中医药七层内容与缺口） | `npm run contentboard` |
| `textbook-board.html` | `scripts/build_textbook_board.js` | 教材看板（源表 → 底本 / 外源 / 手册） | `npm run tb:board` |
| `kt-history.html` | `scripts/build_kt_history_html.py` | 知识树断代史（单文件，离线可开） | `npm run kt:history` |

## 为什么集中到 `dist/`

根目录是「人一进来就读的地方」。把 440 KB 的 `catalog.json` 和几份几十 KB 的看板
摊在根目录，读者会把产物当源码读，作者也会顺手手改 —— 然后 CI 的 `--check` 把它判红。

所以规则只有一条：**根目录不放生成物，生成物一律落 `dist/`**。
`dist/` 里允许出现哪些名字，由 `scripts/check_root_hygiene.js` 的 `DIST_ALLOW` 登记，
未登记的新产物会让整洁度门直接失败（`npm run check` 与 CI 都会跑）。

## 与 `site/` 的分工

`site/` 是**站点本身**（静态页面 + 构建期数据 `data.js` / `content.js`），它需要能被浏览器直接打开，
所以留在 `site/` 并由 CI 提交；`dist/` 是**给人看的报表与索引**，不参与站点运行时。
两者的共同上游都是 `catalog.json`（`site/build.js` 从 `dist/catalog.json` 读）。

## `outputs/` 为什么不在 `dist/`

根目录的 `outputs/` 同样是生成物（`scripts/build_outputs_index.js` 写三件：`index.json` / `index.html` / `README.md`），
但它**没有**搬进来，因为 `site/` 与 `scripts/build_dashboard.js` 直接引用 `outputs/index.json` 这个路径，
搬动要同步改站点、看板与三份脚本。它的约束与 `dist/` 一样：只许出现登记过的文件，
名单在 `scripts/check_root_hygiene.js` 的 `OUTPUTS_ALLOW`。

> 注意别和**章节内**的 `outputs/`（`departments/**/chapters/**/outputs/`，手写的 prompt / skill 交付物）混淆：
> 同名，但一个是汇总索引（生成物），一个是每章产出物（源）。
