# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.2] - 2026-12-26

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

### Fixed

- Memory growth: date formatters are now built once and reused instead of at every call.

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

## [1.1.0] - 2026-12-17

### Added

- First version of the LichtBlick integration (Germany, cloud): one device per electricity contract with the current, next, average, lowest and highest quarter-hour price.
- Scene triggers `price_below_threshold` and `tomorrow_prices_available`, scene action `refresh_prices`, dashboard widget `prices`, and a "Test the LichtBlick login" button.
- Documentation in English, French, German and Spanish.

### Fixed

- Manifest: the e-mail field uses the `string` type (`text` is not accepted by the store).

### Changed

- The SDK `@gladysassistant/integration-sdk` is at its latest version (0.16.1, unchanged).

### Removed

- The demo devices, scenes, widget and weather driver of the template.

[Unreleased]: https://github.com/gboulvin/gladys-lichtblick/compare/v1.1.2...HEAD
[1.1.2]: https://github.com/gboulvin/gladys-lichtblick/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/gboulvin/gladys-lichtblick/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-lichtblick/releases/tag/v1.1.0
