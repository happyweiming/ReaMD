#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
VERSION_FILE="${VERSION_FILE:-$ROOT/config/version.json}"

if [[ ! -f "$VERSION_FILE" ]]; then
  echo "缺少版本文件：$VERSION_FILE" >&2
  exit 1
fi

version_value() {
  local key="$1"
  local value
  value="$(sed -n "s/.*\"$key\":[[:space:]]*\"\([^\"]*\)\".*/\1/p" "$VERSION_FILE" | head -n 1)"
  if [[ -z "$value" ]]; then
    value="$(sed -n "s/.*\"$key\":[[:space:]]*\([0-9][0-9]*\).*/\1/p" "$VERSION_FILE" | head -n 1)"
  fi
  if [[ -z "$value" ]]; then
    echo "版本文件缺少字段：$key" >&2
    exit 1
  fi
  printf '%s\n' "$value"
}

MARKETING_VERSION="${MARKETING_VERSION:-$(version_value marketingVersion)}"
BUILD_NUMBER="${BUILD_NUMBER:-$(version_value buildNumber)}"
SPARKLE_FEED_URL="${SPARKLE_FEED_URL:-$(version_value sparkleFeedUrl)}"
WINDOWS_UPDATE_SOURCE="${WINDOWS_UPDATE_SOURCE:-$(version_value windowsUpdateSource)}"

export MARKETING_VERSION BUILD_NUMBER SPARKLE_FEED_URL WINDOWS_UPDATE_SOURCE
