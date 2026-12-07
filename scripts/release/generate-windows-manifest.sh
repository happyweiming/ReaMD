#!/bin/bash
set -euo pipefail

if [[ $# -ne 4 ]]; then
  echo "用法: $0 <version> <release-tag> <package-path> <output-dir>" >&2
  exit 2
fi

VERSION="$1"
RELEASE_TAG="$2"
PACKAGE_PATH="$3"
OUTPUT_DIR="$4"

if [[ ! -f "$PACKAGE_PATH" ]]; then
  echo "找不到 Windows 更新包：$PACKAGE_PATH" >&2
  exit 1
fi

if [[ -z "${WINDOWS_UPDATE_SIGNING_PRIVATE_KEY_FILE:-}" || ! -f "$WINDOWS_UPDATE_SIGNING_PRIVATE_KEY_FILE" ]]; then
  echo "Windows 更新清单私钥文件未配置。" >&2
  exit 1
fi

mkdir -p "$OUTPUT_DIR"
PACKAGE_NAME="$(basename "$PACKAGE_PATH")"
PACKAGE_SHA256="$(sha256sum "$PACKAGE_PATH" | awk '{print $1}')"
MANIFEST_PATH="$OUTPUT_DIR/windows-update-manifest.json"
SIGNATURE_PATH="$OUTPUT_DIR/windows-update-manifest.json.sig"
PUBLIC_KEY_PATH="$(mktemp)"

cleanup() {
  rm -f "$PUBLIC_KEY_PATH"
}
trap cleanup EXIT

printf '%s' "{\"schemaVersion\":\"readmd.windows-update/1\",\"channel\":\"stable\",\"releaseTag\":\"${RELEASE_TAG}\",\"version\":\"${VERSION}\",\"packageFileName\":\"${PACKAGE_NAME}\",\"packageSha256\":\"${PACKAGE_SHA256}\",\"keyId\":\"readmd-windows-2026-12\"}" > "$MANIFEST_PATH"

openssl pkeyutl -sign -inkey "$WINDOWS_UPDATE_SIGNING_PRIVATE_KEY_FILE" -rawin -in "$MANIFEST_PATH" -out "$SIGNATURE_PATH"
openssl pkey -in "$WINDOWS_UPDATE_SIGNING_PRIVATE_KEY_FILE" -pubout -out "$PUBLIC_KEY_PATH"
openssl pkeyutl -verify -pubin -inkey "$PUBLIC_KEY_PATH" -rawin -in "$MANIFEST_PATH" -sigfile "$SIGNATURE_PATH"
