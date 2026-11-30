# 乔木 UI 学习 · Antigravity 适配记录

- **上游源项目**：[joeseesun/qiaomu-ui-learn](https://github.com/joeseesun/qiaomu-ui-learn)（MIT）
- **迁移基线**：[joeseesun/qiaomu-ui-learn-dsh](https://github.com/joeseesun/qiaomu-ui-learn-dsh) `origin/main`（`f4b6a61`）
- **原版 CSS 校验**：`src/original-ui/styles.css` SHA-256 保持 `8e50e843e7ec3a9099265f19f61e12f939c45d77930d51d5fd9fd979d92260b7` 字节一致。

## 宿主能力映射

| 能力 | 原版 / DSH 实现 | Antigravity 适配方案 |
|---|---|---|
| 插件界面容器 | DSH `slots` / `main` | MCP App `ui://qiaomu-ui-learn/app.html`（注册 `aux_pane` 与 `global` 双入口） |
| 数据持久化 | DSH `TypertRemoteService` (`load`/`save`) | MCP Server `host_rpc` 工具写入 `${PLUGIN_DATA}/state.json`（带 revision 冲突校验） |
| 学习笔记读写 | DSH Host `NotesStore` | `host_rpc` + Agent 工具 `ui_learn_notes`（受限目录 `${PLUGIN_DATA}/notes`） |
| 主题切换 | DSH CSS 变量 `--dsw-alias-*` | `src/agy/agy.css` 映射 MCP App 标准变量 `--color-*` 及 `.theme-dark`/`.theme-light` |
| Vibe Coding 联动 | 复制剪贴板 / Home 跳转 | `src/agy/agy-chat-bridge.js` 调用 `app.sendMessage` / `app.updateModelContext`，`global` 视图自动降级为复制 |
| Agent 搜索能力 | Home provider 搜索 | MCP 工具 `ui_learn_search`，直接把 13,561 个设计、62 词条、44 风格与 Prompt 结构化提供给模型 |
| 运行时零依赖 | 预构建 `index.js` + `client.js` | 预构建 `dist/mcp-server.mjs`（仅依赖 `node:*`）+ 单文件 `dist/app.html`（3.92 MiB） |

## 已知边界

- MCP App iframe 运行在隔离源中，`localStorage` 由 `installSafeStorageShim()` 自动兜底，所有持久数据通过 `host_rpc` 落盘。
- 在左侧栏 `global` 全页模式打开时，宿主不提供当前对话句柄，直接发送按钮会降级为复制提示词，切换到右侧 `aux_pane` 可直接一键发送给当前对话。
- 图库缩略图与参考 HTML 源码按需从 Kombai 公开 CDN 加载，受 `_meta.ui.csp` 白名单及 `fetchReference` 白名单约束。
