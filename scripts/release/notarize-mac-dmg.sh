#!/bin/bash
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "用法: $0 <macOS-dmg>" >&2
  exit 2
fi

DMG_PATH="$1"
required=(NOTARY_APPLE_ID NOTARY_TEAM_ID NOTARY_APP_PASSWORD)
for name in "${required[@]}"; do
  if [[ -z "${!name:-}" ]]; then
    echo "缺少 macOS 公证配置：$name" >&2
    exit 1
  fi
done

if [[ ! -f "$DMG_PATH" ]]; then
  echo "找不到待公证 DMG：$DMG_PATH" >&2
  exit 1
fi

xcrun notarytool submit "$DMG_PATH" \
  --apple-id "$NOTARY_APPLE_ID" \
  --team-id "$NOTARY_TEAM_ID" \
  --password "$NOTARY_APP_PASSWORD" \
  --wait --output-format plist

xcrun stapler staple "$DMG_PATH"
xcrun stapler validate "$DMG_PATH"
spctl --assess --type open --context context:primary-signature --verbose=2 "$DMG_PATH"
