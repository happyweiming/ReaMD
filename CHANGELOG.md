# Changelog

## 0.2.2

### Visual refinement

- Introduce centralized design tokens and independent statusbar styles.
- Use 17px reading text, 812px comfortable line width, 232px sidebar and 32px controls.
- Add a single clear action to the empty state.
- Refresh dark mode to a neutral charcoal palette and align Mermaid colors.
- Add restrained 140ms transitions and cross-platform font stacks.

### Verification

- Check light/dark empty states and 320/768/1440px layouts.
- Re-run macOS full diagnostics, Windows unit tests and GUI smoke tests.
- Keep Native 0.2 lifecycle, resource and security behavior unchanged.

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
