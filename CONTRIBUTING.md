# Contributing

## Development

- macOS: use `./scripts/build-mac-dmg.sh` with Swift and Xcode or Command Line Tools.
- Shared rendering changes live in `web/`; both native shells use those assets.

## Guidelines

- Keep the application read-only and local-first.
- Preserve CSP, DOMPurify and native resource-root checks.
- Add or update acceptance coverage for behavior changes.
- Do not commit build artifacts, secrets or user documents.

## Release

Create a `v*` tag after review. The prepare workflow builds and signs the macOS DMG and generates checksums, then creates a Draft Release. Run the `Publish approved ReaMD release` workflow through the `production` environment approval gate.

Update signing secrets:

- macOS production releases also require Developer ID certificate secrets and notarization credentials configured before the release workflow can pass.

Protect `main` with required pull-request review and the `diagnose-app` status check. Dependabot and secret scanning should remain enabled.
