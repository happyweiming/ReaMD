#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CONFIG="${CONFIG:-release}"
if [[ -n "${VERSION:-}" && -z "${MARKETING_VERSION:-}" ]]; then
  MARKETING_VERSION="$VERSION"
fi
source "$ROOT/scripts/release/read-version.sh"
VERSION="${VERSION:-$MARKETING_VERSION}"

if [[ "$CONFIG" != "debug" && "$CONFIG" != "release" ]]; then
  echo "CONFIG 必须是 debug 或 release" >&2
  exit 1
fi

for tool in swift codesign hdiutil sips iconutil plutil; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "缺少工具：$tool。请在 macOS 上安装 Xcode 或 Command Line Tools。" >&2
    exit 1
  fi
done

"$ROOT/scripts/sync-web-resources.sh"
cd "$ROOT/native/macos"
swift build -c "$CONFIG" --arch arm64 --build-system native
BIN_DIR="$(swift build -c "$CONFIG" --arch arm64 --build-system native --show-bin-path)"
find "$BIN_DIR" -maxdepth 2 -name 'MarkdownReader*' -print

APP="$ROOT/build/ReaMD.app"
CONTENTS="$APP/Contents"
DMG_ROOT="$ROOT/build/dmg-root"
DMG_PATH="$ROOT/build/ReaMD-$VERSION-arm64.dmg"
ICONSET="$ROOT/build/MDReader.iconset"
ICON_SOURCE="$ROOT/assets/md-reader-icon-1024.png"

rm -rf "$APP" "$DMG_ROOT" "$ICONSET"
rm -f "$DMG_PATH"
mkdir -p "$CONTENTS/MacOS" "$CONTENTS/Resources" "$DMG_ROOT" "$ICONSET"
cp "$BIN_DIR/MarkdownReader" "$CONTENTS/MacOS/MarkdownReader"
cp "$ROOT/native/macos/Resources/Info.plist" "$CONTENTS/Info.plist"
"$ROOT/scripts/release/configure-mac-info.sh" "$CONTENTS/Info.plist"
cp -R "$ROOT/native/macos/Sources/MarkdownReader/Resources/Web/" "$CONTENTS/Resources/Web/"

SPARKLE_FRAMEWORK_SOURCE="$BIN_DIR/Sparkle.framework"
if [[ ! -d "$SPARKLE_FRAMEWORK_SOURCE" ]]; then
  SPARKLE_FRAMEWORK_SOURCE="$(find "$BIN_DIR" -maxdepth 6 -path '*/Sparkle.framework' -type d | head -n 1)"
fi
if [[ -z "$SPARKLE_FRAMEWORK_SOURCE" ]]; then
  echo "未找到 Sparkle.framework。" >&2
  exit 1
fi
mkdir -p "$CONTENTS/Frameworks"
cp -R "$SPARKLE_FRAMEWORK_SOURCE" "$CONTENTS/Frameworks/Sparkle.framework"
SPARKLE_FRAMEWORK="$CONTENTS/Frameworks/Sparkle.framework"
SIGN_IDENTITY="${REAMD_MAC_CODE_SIGN_IDENTITY:-}"
RUNTIME_FLAG=()
if [[ -n "$SIGN_IDENTITY" ]]; then
  RUNTIME_FLAG=(--options runtime)
else
  SIGN_IDENTITY="-"
fi
for target in \
  "$SPARKLE_FRAMEWORK/Versions/B/XPCServices/Downloader.xpc" \
  "$SPARKLE_FRAMEWORK/Versions/B/XPCServices/Installer.xpc" \
  "$SPARKLE_FRAMEWORK/Versions/B/Autoupdate" \
  "$SPARKLE_FRAMEWORK/Versions/B/Updater.app" \
  "$SPARKLE_FRAMEWORK"; do
  if [[ -e "$target" ]]; then
    codesign --force --sign "$SIGN_IDENTITY" ${RUNTIME_FLAG[@]+"${RUNTIME_FLAG[@]}"} "$target"
  fi
done
for size in 16 32 128 256 512; do
  retina_size=$((size * 2))
  sips -z "$size" "$size" "$ICON_SOURCE" --out "$ICONSET/icon_${size}x${size}.png" >/dev/null
  sips -z "$retina_size" "$retina_size" "$ICON_SOURCE" --out "$ICONSET/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$CONTENTS/Resources/MDReader.icns"
codesign --force --sign "$SIGN_IDENTITY" ${RUNTIME_FLAG[@]+"${RUNTIME_FLAG[@]}"} --entitlements "$ROOT/native/macos/Resources/Entitlements.plist" "$APP"
codesign --verify --deep --strict --verbose=2 "$APP"
plutil -lint "$CONTENTS/Info.plist"
file "$CONTENTS/MacOS/MarkdownReader"

if [[ "${MD_READER_SMOKE_TEST:-0}" == "1" ]]; then
  open "$APP"
  sleep 5
  if ! pgrep -x MarkdownReader >/dev/null; then
    echo "MD Reader 启动后未保持运行，最近日志：" >&2
    log show --last 2m --predicate 'process == "MarkdownReader"' --style compact >&2 || true
    exit 1
  fi
  osascript -e 'tell application "MarkdownReader" to quit' >/dev/null 2>&1 || pkill -x MarkdownReader || true
fi

cp -R "$APP" "$DMG_ROOT/ReaMD.app"
ln -s /Applications "$DMG_ROOT/Applications"
hdiutil create -volname "MD Reader" -srcfolder "$DMG_ROOT" -ov -format UDZO "$DMG_PATH"
sleep 3
verified=false
for attempt in {1..6}; do
  if [[ "$attempt" -gt 1 ]]; then
    sync
  fi
  if [[ "$attempt" -ge 3 ]]; then
    hdiutil verify -verbose "$DMG_PATH" && verified=true && break
  else
    hdiutil verify "$DMG_PATH" && verified=true && break
  fi
  echo "hdiutil verify failed; retry $attempt/6" >&2
  sleep $((attempt * 3))
done
if [[ "$verified" != "true" ]]; then
  echo "无法验证 DMG：$DMG_PATH" >&2
  hdiutil info >&2 || true
  exit 1
fi

echo "DMG 已生成：$DMG_PATH"
