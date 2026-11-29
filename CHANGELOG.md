# Changelog

All notable changes to `@evoclock/pi-bowerbird` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.3.3] - 2026-11-29

### Changed
- Write default HTML styles, scripts, and theme-specific minimap images as sibling files for a strict CSP that allows only same-origin style, script, font, and image. Keep standalone SVG styles and opt-in font embedding; mechanically externalize the committed gallery without regenerating diagram markup ([#44](https://github.com/evoclock/pi-bowerbird/pull/44)).
- Bundle Geist Sans WOFF2 fonts and their OFL license. HTML and the committed gallery use local font assets instead of a font CDN; `--embed-font` remains opt-in ([#43](https://github.com/evoclock/pi-bowerbird/pull/43)).

## [0.3.2] - 2026-11-22

### Fixed
- Accept TLC DOT rank groups and subgraph attribute lines so `bowerbird verify` no longer marks finished runs incomplete ([#41](https://github.com/evoclock/pi-bowerbird/pull/41)).

## [0.3.1] - 2026-11-22

### Changed
- Document the composition map layout contract and strict validation workflow in the skill and README ([#39](https://github.com/evoclock/pi-bowerbird/pull/39)).
- Make the README's model verification guidance easier to scan ([#38](https://github.com/evoclock/pi-bowerbird/pull/38)).

## [0.3.0] - 2026-11-14

### Added
- Planned-work importer for task ledgers ([#17](https://github.com/evoclock/pi-bowerbird/pull/17)), incremental updates that preserve source documents ([#20](https://github.com/evoclock/pi-bowerbird/pull/20)), and a file API for deterministic hooks ([#21](https://github.com/evoclock/pi-bowerbird/pull/21)).
- Fail-closed TLA+/TLC input and Java preflight ([#22](https://github.com/evoclock/pi-bowerbird/pull/22)); pinned TLC runner with bounded raw evidence ([#23](https://github.com/evoclock/pi-bowerbird/pull/23)).
- Typed TLC exploration evidence ([#25](https://github.com/evoclock/pi-bowerbird/pull/25)) and projection of finite outcomes to flat evidence charts ([#26](https://github.com/evoclock/pi-bowerbird/pull/26)).
- Finite outcome report and CLI ([#27](https://github.com/evoclock/pi-bowerbird/pull/27)), separate multi-rule diagnostics ([#28](https://github.com/evoclock/pi-bowerbird/pull/28)), and temporal and deadlock witnesses ([#29](https://github.com/evoclock/pi-bowerbird/pull/29)).
- Explicit disclosure of reductions, exploration boundaries, and chart omissions ([#31](https://github.com/evoclock/pi-bowerbird/pull/31)).
- Opt-in trusted executable view mappings give display cards separate identities from concrete TLC fingerprints, retain every aggregate arrow and witness path, and distinguish sourced `breaks` from mixed-membership `mayBreak` marks ([#35](https://github.com/evoclock/pi-bowerbird/pull/35)).
- Standalone isometric composition maps with version and input-SHA provenance markers ([#32](https://github.com/evoclock/pi-bowerbird/pull/32)); composition schema documentation and the `validate` guard ([#32](https://github.com/evoclock/pi-bowerbird/pull/32)); flat-to-composition migration guide ([#33](https://github.com/evoclock/pi-bowerbird/pull/33)).
- Composition maps now produce ordinary linked overview and group diagrams plus standalone click-through flat and isometric HTML; the older single-file custom composition page is deprecated. Use `--out <dir>` ([#36](https://github.com/evoclock/pi-bowerbird/pull/36)). Standalone composition opens in light mode with filled category planes while keeping both theme and flat fill controls.
- Optional trusted region mappings preserve observed joint states and parallel replay arrows without inventing independent execution or implementation defects ([#37](https://github.com/evoclock/pi-bowerbird/pull/37)).

### Fixed
- Concurrent TLC checks no longer race over extracted standard modules in the shared JVM temporary directory, and metadata polling tolerates files that TLC removes during a snapshot. Incomplete or invalid checks still fail closed.

## [0.2.0] - 2026-11-12

### Added
- HTML embeds a local Geist font when `--embed-font` is set ([#9](https://github.com/evoclock/pi-bowerbird/pull/9)).
- Per-diagram renderer extensions with validation, normalisation, layout, SVG, and HTML hooks ([#11](https://github.com/evoclock/pi-bowerbird/pull/11)).
- Flat diagrams support one level of parent zone groups ([#12](https://github.com/evoclock/pi-bowerbird/pull/12)).
- Supplied evidence marks render independently of build status ([#13](https://github.com/evoclock/pi-bowerbird/pull/13)).
- Extension-owned input fields can be registered per scope ([#14](https://github.com/evoclock/pi-bowerbird/pull/14)).
- Flat diagrams label named parallel sibling regions without implying execution order ([#15](https://github.com/evoclock/pi-bowerbird/pull/15)).

### Fixed
- Diagram checks and render outcomes report failures reliably and avoid partial output ([#10](https://github.com/evoclock/pi-bowerbird/pull/10)).

## [0.1.2] - 2026-10-27

### Added
- Light-mode flat diagrams offer dots-only category indicators by default or category-filled cards through `meta.lightFlatFill`, `--light-flat-fill dots|filled`, and the HTML toolbar ([#7](https://github.com/evoclock/pi-bowerbird/pull/7)).
- Rendering and export write both flat and isometric diagrams by default; `--view flat|iso` or `meta.view` limits output to one view ([#7](https://github.com/evoclock/pi-bowerbird/pull/7)).
- Buildkite mac-mini CI pipeline for `npm test` ([#1](https://github.com/evoclock/pi-bowerbird/pull/1)).

### Removed
- The earlier `categoryFillParity` / `--category-fill-parity` fill control is no longer supported; callers receive a migration error pointing to `lightFlatFill` ([#5](https://github.com/evoclock/pi-bowerbird/pull/5), [#7](https://github.com/evoclock/pi-bowerbird/pull/7)).

### Fixed
- Isometric interactive focus/selection ring now follows the node slab outline instead of the SVG `<g>` bounding box (Kris Adamatzky, [#2](https://github.com/evoclock/pi-bowerbird/pull/2)).
- Render tests use `fileURLToPath` so temp paths work on Windows (Kris Adamatzky, [#3](https://github.com/evoclock/pi-bowerbird/pull/3)).
- HTML node details drawer dismisses on outside click without breaking the close control or reopening ([#5](https://github.com/evoclock/pi-bowerbird/pull/5)).

## [0.1.1] - 2026-10-23

### Added
- Theme-aware isometric architecture example and Pi npm package install docs (see [v0.1.1 release](https://github.com/evoclock/pi-bowerbird/releases/tag/v0.1.1)).

[0.3.3]: https://github.com/evoclock/pi-bowerbird/compare/v0.3.2...v0.3.3
[0.3.2]: https://github.com/evoclock/pi-bowerbird/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/evoclock/pi-bowerbird/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/evoclock/pi-bowerbird/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/evoclock/pi-bowerbird/compare/v0.1.2...v0.2.0
[0.1.2]: https://github.com/evoclock/pi-bowerbird/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/evoclock/pi-bowerbird/releases/tag/v0.1.1
