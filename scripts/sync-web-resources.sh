#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SOURCE="$ROOT/web"
TARGET="$ROOT/native/macos/Sources/MarkdownReader/Resources/Web"

if command -v rsync >/dev/null 2>&1; then
  mkdir -p "$TARGET"
  rsync -a --delete "$SOURCE/" "$TARGET/"
else
  rm -rf "$TARGET"
  mkdir -p "$(dirname "$TARGET")"
  cp -R "$SOURCE" "$TARGET"
fi
