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

plutil -lint "$INFO_PLIST" >/dev/null
