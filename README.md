# Gresces Blog (Hugo workspace)

Hugo 工作区，使用本地终端风格主题 `themes/brutalist-web`（OpenTUI 风格：Departure Mono 等宽字体、纯白/纯黑、无卡片边框、蓝色链接）。

## 结构

```
hugo.toml                 # 站点配置（baseURL / 菜单 / goldmark / chroma）
archetypes/default.md     # hugo new 模板
content/posts/<slug>/     # 每篇文章一个 page bundle，index.md + 文章内图片
themes/brutalist-web/     # 主题：layouts / assets/css / static/{fonts,katex}
```

## 本地预览

```sh
hugo server -D        # http://localhost:1313/
hugo                  # 构建到 public/
```

需要 Hugo extended ≥ 0.146（当前验证版本 v0.170.1）。

## 主题

终端风格：`Departure Mono` 等宽字体、14px/1.6、36rem 单栏、无卡片边框；仅代码与表格保留 1px 线。页头右侧提供 `[dark]` / `[bright]` 切换，选择写入 `localStorage`，首次访问跟随系统配色。

## 部署

源码与自动部署位于 https://github.com/gresces/gresces.github.io。推送 `main` 后，`.github/workflows/pages.yml` 会构建并发布到：

https://gresces.github.io/

工作流用 `actions/configure-pages` 获取 Pages 根 URL，再通过 `hugo --baseURL` 注入，根路径与 `.txt` 相对链接均按该 URL 解析。

## 纯文本输出

每个页面右上角的 `TEXT` 链接指向同页的 `index.txt`：

- 文章页：`Title / Date / URL / Tags` 元数据 + 原始 Markdown 正文，供 agent 直接读取；链接为相对 `.txt` 所在目录的严格相对路径。
- 首页、文章列表、标签页与标签详情页：条目、日期和链接清单。
- 页面 `<head>` 同时声明 `text/plain` alternate。

## 内容约定

Front matter：

```yaml
title: 标题
date: 2026-07-01T19:40:09+08:00
tags: ["Agent"]
summary: 列表页摘要
draft: false
katex: true   # 需要渲染 $$...$$ 时打开
toc: true     # 显示文内目录
```

文章图片放在同一 page bundle 内，Markdown 中用相对路径 `image.png` 引用。

## 迁移说明

- `content/posts/` 只保留线上 7 篇（2025–2026），由 `../gresces.github.io/posts/` 的构建 HTML 转回 Markdown。
- 2023 年的 29 篇旧文已删除；主题里的 `keepit` 短代码一并移除。
- 7 篇的标签依据线上 `/tags/<tag>/index.xml` 恢复：Agent、Cpp、Plugin、Mcp、N8n、Python、Security、Software、Technical-Analysis、Tool、Vulnerability、Container、Crypto、Osdi。
