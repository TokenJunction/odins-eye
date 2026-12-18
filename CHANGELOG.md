# Changelog

All notable changes to Odin's Eye are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-17

### Added

- Manifest V3 extension for Chrome and Edge, plus a Firefox manifest variant
  built by `tools/package.mjs`.
- Popup and side panel: scan on click, Found and Kept counts, clean link list,
  filter, row checkboxes, select all, copy all, copy selected, copy as Markdown,
  download CSV and JSON, and honest blocked-page and empty-page states.
- `extension/link-cleaner.js`: tracking-parameter removal, duplicate merging,
  junk removal, ranking, Markdown / CSV / JSON export and fail-closed
  extraction.
- `extension/scanner.js`: visible-page link reader, injected only after a
  click.
- Packaged release zips: `dist/odins-eye-0.1.0.zip` and
  `dist/odins-eye-0.1.0-firefox.zip`.
- Store screenshot in `listing/`.
- MIT `LICENSE`, `PRIVACY.md`, `CONTRIBUTING.md`, this changelog and issue
  templates in `.github/ISSUE_TEMPLATE/`.
- Public repository at https://github.com/TokenJunction/odins-eye and release
  v0.1.0 with both zips attached.
- Product page at https://odins-eye.valos.live with real popup and before/after
  screenshots, a real-extension demo video with sound, poster and captions, a
  before/after slider and a live one-click simulation.

### Known limits

- Not submitted to Chrome Web Store, Microsoft Edge Add-ons or Firefox
  Add-ons.
- The Firefox variant is not tested in Firefox.
