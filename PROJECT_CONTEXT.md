# Trunk — 项目上下文（Single Context Hub）

- **项目路径**：`/Users/Admin/.gemini/antigravity/scratch/Trunk`
- **产品定位**：面向现阶段的 **macOS 非线性画布式 AI 工作台（Non-Linear Canvas-Based LLM Workspace）**——不是一打开就推送 489 篇旧笔记的存量归档展厅，而是「Working Desk vs. Archive 分离 + 反复母题浮出 + 主干 WIP ≤ 2 + 枝叶暂存角 + 节点拉线调 AI 异步短卡 + 显式收口」的轻量桌面 App。
- **形态与交付**：纯原生 Swift（AppKit + `WKWebView` System WebView Shell，`/usr/bin/swiftc` 编译）→ 标准 `Trunk.app` Application Bundle → `hdiutil` 打 `.dmg` → GitHub Actions / Releases + GitHub Pages 下载官网。
- **视觉与品牌定标**：
  - 名称：**`Trunk`**
  - 图标已定标（V2 浅瓷冰蓝玻璃）：`assets/AppIcon.icns`、`assets/AppIcon-1024.png`、`assets/logo-mark.svg`
  - 强调色：清透冰蓝（Glacier Light Blue `#38BDF8` / `#7DD3FC`）搭配浅瓷/暖纸亮色工作桌面与深炭暗色桌面。
- **当前进度**：
  - [x] 干净 Git 仓库初始化与 V2 真机 `.icns` / SVG 图标落盘
  - [x] Slice 1 分步开工单定标（见 `CODEX_SLICE1_PROMPT.md`）
  - [x] Step 1：只读扫描与母题聚合、arm64 `build/Trunk.app` 骨架。包内 `Contents/MacOS/Trunk --scan` 实测 535 篇、5 个候选，签名与图标通过，已真机验收（efab3d9）
  - [x] Step 2：手记池、画布、枝叶角与 AI 节点。状态存于 `~/Library/Application Support/Trunk/Desk.canvas`。537 篇、5 母题，Dry-Run 与画布读写通过。已真机验收（2f4ce7b），未调用付费模型。
  - [x] Step 3：修复主干标题与枝叶正文，生成 `dist/Trunk-v0.1.0-arm64.dmg` 及 SHA256。`scripts/verify.sh` 全部通过，修复后 UI 待真机复核。GitHub Actions、Pages 与双语 README 已就绪，未配置远端、未发布。

## 红线
1. **绝对只读 Obsidian 原库**：严禁写入/修改/删除 `/Users/Admin/Library/Mobile Documents/iCloud~md~obsidian/Documents/手记` 内任何原文件。
2. **数据与 App 分离**：所有画布（JSON Canvas 1.0 `.canvas`）与配置存于 `~/Library/Application Support/Trunk/`，严禁写进 `.app` 包内部。
3. **本机工具链隔离**：只用 `/usr/bin/swiftc`、`/usr/bin/hdiutil`、`codesign`、`/Users/Admin/.local/bin/node`（无 `npm`/`brew`/完整 `Xcode.app`）；严禁触碰 `life-canvas`、`mohun` 及端口 `4318–4399`。
4. **Codex 协作红线**：所有 `codex exec` 必须显式传 `-c 'service_tier="default"'` 关闭 2x priority；**严禁在沙箱内执行 `/Applications/Google Chrome.app`**（会触发 LaunchServices 崩溃弹窗），GUI/浏览器验证统一由宿主机侧执行。
