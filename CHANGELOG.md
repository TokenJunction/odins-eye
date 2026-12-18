# Changelog

All notable changes to Odin's Eye are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- Moved the public page to https://odin.valos.live. The old odins-eye host now
  only redirects there.
- Added a public GitLab copy at https://gitlab.com/valos1/odins-eye and a row
  for Odin's Eye on https://links.valos.live.
- Added left-click pick mode: one click outlines the picked element with a
  short gold wand tap, scrolls it into view, captures the cleaned href or plain
  text and never follows the link. Escape or right click stops picking.
- Added the calm plain-text card feed with Copy -> Copied, swipe or tap
  Keep/Drop and a card count.
- Added real Chromium tests against the unzipped published package.
- Rebuilt the demo video, poster, captions, page simulation and screenshots to
  show the highlight, Copy and swipe feed.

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
- Unit, saved-sample, jsdom popup and package tests.
- Store listing draft and 1280 x 800 store screenshot in `listing/`.
- Fork-ready documents: MIT `LICENSE`, `CONTRIBUTING.md`, this changelog and
  issue templates in `.github/ISSUE_TEMPLATE/`.
- Public repository at https://github.com/TokenJunction/odins-eye and release
  v0.1.0 with both zips attached.
- Product page at https://odin.valos.live (the old odins-eye host redirects)
  with real popup and card feed screenshots, a real-extension demo video with
  sound, poster and captions, a before/after slider and a live click, copy and
  swipe simulation.
- Left-click picker with gold outline, wand-tap highlight, plain-text card
  feed, Copy -> Copied, swipe or tap Keep/Drop, and Esc or right click cancel.
- Public copy at https://github.com/TokenJunction/odins-eye and
  https://gitlab.com/valos1/odins-eye, plus a link tree row at
  https://links.valos.live.

### Known limits

- Not submitted to Chrome Web Store, Microsoft Edge Add-ons or Firefox
  Add-ons.
- The Firefox variant is not tested in Firefox.
- A real toolbar-click `activeTab` grant is not automated headlessly. Tests and
  capture tools use a temporary localhost host permission for the harness tab.
