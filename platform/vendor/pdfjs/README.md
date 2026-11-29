# pdf.js（内联进预览页）

| 项 | 值 |
|---|---|
| 包 | `pdfjs-dist` |
| 版本 | 3.11.174 |
| 文件 | `pdf.min.js`、`pdf.worker.min.js`（取自包内 `build/`） |
| 许可 | Apache License 2.0（https://www.apache.org/licenses/LICENSE-2.0） |
| 来源 | https://registry.npmmirror.com/pdfjs-dist/-/pdfjs-dist-3.11.174.tgz |
| 用途 | `scripts/build_books_preview.js` 把两者内联进 `textbooks/build/books-preview.html`，使预览页不连任何 CDN |

升级步骤：换版本号 → 覆盖本目录两个文件 → `npm run books:preview` → 用 `scratch/cdp_check.js` 跑一遍真浏览器验收。
