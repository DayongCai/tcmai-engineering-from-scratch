# CI `npm test 全量` 待修清单（过渡态）

> 来源：PR #24 上 `full-tests` job 首跑（run 50657142855，2026-12-20）
> 结果：**通过 78 · 失败 27**（本地同一套 102/3，多出的 24 条是 CI 环境依赖，不是内容错）
> 当前该 job 设了 `continue-on-error: true`（咨询性）。修完下面几类后去掉那行，翻成阻断。

## 为什么会出现「本地绿、CI 红」

1. `data/icd11/term-index/` 不入库（脚本注释写明「随 data/icd11/ 一起不入版本库」）——CI 没跑构建就缺文件。
2. `standards/materials/textbooks-batch/*.xlsx` 源工作簿不在仓库里（账本只留 sha256），
   `test_textbooks_source.js` 抽 6 章重算要读 `C:/Users/user/Desktop/textbooks/qhzy-*.xlsx` → CI 必红。
3. 成片 mp4 / 配音 mp3 被 `.gitignore`，`platform/courses/**/video/lesson.mp4` 在检出里不存在。
4. `test_links` 断链 1 处、`test_forking_doc` 文档写 12570 个 md 实扫 12224 个——需逐个看。

## 27 条失败按类分

### A. 缺派生数据（**已在 job 里补前置**：icd11_client --ensure → icd11_terms → build_dsu_descriptions → import_materials）

- `test_embeddings`、`test_icd11_terms`、`test_equivalence`、`test_tm1_axes`、`test_tcm_api`、
  `test_dsu_descriptions`、`test_term_alignment`、`test_literature_names`、
  `test_zhenduan_icd`、`test_zhenduan_coverage`、`test_zhenduan_supplements`

  报错：`ENOENT … data/icd11/term-index/meta.json` / `缺 data/icd11/term-index/units.ndjson` /
  `缺 standards/semtensor/descriptions/dsu-descriptions.json` / `缺 standards/materials/hdnj-yinpin/content.json`

  前置步骤（详见 workflow `full-tests` → 「前置派生数据」）：
  1. `node scripts/icd11_client.js --ensure` —— data/icd11 缺就按 standards/icd11/README.md 登记的上游
     地址（marcolomele/vectorization-ICD11 · icd11-25_data_clean.csv · 19.4 MB · 无需凭据）取快照并建本地库
  2. `node scripts/icd11_terms.js` —— 建 data/icd11/term-index（实测 29 s）
  3. `node scripts/build_dsu_descriptions.js` —— 建 standards/semtensor/descriptions/dsu-descriptions.json
  4. ~~`node scripts/import_materials.js`~~ —— **不能放 CI**：该脚本从 `J:/Users/user/Desktop` 取源文件并
     覆写 `standards/materials/registry.json`，CI 上没有桌面 → 注册表被写成 0 份（实测 test_materials_import
     报「注册了 0 份」）。它是一次性导入器，不是可重放构建。要建 `standards/materials/*/content.json`
     得先给它（或新脚本）加「从仓库内 `sources/` 重建」的分支。受影响：`test_materials_import`、
     `test_video_lessons`（hdnj-yinpin 的 content.json）、`test_lingjichu_ai` 类读 content.json 的套件。

  ⚠ 只补 `icd11_terms.js` 是不够的：data/icd11/ 整个目录不入库（WHO 版权），必须先 `--ensure` 取快照。

### B. 本机路径依赖

- `test_textbooks_source`：`ENOENT C:/Users/user/Desktop/textbooks/qhzy-病理学.xlsx`
  → 要么把 xlsx 入库（体积？），要么在测试里对「本机没有 xlsx」显式 skip 并写明原因。

### C. 媒体缺席（mp4 / audio 不在检出里）

- `test_binglishengli_narration`、`test_yaoli_chapters`、`test_neike_chapters`、`test_media_delivery`
  → 给这几套加 `TCMAI_NO_MEDIA=1` / 文件缺席时的 skip 分支（不静默变绿，打印 SKIP 原因）。

### D. 仍需逐个看

- `test_links`（断链 1 处）、`test_forking_doc`（12570 vs 12224）、`test_zhongcan_xilu_text`、
  `test_jichu_text`、`test_jichu_supplements`、`test_zhongyao_text`、`test_zhongyao_gates`、
  `test_zhongyao_supplements`、`test_video_lessons`、`test_architecture`、`test_chenruchun_lectures`

## 已经绿了的（本次 PR 修掉）

test_dashboard · test_narration · test_wenbing_chapters · test_jichu_chapters ·
test_zhongyao_chapters（本地） · test_textbooks_source（本地）
