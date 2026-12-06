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

Create a `v*` tag after review. The release workflow builds both platforms, runs Windows tests, generates checksums and publishes the release.
