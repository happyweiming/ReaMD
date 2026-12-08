# Contributing

## Development

- macOS: use `./scripts/build-mac-dmg.sh` with Swift and Xcode or Command Line Tools.
- Windows: use .NET 10 SDK and run `dotnet test windows/ReaMD.Tests/ReaMD.Tests.csproj` before publishing.
- Shared rendering changes live in `web/`; both native shells use those assets.

## Guidelines

- Keep the application read-only and local-first.
- Preserve CSP, DOMPurify and native resource-root checks.
- Add or update acceptance coverage for behavior changes.
- Do not commit build artifacts, secrets or user documents.

## Release

Create a `v*` tag after review. The prepare workflow builds and signs both platforms, generates update manifests and checksums, then creates a Draft Release. After the Windows and macOS update tests pass, run the `Publish approved ReaMD release` workflow through the `production` environment approval gate.

Update signing secrets:

- `SPARKLE_EDDSA_PRIVATE_KEY` and `REAMD_SPARKLE_PUBLIC_ED_KEY` use Base64-encoded raw 32-byte Ed25519 seeds/keys, not PEM.
- `WINDOWS_UPDATE_SIGNING_PRIVATE_KEY` is an OpenSSL Ed25519 PEM private key; its public key is embedded in the Windows app.
- macOS production releases also require Developer ID certificate secrets and notarization credentials configured before the release workflow can pass.

Protect `main` with required pull-request review and the `Build Windows app / Run Windows unit tests` and `Diagnose macOS app / Build and launch app` status checks. Dependabot and secret scanning should remain enabled.
