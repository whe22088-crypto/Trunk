# 任务：Trunk — macOS 桌面画布工作台（Slice 1 极简可交付版）

## 0. 产品定位（严禁做成“489 篇历史手记展览馆”）
我们要造的不是一打开就推送（Push）全部历史笔记的归档看板，而是一个**非线性画布式 AI 思考与推进工作台（Non-Linear Canvas-Based LLM Workspace）**，以标准 **macOS Application Bundle（`Trunk.app`）** 交付，并用 `hdiutil` 封装为 `.dmg` 供 GitHub Releases + GitHub Pages 下载。

## 1. 本机真实环境与硬红线（必须严格遵守）
- **项目根目录**：`/Users/Admin/.gemini/antigravity/scratch/Trunk`（已初始化干净 Git 仓库；严禁触碰旧项目 `life-canvas`、`mohun` 及端口 `4318–4399`）。
- **已就位品牌图标资产（直接复用，严禁覆盖重绘）**：
  - `assets/AppIcon.icns`（已按 Apple Squircle 裁切并打包 10 档 Retina 尺寸，直接拷入 `Trunk.app/Contents/Resources/AppIcon.icns` 并在 `Info.plist` 绑定 `CFBundleIconFile`）
  - `assets/AppIcon-1024.png`（用于官网与关于页展示）
  - `assets/logo-mark.svg`（用于官网顶栏与 README）
- **工具链约束（零重依赖）**：本机仅有 `/usr/bin/swiftc`（Command Line Tools，无完整 `Xcode.app`）、`/usr/bin/hdiutil`、`/usr/bin/codesign`、`/Users/Admin/.local/bin/node`（无 `npm`/`brew`/`cargo`）。因此**必须采用纯原生 Swift（AppKit + `WKWebView` System WebView Shell）+ 原生 HTML/CSS/ES Modules 画布前端**，严禁运行 `npm install`、`brew` 或 `xcodebuild`。
- **绝对只读数据源**：Obsidian 手记库 `/Users/Admin/Library/Mobile Documents/iCloud~md~obsidian/Documents/手记` 必须**100% 只读**，严禁创建、修改、重命名或删除任何原始 `.md` 或图片。
- **数据与 App 物理分离**：本软件所有状态、画布文件（标准 **JSON Canvas 1.0 `.canvas`**）与配置必须持久化到 `~/Library/Application Support/Trunk/`，绝不写入 `Trunk.app` 包内部。
- **沙箱安全红线**：严禁在沙箱内执行 `/Applications/Google Chrome.app`（会因 LaunchServices 被拒触发系统崩溃弹窗）；所有 GUI/浏览器验证均留由宿主机侧执行。
- **AI 调用省额度红线**：App 内置节点调用本机 `/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex exec` 时，必须显式传入 `--ephemeral --skip-git-repo-check -c 'service_tier="default"' -s read-only`（禁止 2x priority），并提供零成本 `Dry-Run` 开关用于测试。

## 2. 视觉定标（与 V2 浅瓷冰蓝玻璃图标统一）
- **桌面质感**：浅色模式为**浅瓷微点阵工作桌面**（`#F4F7FA` 底 + 克制细点阵），深色模式为**温润炭黑桌面**（`#131720`）；强调色统一使用清透冰蓝（Glacier Light Blue：`#38BDF8` / `#7DD3FC`）呼应 `AppIcon.icns`。仅原生顶栏、侧栏与悬浮胶囊使用轻透毛玻璃质感，**卡片内容区保持实色高对比度，绝不玻璃糊字**，拒绝花哨霓虹渐变。
- **渐进式披露（Progressive Disclosure）**：首屏极度干净，**只暴露 3 个核心动作**：① 从左侧把母题/手记拖上桌面、② 节点拉线调 AI 异步运行、③ 写 1 句暂停签或点「推进/收口」。禁止堆砌星系图、运镜导览、多级设置面板。

