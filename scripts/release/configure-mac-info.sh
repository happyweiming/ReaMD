#!/bin/bash
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "用法: $0 <Info.plist>" >&2
  exit 2
fi

INFO_PLIST="$1"
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/read-version.sh"

plutil -replace CFBundleShortVersionString -string "$MARKETING_VERSION" "$INFO_PLIST"
plutil -replace CFBundleVersion -string "$BUILD_NUMBER" "$INFO_PLIST"
plutil -replace SUFeedURL -string "${REAMD_SPARKLE_FEED_URL:-$SPARKLE_FEED_URL}" "$INFO_PLIST"

if [[ -z "${REAMD_SPARKLE_PUBLIC_ED_KEY:-}" ]]; then
  if [[ "${REAMD_REQUIRE_SPARKLE_PUBLIC_ED_KEY:-0}" == "1" ]]; then
    echo "生产构建缺少 REAMD_SPARKLE_PUBLIC_ED_KEY。" >&2
    exit 1
  fi
  plutil -remove SUPublicEDKey "$INFO_PLIST" || true
else
  plutil -replace SUPublicEDKey -string "$REAMD_SPARKLE_PUBLIC_ED_KEY" "$INFO_PLIST"
fi

plutil -lint "$INFO_PLIST" >/dev/null
