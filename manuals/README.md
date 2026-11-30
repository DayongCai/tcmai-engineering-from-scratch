# Manuals —— 工程手册

参考 [aiengineeringfromscratch.com/manuals](https://aiengineeringfromscratch.com/manuals) 的组织方式：
**一本手册讲一个主题，讲到这一个确切的版本为止**；正文里的每一段命令输出都来自真实运行，
每条判断都能指回仓库里的一段代码或一道门。

与参考站的对应关系：

| 参考站 | 本仓 | 说明 |
|---|---|---|
| 每本手册一个路由 `manual-<slug>-101` | `manuals/<slug>/` 一目录一本 | 目录即手册，`manual.json` 是元数据 |
| Read：网页面，图随滚动播放 | `site/manual-<slug>.html` | 由 `scripts/build_manuals.js` 从 `index.md` 生成 |
| Keep：PDF | `site/manuals-pdf/<slug>.pdf` | `node scripts/build_manuals_pdf.js`（浏览器 print-to-pdf，缺浏览器就报错、不出占位文件） |
| Rerun：capture kit 一条命令重出所有 listing | `manuals/<slug>/capture.js` | `--check` 比对，`--write` 重出 |
| Keep：PDF | `site/manuals-pdf/<slug>.pdf` | `npm run manuals:pdf`（Chrome/Edge/Chromium 的 print-to-pdf） |
| 版本行：协议版本 · commit · 日期 · Edition | `manual.json` 的 `version/commit/captured_at/edition` | 渲染进每页页脚 |

## 一本手册的目录

```text
manuals/<slug>/
  manual.json    元数据：标题、副标题、分部分、版本行、统计
  index.md       正文（中文），命令块用 `<!-- run: … -->` 标记
  capture.js     执行标记的命令并与正文比对（--check / --write）
```

## 两条硬规则

1. **命令块必须是真实输出。** 正文里挂着 `<!-- run: <命令> -->` 的 ```console 块，
   由 `capture.js` 执行该命令后写入；`node manuals/<slug>/capture.js --check` 不一致就 exit 1。
   写手册时先 `--write`，再人读一遍确认这段话讲的就是这个输出。
2. **数字只从命令里来。** 不在正文里手写「189 门学科」这类数字 —— 要么它是命令输出的一部分，
   要么它由 `<!-- run -->` 的命令现算。手写数字会在下次重建时变成谎言。

## 已有手册

| slug | 标题 | 讲什么 | 命令块 |
|---|---|---|---|
| `gates-101` | 门禁 101 | 一道门怎么判、红了怎么读 | 4 |
| `chapter-contract-101` | 章节契约 101 | 一章怎么交：六个文件各自要满足什么 | 3 |
| `textbook-standards-101` | 教材底本 101 | 数据从哪来：units.json / 底本.json / 三种派生器 / 手册线 | 2 |

新增一本不需要改 CI 或 `package.json`：`scripts/check_manuals.js` 会遍历 `manuals/*/capture.js`，
`scripts/build_manuals.js` 会遍历 `manuals/*/manual.json`。