## 3. 核心功能范围（Slice 1 只做最小闭环）
1. **Working Desk vs. Archive 分离（冷启动第一屏）**：
   - 打开 `Trunk.app` 0 秒进入**干净的「现阶段主桌面」**（绝不铺开 489 篇手记）；
   - 左侧可折叠 **Media Pool（只读手记池）**：扫描 Obsidian `手记/`，后端识别**跨时间反复出现且尚未闭环的主题/关键词/实体**，自动聚出 **Top 5「常青母题候选卡（Evergreen Nodes）」**置顶，下方支持即时全文搜索与按需拖入主桌面（无损引用，删除卡片不伤原稿）。
2. **主枝干控并发 + 枝叶不乱跑（Main Trunk & Spike Branch）**：
   - 主桌面设柔和 **WIP Limit（建议同时推进 ≤ 2 张主干卡）**：超出时仅轻量高亮提示“当前已有 2 条主线，建议收口或放进枝叶角”，不弹窗锁死；
   - 画布侧边固定一块清晰的 **「枝叶暂存角（Spike Corner）」**，随时接住发散灵感，并支持一键「合入主干（Merge）」或「收口关闭（Close）」。
3. **Node-Based Dataflow + 非线性短卡回复 + 异步状态回显**：
   - 支持从主干卡拉线连接 **AI 推进节点**，点击运行后**直接在节点卡片上显示实时运行态（In-Canvas Async Status）**，跑完自动在右侧长出结果卡；
   - AI 结果卡默认采用 **Non-Linear Diagrammatic 短卡格式**（1 句核心结论 + 最多 3 条可点击展开分支的要点，长文收在点击后的侧栏检视器）；
   - 每张主干卡带 1 行可编辑的 **「暂停签 / 下一步」**（减少 Attention Residue）和显式 **收口按钮（推进了一步 / 已解决 / 归档）**。
4. **标准 macOS 桌面打包与 GitHub 交付件**：
   - `scripts/build-app.sh`：用 `swiftc` 编译为标准 `build/Trunk.app`（绑定 `assets/AppIcon.icns`、`Contents/Info.plist`、`codesign --sign -` 本地自签，支持 `arm64` 并预留 Developer ID 签名/公证环境变量）；
   - `scripts/package-dmg.sh`：用 `hdiutil` 打出含 `/Applications` 替身的 `dist/Trunk-v0.1.0-arm64.dmg`；
   - `.github/workflows/release.yml`：推送 `v*` 标签时在 `macos-latest` 自动编译 `Trunk.app`、封 `.dmg` 并发布到 GitHub Releases；
   - `docs/index.html`：一页极简 GitHub Pages 下载官网（展示 `AppIcon-1024.png` 与 `logo-mark.svg`，下载按钮直链 Releases 最新 `.dmg`，并附首次右键打开提示）。

## 4. 分 3 步推进（每步完成后立刻停下汇报文件清单与实测结果，等我确认再进下一步！）
- **Step 1**：搭建仓库目录 + 实现只读 Obsidian 扫描与反复母题聚合引擎 + 编出能启动的最小 `build/Trunk.app` 骨架（验收：真实扫描出 >450 篇手记与 Top 5 母题、`swiftc` 零错误编出带 V2 图标的 `Trunk.app`）。完成后停下来等我验货。
- **Step 2**：落地 `WKWebView` 画布核心闭环（干净主桌面、拖卡上桌、WIP ≤ 2 柔和提示、枝叶角、节点拉线调 AI 异步短卡、暂停签与收口、JSON Canvas 1.0 持久化至 `~/Library/Application Support/Trunk/`）。完成后停下来等我验货。
- **Step 3**：完成 `package-dmg.sh`（实测生成 `dist/Trunk-v0.1.0-arm64.dmg`）、GitHub Actions 发版配置与 `docs/index.html` 下载官网，补齐确定性自检脚本（严防假绿灯，并校验 Obsidian 原库 mtime/文件数零改动）。
