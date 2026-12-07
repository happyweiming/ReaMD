#!/bin/bash
set -euo pipefail

required=(
  MACOS_DEVELOPER_ID_P12_BASE64
  MACOS_CERTIFICATE_PASSWORD
  MACOS_DEVELOPER_ID_NAME
)
for name in "${required[@]}"; do
  if [[ -z "${!name:-}" ]]; then
    echo "缺少 macOS 签名配置：$name" >&2
    exit 1
  fi
done

SIGNING_DIR="$(mktemp -d)"
KEYCHAIN_PATH="$SIGNING_DIR/readmd-signing.keychain"
KEYCHAIN_PASSWORD="$(uuidgen)"
CERTIFICATE_PATH="$SIGNING_DIR/developer-id.p12"

cleanup_source() {
  rm -f "$CERTIFICATE_PATH"
}
trap cleanup_source EXIT

security create-keychain -p "$KEYCHAIN_PASSWORD" "$KEYCHAIN_PATH"
security set-keychain-settings -lut 21600 "$KEYCHAIN_PATH"
security unlock-keychain -p "$KEYCHAIN_PASSWORD" "$KEYCHAIN_PATH"

KEYCHAIN_SEARCH_LIST=("$KEYCHAIN_PATH")
while IFS= read -r existing_keychain; do
  [[ -n "$existing_keychain" ]] && KEYCHAIN_SEARCH_LIST+=("$existing_keychain")
done < <(security list-keychains -d user | tr -d '"')
security list-keychains -d user -s "${KEYCHAIN_SEARCH_LIST[@]}"

printf '%s' "$MACOS_DEVELOPER_ID_P12_BASE64" | base64 --decode > "$CERTIFICATE_PATH"
security import "$CERTIFICATE_PATH" \
  -k "$KEYCHAIN_PATH" \
  -P "$MACOS_CERTIFICATE_PASSWORD" \
  -T /usr/bin/codesign \
  -T /usr/bin/security
security set-key-partition-list -S "apple-tool:,apple:,codesign:" -s -k "$KEYCHAIN_PASSWORD" "$KEYCHAIN_PATH" >/dev/null

export REAMD_MAC_CODE_SIGN_IDENTITY="$MACOS_DEVELOPER_ID_NAME"
