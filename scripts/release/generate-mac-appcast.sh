#!/bin/bash
set -euo pipefail

if [[ $# -ne 2 ]]; then
  echo "用法: $0 <feed-directory> <download-url-prefix>" >&2
  exit 2
fi

FEED_DIR="$1"
DOWNLOAD_PREFIX="$2"

if [[ ! -d "$FEED_DIR" ]]; then
  echo "找不到 Sparkle feed 目录：$FEED_DIR" >&2
  exit 1
fi

if [[ -z "${SPARKLE_EDDSA_PRIVATE_KEY:-}" ]]; then
  echo "SPARKLE_EDDSA_PRIVATE_KEY 未配置。" >&2
  exit 1
fi

GENERATE_APPCAST="${GENERATE_APPCAST_PATH:-$(find "${SPARKLE_ARTIFACT_DIR:-.}" -path '*/bin/generate_appcast' -type f | head -n 1)}"
if [[ -z "$GENERATE_APPCAST" ]]; then
  echo "找不到 generate_appcast。请设置 GENERATE_APPCAST_PATH 或 SPARKLE_ARTIFACT_DIR。" >&2
  exit 1
fi

printf '%s' "$SPARKLE_EDDSA_PRIVATE_KEY" | "$GENERATE_APPCAST" \
  --download-url-prefix "$DOWNLOAD_PREFIX" \
  --ed-key-file - \
  --maximum-versions 20 \
  --maximum-deltas 0 \
  "$FEED_DIR"
