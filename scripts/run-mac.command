#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CONFIG="${CONFIG:-release}"
export CONFIG

"$ROOT/scripts/build-mac-dmg.sh"
open "$ROOT/build/MarkdownReader.app"
