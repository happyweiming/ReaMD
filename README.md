# ReaMD

ReaMD is a lightweight, read-only Markdown reader for **macOS (Apple Silicon)** and **Windows x64**. It uses a native AppKit/WebView2 shell with a shared local rendering layer—no Electron and no runtime CDN.

## Features

- Read `.md` and `.markdown` files without modifying them
- Multiple document tabs
- Manual reload of the current file without resetting other tabs (`Cmd/Ctrl+R`)
- Table of contents with scroll tracking
- In-document keyword search
- Mermaid `flowchart` / `graph` preview and zoom
- Text color and highlight rendering
- Relative images restricted to authorized document folders
- Light, dark, and sepia themes, adjustable reading width and font size
- Calm Precision visual system with 17px reading, quiet spacing and restrained motion
- Local preferences; no document upload or telemetry

## Download

Get the latest packages from [GitHub Releases](https://github.com/happyweiming/ReaMD/releases):

- **macOS:** `ReaMD-<version>-arm64.dmg` — macOS 13 or later on Apple Silicon (M1/M2/M3/M4)
- **Windows:** `ReaMD-windows-x64.zip` — Windows 10/11 x64

### macOS installation

Open the DMG and drag `ReaMD.app` to Applications. The current builds are ad-hoc signed and not notarized, so macOS may require approval under **System Settings → Privacy & Security** or Control-click → Open.

### Windows installation

Extract the ZIP and run `ReaMD.exe`. The package includes .NET, but **Microsoft Edge WebView2 Runtime is required** and is normally already installed on Windows 10/11. If it is missing, install it from [Microsoft's official page](https://developer.microsoft.com/en-us/microsoft-edge/webview2/).

## Build

### macOS

Requirements: Xcode or Command Line Tools with Swift.

```bash
./scripts/build-mac-dmg.sh
```

The DMG is generated under `build/`.

### Windows

Requirements: .NET 10 SDK and WebView2 Runtime.

```powershell
dotnet publish windows/ReaMD/ReaMD.csproj `
  --configuration Release `
  --runtime win-x64 `
  --self-contained true `
  --output build/windows-x64 `
  -p:PublishSingleFile=true `
  -p:IncludeNativeLibrariesForSelfExtract=true
```

## Limits and privacy

- Markdown files and individual local images are limited to **20 MiB**.
- Mermaid support currently covers `flowchart` and `graph`.
- A single-file selection grants access to that file. On macOS choose **Open Folder** when relative images need access to the containing folder; on Windows use **Ctrl+Shift+O** or drag the folder onto the window.
- WebContent/process recovery restores open documents, not transient search terms or scroll positions.
- ReaMD does not upload documents. External HTTP/HTTPS links open only after confirmation.

## License

MIT. Third-party rendering dependencies and their licenses are listed in `web/vendor/THIRD_PARTY.md`.

---

ReaMD 是一个本地、只读、轻量的 Markdown 阅读器，支持 macOS（Apple Silicon）和 Windows x64。支持多标签、目录、关键词搜索、Mermaid 流程图、差异化文本、主题和字号调节。

从 [Releases](https://github.com/happyweiming/ReaMD/releases) 下载对应平台安装包。Windows 需要 WebView2 Runtime；macOS 需要 Apple Silicon 和 macOS 13+。
