<img src="assets/logo-mark.svg" width="44" alt="Trunk">

# Trunk

**macOS 非线性 AI 思考工作台 · A canvas for thinking with AI on macOS**

从只读 Obsidian 手记池挑一篇手记或一个常青母题，拖上桌面。拉线让 AI 展开短卡，把岔开的念头暂存到枝叶角，离开前写下下一步。超过两条主线时，Trunk 会轻声提醒。

Bring a note or recurring theme onto a clean desk. Draw a connection to explore up to three AI-generated branches, park side ideas, and leave a one-line next step. A gentle reminder appears above two active threads.

## 整理桌面 · Desk controls

点击卡片右上角的 ×，或选中后按 Delete 移出，Esc 取消选中。移出主干会同时移出它的 AI 节点和结果。清空桌面只移出可见卡片，保留枝叶、已收口记录和原手记。当前会话可用 ⌘Z 撤销、⇧⌘Z 重做，最多 40 步。

Click × or select a card and press Delete. Esc deselects it. Removing a main card also removes its AI nodes and results. Clearing the desk preserves parked ideas, closed records and source notes. Undo with ⌘Z and redo with ⇧⌘Z for up to 40 steps per session.

## 安装与使用 · Install

Apple Silicon · macOS 13+ · Swift / AppKit / WKWebView / ES Modules

从本仓库的 Releases 下载 DMG 与同名 `.sha256`，校验后将 Trunk 拖到“应用程序”。本地签名版未经 Apple 公证。确认来源可信后，首次右键选择“打开”。若仍受阻，请参阅 [Apple 的首次打开说明](https://support.apple.com/zh-cn/102445)。

Download the DMG and matching checksum from Releases. Verify the download, then drag Trunk into Applications. The default build is ad hoc signed and unnotarized. For a trusted download, Control-click and choose Open. See [Apple’s guidance](https://support.apple.com/102445) if blocked.

```sh
shasum -a 256 -c Trunk-arm64.dmg.sha256
```

## 数据与 AI · Data and AI

- 只读来源 / Read-only Obsidian vault — `~/Library/Mobile Documents/iCloud~md~obsidian/Documents/手记/`
- 画布与偏好 / JSON Canvas 1.0 with Trunk metadata — `~/Library/Application Support/Trunk/Desk.canvas`
- 每个 AI 节点可选择推进下一步、重构我的 Prompt、找反例与盲区或自定义指令。重构后打开详情，点「复制全文」即可复制最终 Prompt。
- Choose a next step, prompt rewrite, critique or custom instruction per node. Copy the full rewritten prompt from the detail drawer.
- Dry-Run 免费且离线。关闭后，所连卡片的资料片段、暂停签和指令会发往所选通道，可能消耗额度。默认复用已登录的 ChatGPT 桌面版 Codex CLI（只读、默认档）。
- Dry-Run is local and free. Live runs send connected excerpts, next steps and instructions to the selected service. The default uses the signed-in Codex CLI in ChatGPT for Mac in read-only mode at the default tier.
- 在「AI 通道」选择本机反重力（agy），可设置 low、medium（默认）或 high。节点可跟随默认通道，或单独指定 Codex / 反重力。将同一张手记连到两个节点即可对比结果。
- Select Antigravity in AI channel and choose low, medium (default) or high effort. Each node can follow the default or pin Codex or Antigravity. Connect two nodes to the same note for a comparison.
- Trunk 优先使用 `/Users/Admin/.local/bin/agy`，其次从应用的 `PATH` 查找。调用时使用独立空目录、沙箱及禁用斜杠命令的选项。提示词通过命令行参数传入，可能出现在本机进程列表中。
- Trunk checks the path above, then the app’s `PATH`. It runs agy in an empty private directory with sandboxing enabled and slash commands disabled. The prompt is a command-line argument and may appear in local process listings.
- 在「AI 通道」中填写 Base URL（本机 Ollama 示例为 `http://127.0.0.1:11434/v1`）、已安装的模型名和可选密钥。远程地址要求 HTTPS，服务需支持 [Chat Completions 结构化输出](https://docs.ollama.com/api/openai-compatibility)。
- Under AI channel, enter a base URL, model and optional key. The service must support `POST /chat/completions` with `response_format.type=json_schema`. Remote endpoints require HTTPS.
- 可选密钥以明文存于本机独立文件 `~/Library/Application Support/Trunk/provider.json`（权限 `0600`），请勿分享此文件。自定义指令随画布保存，请勿在其中填写密钥。
- The optional key is stored in plaintext in the owner-only file above. Never share it or enter secrets in custom instructions, which are saved with the canvas.

## 本机构建 · Build locally

安装支持 Swift 6 的 Command Line Tools。构建与打包无需 npm 或完整 Xcode。 / Use Command Line Tools with Swift 6. No npm or full Xcode installation is required.

```sh
scripts/build-app.sh     # build/Trunk.app
scripts/package-dmg.sh   # rebuild, mount-check and write dist/*.dmg + .sha256
scripts/verify.sh        # local integration checks, Node 20+ and real vault required
```

自检要求真实库超过 450 篇且有 5 个母题候选。它检查演练、画布读写、签名、镜像和原库元数据，仅读取原库。 / Verification requires over 450 notes and five recurring themes. It checks Dry-Run, canvas persistence, signatures, disk contents and vault metadata.

## 发布 · Release

推送版本标签（如 `v0.1.0`）触发 GitHub Actions。Pages 选择主分支的 `/docs` 目录，保留 Jekyll 构建以解析仓库链接。

Push a version tag such as `v0.1.0` to publish a versioned DMG, its stable download alias and SHA256 files. Enable GitHub Pages from the default branch’s `/docs` folder with Jekyll enabled.
