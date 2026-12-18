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

A Firefox manifest variant of the same code is on the
[release page](https://github.com/TokenJunction/odins-eye/releases/tag/v0.1.0)
([direct download](https://github.com/TokenJunction/odins-eye/releases/download/v0.1.0/odins-eye-0.1.0-firefox.zip)).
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
| `CONTRIBUTING.md` | Ground rules, build steps and manual checks. |
| `CHANGELOG.md` | Version history; starts at 0.1.0. |
| `package.json` | Build and package scripts. |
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
| `tools/build-icons.mjs` | Draws the four PNG icons from our own eye geometry. |
| `tools/package.mjs` | Builds the Chrome/Edge zip and the Firefox variant zip. |
| `listing/screenshot-1280x800.png` | Store screenshot: the real popup at 380 x 580 reading the local test page. |

## Build and package

No build step is needed to run the extension. To rebuild the icons and both
zips after a change:

```
node tools/build-icons.mjs
node tools/package.mjs
```

`node tools/package.mjs` writes `dist/odins-eye-0.1.0.zip` and
`dist/odins-eye-0.1.0-firefox.zip`. The release workflow builds the same two
zips and attaches them to each GitHub Release, so the `dist/` folder is not
committed to this repository.

To load the extension by hand, open `chrome://extensions` or `edge://extensions`,
turn on **Developer mode**, click **Load unpacked**, and pick the `extension/`
folder. Open a page with links, click the Odin's Eye icon, then click **Scan this
page**. Check the counts, filter, copy and download buttons, and the empty and
blocked-page messages.

## Licence

Odin's Eye is released under the MIT License (see `LICENSE`).
Copyright (c) 2026 TokenJunction.

ValhallaOS is operated by TokenJunction, a sole proprietor trading as
ValhallaOS, in Maryland, USA.
