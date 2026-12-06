#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SOURCE="$ROOT/web"
TARGET="$ROOT/native/macos/Sources/MarkdownReader/Resources/Web"

if command -v rsync >/dev/null 2>&1; then
  mkdir -p "$TARGET"
  rsync -a --delete --exclude='*.dmg' "$SOURCE/" "$TARGET/"
else
  rm -rf "$TARGET"
  mkdir -p "$(dirname "$TARGET")"
  cp -R "$SOURCE" "$TARGET"
  rm -f "$TARGET"/*.dmg
fi

for package in dompurify highlight.js markdown-it markdown-it-mark markdown-it-task-lists mermaid; do
  if [[ -f "$TARGET/vendor/$package/LICENSE" ]]; then
    case "$package" in
      highlight.js) license_name="LICENSE-highlightjs.txt" ;;
      *) license_name="LICENSE-$package.txt" ;;
    esac
    mv "$TARGET/vendor/$package/LICENSE" "$TARGET/vendor/$package/$license_name"
  fi
done
