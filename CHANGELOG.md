# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

## [1.1.0] - 2026-12-01

### Added

- First version of the Klereo integration, created from the Gladys JavaScript template.
- Klereo Connect cloud client (login, pools, probes, outputs) and one Gladys device per pool: water, air and technical room temperature, pH, redox and filter pressure sensors, plus switches for lighting, filtration, heating and auxiliaries.
- Scene trigger `alert_raised`, scene actions `set_output` and `refresh_pool`, dashboard widget `pool_status`, and a "Test the connection" button.
- Manifest texts, messages and documentation in English, French, German and Spanish.

### Changed

- `@gladysassistant/integration-sdk` checked against the latest version (0.16.1, already installed).

### Removed

- The template demo devices, the Open-Meteo weather example and their scenes, widget, tests and documentation.

[Unreleased]: https://github.com/gboulvin/gladys-klereo/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-klereo/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-klereo/releases/tag/v1.1.0
