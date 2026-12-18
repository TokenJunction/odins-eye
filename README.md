# Odin's Eye

Odin's Eye reads the page you are on and pulls out its article links cleanly.
It is free while in testing. No card, no account, no paid API. Made by
ValhallaOS™ by Token Junction™.

**Live page:** https://odins-eye.valos.live

**Download:** [Chrome and Edge zip (v0.1.0)](https://github.com/TokenJunction/odins-eye/releases/download/v0.1.0/odins-eye-0.1.0.zip) · [Firefox zip](https://github.com/TokenJunction/odins-eye/releases/download/v0.1.0/odins-eye-0.1.0-firefox.zip) · [Release notes](https://github.com/TokenJunction/odins-eye/releases/tag/v0.1.0)

**Demo video:** [Watch it on the page](https://odins-eye.valos.live/#demo) · [demo.mp4](https://odins-eye.valos.live/demo.mp4)

**Private by design:** Odin's Eye runs only in your browser. Nothing from the page is sent to our servers or anyone else. No analytics, no account and no remote code. Read the full [privacy statement](PRIVACY.md).

![Odin's Eye popup reading a local test page](listing/screenshot-1280x800.png)

## What it does

- Click the Odin's Eye icon, then click **Scan this page**. Nothing reads a page
  before that click.
- Reads the visible page, including a long chat answer, a news article, a guide
  or a card list, and finds every link with its anchor text. Bare `https://`
  URLs in the main text are found too.
- Cleans links: removes `utm_*`, `fbclid`, `gclid` and similar tracking
  parameters, drops URL fragments, removes `www.` for de-duplication, tidies
  relative links and sorts the remaining query parameters.
- Drops obvious junk: login, share, privacy and legal links, site headers, nav
  menus, footers, sidebars, breadcrumbs, share widgets, image and script files,
  same-page anchors, `javascript:` links and `mailto:` links unless they are
  useful.
- Gives every link a title from its anchor text, heading, image alt text, card
  heading or, as a last resort, the URL itself. It never makes a link up.
- De-duplicates and ranks links so descriptive content links come first.
- Shows **Found** (links seen on the page) and **Kept** (clean links in the
  list).
- Each row has a small local site mark, the title, the site name, the full URL
  on hover, and a checkbox. Use **Copy all**, **Copy selected**, **Copy as
  Markdown**, **Download CSV** or **Download JSON**. The filter box searches by
  title, site or URL.
- If nothing usable is found, the popup says **"No usable links on this page"**
  and shows no links.
- On a browser page, a store page or a protected page, the popup says plainly
  why it cannot be read and does not inject anything.
- Works in the 380 px popup and in a 390 px (or wider) side panel. In Chrome and
  Edge, the **Panel** button opens the side panel.

## Install for Chrome and Edge

One click: [download odins-eye-0.1.0.zip](https://github.com/TokenJunction/odins-eye/releases/download/v0.1.0/odins-eye-0.1.0.zip).
The package is also in [dist/odins-eye-0.1.0.zip](dist/odins-eye-0.1.0.zip).
It holds the extension files with `manifest.json` at the root of the zip.

1. Unzip the file into a new folder, for example `odins-eye`. Open the folder
   and check that `manifest.json` is directly inside it. Do not pick the zip
   itself in the next steps.
2. Open `chrome://extensions` in Chrome, or `edge://extensions` in Edge.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose the folder that holds `manifest.json`.
5. Pin **Odin's Eye** to the toolbar if you like. Open a page with articles or a
   long chat answer. Click the Odin's Eye icon, then click **Scan this page**.
6. Copy or download the links you want.

You can also load the ready folder [extension/](extension/) unpacked in step 4
without unzipping anything.

### Firefox

A Firefox manifest variant of the same code is in
[dist/odins-eye-0.1.0-firefox.zip](dist/odins-eye-0.1.0-firefox.zip) and on the
[release page](https://github.com/TokenJunction/odins-eye/releases/tag/v0.1.0).
It drops the `sidePanel` permission and `side_panel` entry and adds a Gecko
add-on id. In Firefox, open `about:debugging#/runtime/this-firefox`, choose
**Load Temporary Add-on**, and pick `manifest.json` inside the unzipped folder.
This package was not tested in Firefox yet.

## Privacy and permissions

- **Runs only on click.** The manifest has no `content_scripts` and no
  `host_permissions`. Nothing runs on any page until the person clicks
  **Scan this page** in the popup.
- **Permissions:** `activeTab` (read the current tab after the click),
  `scripting` (inject the packaged reader into that tab), and `sidePanel` (let
  the popup open the side panel). Chrome and Edge use all three; the Firefox
  variant uses `activeTab` and `scripting` only.
- **No network calls.** The extension has no `fetch`, no `XMLHttpRequest`, no
  `WebSocket`, no `sendBeacon`, no analytics SDK and no remote script. The
  content security policy is `script-src 'self'; object-src 'self'`.
- **No remote favicon lookups.** A small letter tile is drawn from the site's
  first letter and a local hash, so scanning a page does not tell linked sites
  that they were looked at.
- **No storage.** Scan results live in the open popup and are gone when it
  closes.
- **No user data collected.** Odin's Eye does not collect user data.

## Files

| Path | What it is |
| --- | --- |
| `README.md` | This file. |
| `PRIVACY.md` | The privacy statement. |
| `LICENSE` | MIT License for the extension, page, docs and tools. |
| `CONTRIBUTING.md` | Ground rules, test commands and release steps. |
| `CHANGELOG.md` | Version history; starts at 0.1.0. |
| `package.json` | Test and build scripts, with `jsdom` for the popup tests. |
| `.github/ISSUE_TEMPLATE/bug_report.yml` | GitHub issue form for bugs. |
| `.github/ISSUE_TEMPLATE/feature_request.yml` | GitHub issue form for feature requests. |
| `extension/manifest.json` | Manifest V3 package for Chrome and Edge. |
| `extension/popup.html` | The popup and side panel page. |
| `extension/popup.css` | Calm dark panel styles, one gold accent `#d7b06a`, 380 px popup and wider side panel layout. |
| `extension/popup.js` | Popup logic: scan on click, counts, list, filter, copy and download. |
| `extension/link-cleaner.js` | Pure link-cleaning library. No DOM and no network. |
| `extension/scanner.js` | Injected page reader. Collects visible links and calls the cleaner. |
| `extension/icons/icon-16.png` | 16 px toolbar icon (our own eye mark). |
| `extension/icons/icon-32.png` | 32 px icon. |
| `extension/icons/icon-48.png` | 48 px icon. |
| `extension/icons/icon-128.png` | 128 px icon. |
| `tests/link-cleaner.test.cjs` | Unit tests for the cleaner library. |
| `tests/scanner-samples.test.cjs` | Reader tests on the five saved page samples. |
| `tests/popup.test.cjs` | Popup tests in jsdom with a stub chrome API. |
| `tests/package.test.cjs` | Manifest, privacy, package, docs and listing checks. |
| `tests/fixtures/gemini-chat.html` | Saved sample: an AI chat answer with prose links. |
| `tests/fixtures/news-article.html` | Saved sample: a news article with nav, share tools and body links. |
| `tests/fixtures/link-list.html` | Saved sample: a card and list link page. |
| `tests/fixtures/tracking-dupes.html` | Saved sample: tracking parameters, duplicates, junk and same-page anchors. |
| `tests/fixtures/no-links.html` | Saved sample: a page with no usable links. |
| `tools/build-icons.mjs` | Draws the four PNG icons from our own eye geometry. |
| `tools/package.mjs` | Builds the Chrome/Edge zip and the Firefox variant zip. |
| `tools/capture-screenshot.mjs` | Captures the 1280 x 800 store screenshot from the local test page. |
| `tools/build-site-media.mjs` | Recaptures the product page popup, before/after screenshots and demo video with sound, poster and captions from the real extension. |
| `listing/store-listings.md` | Listing draft for Chrome Web Store and Edge Add-ons. |
| `listing/screenshot-1280x800.png` | Store screenshot: the real popup at 380 x 580 reading the local test page. |
| `dist/odins-eye-0.1.0.zip` | Loadable package for Chrome and Edge. |
| `dist/odins-eye-0.1.0-firefox.zip` | Firefox manifest variant of the same code. |

## The link cleaner library

`extension/link-cleaner.js` is a small module that works in the extension page,
the injected reader and Node. It uses only pure functions:

`cleanUrl`, `cleanMailto`, `isTrackingParam`, `isUsefulMailto`, `isJunkUrl`,
`isJunkText`, `isGenericText`, `looksLikeUrl`, `isSamePage`, `siteFromUrl`,
`titleFromUrl`, `extractLinks`, `toUrlList`, `toMarkdown`, `toCsv`, `toJson`
and `blockedPageReason`.

`extractLinks(candidates, { pageUrl })` returns `{ found, kept, links }`, where
each link is `{ title, url, site }`. It fails closed: no candidates, all junk
or all blocked input returns `{ found: N, kept: 0, links: [] }`. It never
creates a URL.

## Tests and tools

Run the tests from this folder:

```
npm install
node --test tests/*.test.cjs
```

The five saved samples are local HTML pages built for these tests; no live site
is fetched. Tests check:

- the cleaner's URL rules, tracking removal, junk removal, de-duplication,
  ranking, copy and download formats, and fail-closed behaviour;
- every saved sample, including count found vs count kept, exact kept URLs and
  titles, and the empty result on `no-links.html`;
- the popup with jsdom: no scan before click, active-tab injection, counts,
  rows, full URLs on hover, filter, select-all, copy buttons, CSV and JSON
  downloads, blocked-page messages, empty state and the side panel button;
- the package: manifest fields, the four icons, no remote code, no network API
  in extension code, no personal details, README files list, listing summary,
  screenshot size, zip contents, privacy statement and issue templates.

Rebuild the icons and zips after changes:

```
node tools/build-icons.mjs
node tools/package.mjs
```

Recapture the listing screenshot (needs Playwright's Chromium, installed with
`npx playwright install chromium`):

```
node tools/capture-screenshot.mjs
```

The capture serves `tests/fixtures/gemini-chat.html` on `127.0.0.1`, loads a
temporary copy of `extension/` whose only change is a localhost host permission
for the harness tab, clicks **Scan this page** in the real popup page at
380 x 580, and composes it with the test page into 1280 x 800. The shipped
extension is not changed by the capture.

`tools/build-site-media.mjs` recaptures the product page media from the real
extension and the local fixtures. It needs Playwright Chromium, `ffmpeg` and
`ffprobe`, and Piper with an English voice model.

## Store submission (not submitted)

Nothing has been submitted to any store, and no fee has been paid. The store
listing draft and privacy answer are in
[listing/store-listings.md](listing/store-listings.md).

- **Chrome Web Store:** one-time US$5 developer registration fee, paid at
  submission in the Chrome Web Store developer dashboard.
- **Microsoft Edge Add-ons:** no registration fee; a Microsoft Partner Center
  account is needed to publish.

## Licence

Odin's Eye is released under the MIT License (see `LICENSE`).
Copyright (c) 2026 TokenJunction.

ValhallaOS is operated by TokenJunction, a sole proprietor trading as
ValhallaOS, in Maryland, USA.
