# Changelog

## 0.2.11

### Changed

- Mermaid flowcharts and state diagrams use the reading font size. Drag wide diagrams horizontally or choose Fit Width to see all branches. Edge labels have an opaque background for legibility.
- Double-click a diagram to enlarge the selected area at 125%. Switch between the full diagram and the reading view, zoom with the keyboard, and press Escape to return to the same position in the document.

## 0.2.10

### Fixed

- Restore the selected reading gutter on launch and migrate the legacy compact setting.
- Resolve Markdown heading links including Chinese text and duplicate headings. Keep the clicked outline entry selected when several sections share the last scroll position.
- Keep the active tab visible when the tab strip overflows. Reloads preserve the current section and offset, fall back to reading progress when the section disappears, and keep background tabs in the background.
- Find phrases spanning inline formatting and count each phrase once, preserving markup and paragraph boundaries.
- Recognize Mermaid fences with metadata. Retry flowchart syntax errors caused by unquoted label punctuation, preserving the original source and diagnostic on failure.
- Reuse unchanged diagrams on reload and keep separate SVG identifiers for repeated diagrams.

## 0.2.9

### Fixed

- Mermaid node labels are no longer clipped: labels render as SVG text (`htmlLabels: false`) instead of foreignObject HTML, so long Chinese/English labels wrap completely and short labels no longer overflow. Removed the post-mount `font-weight` and paragraph-margin overrides that disagreed with mermaid's measurement styles.
- The SVG style sanitiser now recurses into nested CSS rules and preserves `@keyframes`, the `animation` shorthand and `stroke-dashoffset`, so mermaid edge animations survive sanitisation instead of being silently dropped.
- The diagram cache is keyed by a hash of the diagram source instead of its position, so reloading or editing a document can no longer serve a stale or wrong diagram from cache.
- The global `svg` icon rule is scoped to UI icon selectors and no longer leaks into mermaid diagrams and their measurement SVGs.
- Mermaid parse errors go through the app's error block only (`setParseErrorHandler` + `suppressErrorRendering`), without mermaid's own error rendering.

### Changed

- All mermaid diagram types now render (sequence, class, state, gantt, pie, …), including diagrams prefixed with frontmatter or `%%{init}%%` directives; the flowchart-only gate and its outdated "Web 0.1" message are gone.

### Added

- Guidance in the README, built-in sample and acceptance doc for escaping literal `<` / `>` in mermaid labels with the `#lt;` / `#gt;` entities.

## 0.2.8

### Fixed

- Table text now follows the reading font size instead of being pinned to 14px, and the narrow-screen layout no longer overrides the chosen font size with a hardcoded 15px.
- Mermaid diagrams now use the selected font preset and re-render when it changes; the diagram cache key includes the font stack so a font switch is no longer served from a stale cache.

### Removed

- Windows support. 0.2.7 is the final Windows build and its release assets remain available; this repository no longer builds, tests or distributes Windows packages. Removed: the `windows/` sources and tests, `windows-app` and `windows-update-test` workflows, Windows jobs and asset assertions in the release pipelines, the Windows update manifest generator, NuGet dependency updates, and Windows sections in the docs.

## 0.2.7

### Added

- Windows deprecation notice: 0.2.7 is the final Windows build; later releases are macOS only.

- Adaptive reading width: the text column now fills the window minus a fixed gutter (32 / 70 / 120px, default 70) instead of being capped at 812px. The status-bar width button cycles the gutter.
- Font presets: reader (default, matching the Markdown Reader extension), system, sans, serif and rounded, selectable from a status-bar popover and persisted on both platforms. Only system-installed fonts are used; no font files are bundled or fetched.

### Changed

- Reading typography: line-height 1.78 to 1.65, paragraph spacing 1.3em to 1.15em, heading tracking removed, body tracking +0.2px, antialiased font smoothing and optimizeLegibility enabled, tabular figures moved to tables.
- Outline: selection is now text colour only (no row highlight or bar), base size 12px to 14px, level 1 bold, level 2 medium, scrollbar narrowed to 4px.

### Fixed

- Clicking an outline entry for a short section no longer loses selection to the neighbouring heading: the scroll offset, spy activation line and a 1px tolerance are now consistent, and a navigation lock suppresses the spy until scrolling settles.
- Native preference handlers no longer require the retired `lineWidth` field, which would otherwise have silently discarded font size, theme and outline width on every save.

