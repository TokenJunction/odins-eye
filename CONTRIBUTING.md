# Contributing to Odin's Eye

Thanks for helping. Odin's Eye is a small Manifest V3 extension: no build step,
no framework and no network calls. Keep patches small and in the same style as
the files around them.

## Ground rules

- **Private by design.** No network request, analytics, remote code, remote
  font or favicon lookup in the extension.
- **Click only.** No content script on page load. The popup reads a tab only
  after the person clicks **Scan this page**.
- **Least permissions.** Keep `activeTab`, `scripting` and `sidePanel` unless a
  change needs less. A new permission needs a clear reason in the pull request.
- **Public copy.** Use "ValhallaOS™ by Token Junction™". Never put personal
  names or home addresses in public copy. Never claim a test or store step that
  did not happen.
- **One accent.** Calm dark surfaces with gold `#d7b06a`.
- **Clean layout.** Extension files stay in `extension/`, docs at the root,
  tools in `tools/`, media for the store in `listing/` and zips in `dist/`.

## Before you open a pull request

1. Load `extension/` unpacked in Chrome or Edge from `chrome://extensions` or
   `edge://extensions` with **Developer mode** on.
2. Open a page with links. Click the Odin's Eye icon, then click **Scan this
   page**. Check the counts, filter, copy buttons, and both downloads.
3. If you change `extension/`, rebuild both zips: `node tools/package.mjs`.
4. Say what changed and how you checked it. A real toolbar click and the
   Firefox variant still need a manual check from time to time; say so in the
   pull request when you could not do it.

## Releases

The version lives in `extension/manifest.json`, `CHANGELOG.md` and the zip
names. Keep `CHANGELOG.md` current: add a line under `Unreleased` for each
change. Tag a release `v<version>` and attach both zips from `dist/` to the
GitHub release.
