# ReaMD

ReaMD is a lightweight, read-only Markdown reader for **macOS (Apple Silicon)**. It uses a native AppKit shell with a local rendering layer—no Electron and no runtime CDN.

> **Platform note**: Windows support ended with 0.2.7. The final Windows build remains available on the [v0.2.7 release page](https://github.com/happyweiming/ReaMD/releases/tag/v0.2.7); it will not receive further updates.

## Features

- Read `.md` and `.markdown` files without modifying them
- Multiple document tabs
- Manual reload of the current file without resetting other tabs (`Cmd/Ctrl+R`)
- Table of contents with scroll tracking
- In-document keyword search
- Mermaid diagrams with horizontal panning, double-click zoom and a full-diagram view
- Text color and highlight rendering
- Relative images restricted to authorized document folders
- Light, dark, and sepia themes, adjustable reading width and font size
- Calm Precision visual system with 17px reading, quiet spacing and restrained motion
- Local preferences; no document upload or telemetry

## Download

Get the latest packages from [GitHub Releases](https://github.com/happyweiming/ReaMD/releases):

- **macOS:** `ReaMD-<version>-arm64.dmg` — macOS 13 or later on Apple Silicon. Releases intended for public update use Developer ID signing and notarization.

### macOS installation

Open the DMG and drag `ReaMD.app` to Applications. Releases prepared with Developer ID and notarization should install without the ad-hoc security warning. Ad-hoc signed builds require Control-click → Open on first launch.

## Build

### macOS

Requirements: Xcode or Command Line Tools with Swift.

```bash
./scripts/build-mac-dmg.sh
```

The DMG is generated under `build/`. Release version and build number are read from `config/version.json`; override them only for isolated update testing.

By default the DMG is ad-hoc signed, so macOS shows a Gatekeeper prompt on first open
(right-click the app, then Open). To produce a Developer ID signed and notarized DMG,
export `REAMD_MAC_CODE_SIGN_IDENTITY` with the full identity name and run
`scripts/release/notarize-mac-dmg.sh` against the generated DMG. The release workflow
does this automatically when the `MACOS_DEVELOPER_ID_*` and `NOTARY_*` secrets are set.

## Limits and privacy

- Markdown files and individual local images are limited to **20 MiB**.
- Mermaid renders all diagram types bundled with mermaid 11.12.0. To show a literal `<` or `>` inside a node label, use the `#lt;` / `#gt;` entities; raw `<angle>` is treated as an HTML tag and dropped.
- A single-file selection grants access to that file. Choose **Open Folder** when relative images need access to the containing folder.
- WebContent/process recovery restores open documents, not transient search terms or scroll positions.
- macOS DMGs are distributed per release; there is no macOS in-app updater. Ad-hoc test builds are for diagnostics and CI only.
- ReaMD does not upload documents. External HTTP/HTTPS links open only after confirmation.

## License

MIT. Third-party rendering dependencies and their licenses are listed in `web/vendor/THIRD_PARTY.md`.

---

ReaMD 是一个本地、只读、轻量的 Markdown 阅读器，支持 macOS（Apple Silicon）。支持多标签、目录、关键词搜索、Mermaid 图表、差异化文本、主题、字号与字体调节。

Mermaid 流程图和状态图的默认字号跟随正文。宽图可以左右拖动，点「适应宽度」可查看所有分支。双击某个节点，以 125% 放大查看该区域。按 `+` 或 `-` 调整比例，点「适应全图」查看全貌，按 `Esc` 返回原来的阅读位置。

Windows 支持止于 0.2.7，最后一版可在 [v0.2.7 发布页](https://github.com/happyweiming/ReaMD/releases/tag/v0.2.7) 获取，此后不再更新。

从 [Releases](https://github.com/happyweiming/ReaMD/releases) 下载 DMG。需要 Apple Silicon 和 macOS 13+。