## 0.2.6

### Changed

- Mermaid diagrams restyled toward a cleaner whiteboard look: neutral white/light nodes with thin grey borders, dark grey labels, lighter connectors, wider node/rank spacing, and 8px corner radius, tuned per theme.
- Mermaid edge labels no longer sit on a visible box: the label background now matches the diagram surface exactly in every theme.
- Mermaid labels render as HTML (`htmlLabels: true`) so long Chinese labels wrap instead of overflowing; the SVG sanitiser whitelist gained the layout properties those labels need.

## 0.2.5

### Added

- Resizable outline sidebar: drag the divider between the outline and the document (180-480px), double-click to reset to 232px, or focus the divider and use arrow keys (Shift for larger steps, Home/End for the limits). The width persists across launches on both platforms.
- Refined scrollbars: 6px rounded thumbs on a transparent track for the outline, document, samples, tab strip, code blocks and diagram viewport, with per-theme colours.

## 0.2.4

### Added

- Windows Velopack update flow with an independent Ed25519 update manifest and full-package SHA-256 verification.
- Update progress dialog with non-repeatable check, download, verify, and install actions.
- Draft-first release workflow plus an approval-gated publish workflow.

### Changed

- Release marketing version and macOS build number now come from `config/version.json`.
- Windows Setup is the update-enabled installer; the ZIP remains portable and does not support in-app updates.
- GitHub Actions run for pushes and pull requests, with required Windows and macOS status checks on `main`.
- macOS release signing is optional: with the `MACOS_DEVELOPER_ID_*` and `NOTARY_*` secrets the DMG is Developer ID signed and notarized; without them it is ad-hoc signed and macOS shows a Gatekeeper prompt on first open.

### Removed

- macOS in-app updates (Sparkle 2): the `检查更新…` menu entry, `SPUStandardUpdaterController`, the Sparkle dependency and embedded framework, the sandbox mach-lookup exceptions, `SUFeedURL`/`SUPublicEDKey` injection, appcast generation, and the macOS update E2E workflow. The feature was implemented and verified end to end (run `47964872215`) before removal; distributing a notarized macOS build requires paid Apple Developer credentials, which outweighed the benefit. macOS is distributed as a DMG, and Windows in-app updates are unchanged.

### Fixed

- macOS build scripts honour `VERSION`, `BUILD_NUMBER` and the other `config/version.json` fields when they are supplied as environment overrides, instead of silently re-reading the file and collapsing separately versioned test builds to the same bundle version.
- `version_value` tolerates optional whitespace after JSON colons, and `release.yml` reads the marketing version through the shared script.
- Windows update cancellation no longer disposes a CancellationTokenSource while operations may still run.
- Windows release workflow now accepts the actual Velopack Setup filename instead of an incorrect fixed prefix.

### Verification

- Windows update unit tests and GUI smoke test pass.
- Windows E2E verifies `0.2.4 Setup → download 0.2.5 → independent manifest verification → SHA-256 verification → Update.exe apply → installed version 0.2.5` (runs `47944643095`, `47952219360`).
- macOS framework embedding, launch, and the full existing application regression pass (run `47956620183`), including WebContent crash recovery asserted by polling the app log.
- macOS reading regression (launch, titlebar, selection/copy, disk reload, WebContent crash recovery, resource release, size limit, ready timeout, DMG cold launch) passes after the Sparkle removal.
- Notarized release validation remains optional and unverified until Apple Developer ID credentials are configured.

## 0.2.3

### Added

- Reload the current native document from the statusbar, menu, or Cmd/Ctrl+R without resetting other tabs, scroll position, or search state.
- Add native Copy and Select All menu commands and clearer theme-aware text selection colors.

### Fixed

- Enable native titlebar dragging while preserving double-click zoom.
- Activate and focus the window when files or folders open through Finder or AppleScript.
- Prevent the default context-menu WebView reload from discarding native tabs.
- Preserve existing content when a manual file reload fails.
- Render Mermaid flowchart labels as SVG text so Chinese labels remain complete on macOS.

### Verification

- Pass real macOS titlebar drag/zoom, foreground activation, clipboard, disk reload, WebContent recovery, resource release, size-limit, ready-timeout, and DMG cold-launch checks.
- Pass Windows unit tests, x64 publishing, WebView2 document smoke tests, and packaging.
- Inspect final macOS selection and Mermaid screenshots, including complete Chinese diagram labels.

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
