# ReaMD

ReaMD is a lightweight, read-only Markdown reader for **macOS (Apple Silicon)** and **Windows x64**. It uses a native AppKit/WebView2 shell with a shared local rendering layer—no Electron and no runtime CDN.

## Features

- Read `.md` and `.markdown` files without modifying them
- Multiple document tabs
- In-app update support on Windows (Velopack); macOS is distributed as a DMG without in-app updates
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

- **macOS:** `ReaMD-<version>-arm64.dmg` — macOS 13 or later on Apple Silicon. Releases intended for public update use Developer ID signing and notarization.
- **Windows:** `ReaMD-*-Setup.exe` is the update-enabled installer. `ReaMD-windows-x64.zip` is a portable option and does not provide in-app updates.

The first release that contains the updater must be installed manually. Later releases can update from inside the application after the update manifests pass verification.

### macOS installation

Open the DMG and drag `ReaMD.app` to Applications before enabling in-app updates. Releases prepared with Developer ID and notarization should install without the ad-hoc security warning. Older v0.2.3 builds are ad-hoc signed and may require Control-click → Open.

### Windows installation

Run `ReaMD-*-Setup.exe`; it installs per user under `%LocalAppData%` and enables in-app updates. The portable ZIP can be run directly, but choose **Check for updates** is unavailable there—download a new Setup when upgrading. The package includes .NET, but **Microsoft Edge WebView2 Runtime is required** and is normally already installed on Windows 10/11. If it is missing, install it from [Microsoft's official page](https://developer.microsoft.com/en-us/microsoft-edge/webview2/).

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

### Windows

Requirements: .NET 10 SDK and WebView2 Runtime.

```powershell
dotnet publish windows/ReaMD/ReaMD.csproj `
  --configuration Release `
  --runtime win-x64 `
  --self-contained true `
  --output build/windows-x64 `
  -p:PublishSingleFile=true `
  -p:IncludeNativeLibrariesForSelfExtract=true `
  -p:IncludeSourceRevisionInInformationalVersion=false `
  -p:Version=0.2.4
```

## Limits and privacy

- Markdown files and individual local images are limited to **20 MiB**.
- Mermaid support currently covers `flowchart` and `graph`.
- A single-file selection grants access to that file. On macOS choose **Open Folder** when relative images need access to the containing folder; on Windows use **Ctrl+Shift+O** or drag the folder onto the window.
- WebContent/process recovery restores open documents, not transient search terms or scroll positions.
- v0.2.3 has no updater. The first updater-enabled release must be installed manually before later in-app updates are possible.
- Windows Setup supports in-app updates; the portable ZIP does not.
- macOS updates are enabled only for Developer ID-signed, notarized releases. Ad-hoc test builds are for diagnostics and CI only.
- Windows packages use independent Ed25519 manifest signatures and full-package SHA-256 verification; Authenticode remains recommended to reduce SmartScreen prompts.
- ReaMD does not upload documents. External HTTP/HTTPS links open only after confirmation.

## License

MIT. Third-party rendering dependencies and their licenses are listed in `web/vendor/THIRD_PARTY.md`.

---

ReaMD 是一个本地、只读、轻量的 Markdown 阅读器，支持 macOS（Apple Silicon）和 Windows x64。支持多标签、目录、关键词搜索、Mermaid 流程图、差异化文本、主题和字号调节。

从 [Releases](https://github.com/happyweiming/ReaMD/releases) 下载对应平台安装包。Windows 需要 WebView2 Runtime；macOS 需要 Apple Silicon 和 macOS 13+。
