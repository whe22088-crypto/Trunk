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
- 默认 Dry-Run 在本地生成演练卡，不调用模型。关闭后，运行节点会将所连卡片的资料片段和暂停签交给 ChatGPT 桌面版内置的 Codex CLI，可能消耗额度。
- Dry-Run is local and free. Live runs require the signed-in Codex CLI bundled with ChatGPT for Mac. They send excerpts from the connected card and its next step to Codex using the default tier and a read-only sandbox.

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
