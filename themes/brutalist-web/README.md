# brutal-web / terminal

终端风格的 Hugo 博客主题（OpenTUI-inspired）：等宽字体、纯白/纯黑底、无卡片边框、蓝色链接。

- 字体：Departure Mono（拉丁，SIL OFL，见 `static/fonts/LICENSE-DepartureMono.txt`），中文回退系统等宽/无衬线
- 排版：14px / 1.6，36rem 单栏；标题 30/18/16px 等宽粗体
- 配色：白底黑字 / 黑底 `#ededed`，链接 `#0066cc`，深色链接 `#4d8eff`
- 结构：仅代码块与表格使用 1px 边框，其余用留白和等宽排版分隔
- 功能：按年份分组文章列表、标签页、文内目录、Chroma 单色高亮、KaTeX、TEXT 纯文本输出、明暗切换
- 切换：页头 `[dark]` / `[bright]`，写入 `localStorage`，首次访问跟随系统

要求 Hugo ≥ 0.146。
