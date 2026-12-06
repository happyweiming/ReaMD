# Changelog

## 0.2.1

### Windows hardening

- Resolve physical resource paths component by component and reject junction/symlink escapes.
- Add Windows unit tests for resource-root sharing, reference release and directory-link escape.
- Migrate Windows build to .NET 10 and update WebView2 SDK.
- Restrict navigation to `mdreader:`, disable popups, downloads, context menus and DevTools.
- Use InPrivate WebView2 creation properties and handle render/browser process failures separately.
- Expose folder opening through Ctrl+Shift+O and native drag-and-drop.
- Stream local resources instead of creating duplicate in-memory byte buffers.
- Capture an actual WebView2 smoke-test screenshot in CI.

### Release engineering

- Add tag-driven macOS and Windows release builds.
- Upload SHA256SUMS.txt with release artifacts.
- Upgrade GitHub Actions to the current major versions.
