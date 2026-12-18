# Odin's Eye

Odin's Eye is a small browser extension that picks links on any page and keeps
the good ones. Click a link and it lands in a calm card feed. Copy it, swipe or
tap to keep or drop it, and you never leave the page. It also reads every clean
link on a page on demand.

It is free while in testing. No card, no account, no paid API. Made by
ValhallaOS™ by Token Junction™.

**Live page:** https://odin.valos.live

**Code:** [GitHub](https://github.com/TokenJunction/odins-eye) · [GitLab](https://gitlab.com/valos1/odins-eye)

**Download:** [Chrome and Edge zip (v0.1.0)](https://github.com/TokenJunction/odins-eye/releases/download/v0.1.0/odins-eye-0.1.0.zip) · [Firefox zip](https://github.com/TokenJunction/odins-eye/releases/download/v0.1.0/odins-eye-0.1.0-firefox.zip) · [GitHub release notes](https://github.com/TokenJunction/odins-eye/releases/tag/v0.1.0) · [GitLab release](https://gitlab.com/valos1/odins-eye/-/releases/v0.1.0)

**Demo video:** [Watch it on the page](https://odin.valos.live/#demo) · [demo.mp4](https://odin.valos.live/demo.mp4)

**Private by design:** Odin's Eye runs only in your browser. Nothing from the page is sent to our servers or anyone else. No analytics, no account and no remote code. Read the full [privacy statement](PRIVACY.md).

![Odin's Eye popup reading a local test page](listing/screenshot-1280x800.png)

## What it does

### Pick links with a left click

- Click the Odin's Eye icon, then click **Pick links on this page**. Nothing runs
  on a page before that click.
- A card feed opens on the page and pick mode turns on. A soft outline follows
  the pointer.
- Click a link or any part of the page once. That is the whole gesture. Odin's
  Eye scrolls the part into view if needed, puts a clear gold outline around it,
  gives it a short gold wand-tap flash, and adds a plain text card to the feed.
- For a link, the card holds the link target (`href`) as one link, ready to
  copy and paste. Tracking tags are removed and relative links are made whole.
  The click never opens the link and never takes you off the page.
- For a plain element, the card holds its text and says it has no link.
- Each card is plain text. There is no anchor to click, so a feed click can
  never take you away from the page.
- **Copy** puts the link on the clipboard and the button says **Copied**.
- **Swipe right** a card or tap **Keep** to keep it. **Swipe left** a card or tap
  **Drop** to drop it. The feed counts what you kept and dropped.
- Press **Esc** or use a **right click** to stop picking. Your cards stay in the
  feed. Click **Pick more** to pick again, or close the feed with the close
  button.

### Read all links on a page

- Click **Read all links**. Odin's Eye reads the visible page, including a long
  chat answer, a news article, a guide or a card list, and finds every link with
  its anchor text. Bare `https://` URLs in the main text are found too.
- Cleans links: removes `utm_*`, `fbclid`, `gclid` and similar tracking
  parameters, drops URL fragments, removes `www.` for de-duplication, tidies
  relative links and sorts the remaining query parameters.
- Drops obvious junk: login, share, privacy and legal links, site headers, nav
  menus, footers, sidebars, breadcrumbs, share widgets, image and script files,
  same-page anchors, `javascript:` links and `mailto:` links unless they are
  useful.
- Gives every link a title from its anchor text, heading, image alt text, card
  heading or, as a last resort, the URL itself. It never makes a link up.
- Shows **Found** (links seen on the page) and **Kept** (clean links in the
  list). Use **Copy all**, **Copy selected**, **Copy as Markdown**,
  **Download CSV** or **Download JSON**.
- If nothing usable is found, the popup says **"No usable links on this page"**
  and shows no links.
- On a browser page, a store page or a protected page, the popup says plainly
  why it cannot be read and does not inject anything.
- Works in the 380 px popup and in a 390 px (or wider) side panel. In Chrome and
  Edge, the **Panel** button opens the side panel.

## Privacy and permissions

Odin's Eye does not collect user data. It runs only in your browser. Nothing
from the page is sent to our servers or anyone else. It uses `activeTab`,
`scripting` and `sidePanel` (Chrome and Edge only) and asks for no host
permissions. See [PRIVACY.md](PRIVACY.md).

## Install for Chrome and Edge

One click: [download odins-eye-0.1.0.zip](https://github.com/TokenJunction/odins-eye/releases/download/v0.1.0/odins-eye-0.1.0.zip)
(a copy is also on the [GitLab release](https://gitlab.com/valos1/odins-eye/-/releases/v0.1.0)).
It holds the extension files with `manifest.json` at the root of the zip.

1. Unzip the file into a new folder, for example `odins-eye`. Open the folder
   and check that `manifest.json` is directly inside it. Do not pick the zip
   itself in the next steps.
2. Open `chrome://extensions` in Chrome, or `edge://extensions` in Edge.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose the folder that holds `manifest.json`.
5. Pin **Odin's Eye** to the toolbar if you like. Open a page with links. Click
   the Odin's Eye icon, then click **Pick links on this page**. Click a link on
   the page. Copy, keep or drop its card. Press Esc to stop picking.
6. Or click **Read all links** in the popup to copy or download the whole list.

You can also load the ready folder [extension/](extension/) unpacked in step 4
without unzipping anything.

### Firefox

A Firefox manifest variant of the same code is on the
[release page](https://github.com/TokenJunction/odins-eye/releases/tag/v0.1.0)
([direct download](https://github.com/TokenJunction/odins-eye/releases/download/v0.1.0/odins-eye-0.1.0-firefox.zip)).
It drops the `sidePanel` permission and `side_panel` entry and adds a Gecko
add-on id. In Firefox, open `about:debugging#/runtime/this-firefox`, click
**Load Temporary Add-on**, and pick `manifest.json` inside the unzipped folder.
The Firefox build is included but is not tested in Firefox yet.

## Files

| File | What it is |
| --- | --- |
| `README.md` | This file. |
| `PRIVACY.md` | The privacy statement. |
| `LICENSE` | MIT License for the extension, page, docs and tools. |
| `CONTRIBUTING.md` | Ground rules, build steps and manual checks. |
| `CHANGELOG.md` | Version history; starts at 0.1.0. |
| `package.json` | Build and package scripts. |
| `.github/ISSUE_TEMPLATE/bug_report.yml` | Issue form for bugs. |
| `.github/ISSUE_TEMPLATE/feature_request.yml` | Issue form for feature requests. |
| `extension/manifest.json` | Manifest V3 package for Chrome and Edge. |
| `extension/popup.html` | The popup and side panel page. |
| `extension/popup.css` | Calm dark panel styles, one gold accent `#d7b06a`, 380 px popup and wider side panel layout. |
| `extension/popup.js` | Popup logic: start pick mode, read all links, counts, list, filter, copy and download. |
| `extension/picker.js` | Injected left-click picker and calm card feed. Gold outline, copy, swipe or tap keep/drop. |
| `extension/link-cleaner.js` | Pure link-cleaning library. No DOM and no network. |
| `extension/scanner.js` | Injected page reader for Read all links. Collects visible links and calls the cleaner. |
| `extension/icons/icon-16.png` | 16 px toolbar icon (our own eye mark). |
| `extension/icons/icon-32.png` | 32 px icon. |
| `extension/icons/icon-48.png` | 48 px icon. |
| `extension/icons/icon-128.png` | 128 px icon. |
| `tools/build-icons.mjs` | Draws the four PNG icons from our own eye geometry. |
| `tools/package.mjs` | Builds the Chrome/Edge zip and the Firefox variant zip. |
| `tools/build-site-media.mjs` | Rebuilds the demo video, poster, captions and page images from the real extension. |
| `tests/browser-capture.test.cjs` | Real Chromium tests that unzip the published package and click a test page. |
| `listing/screenshot-1280x800.png` | Store screenshot: the real popup and card feed on a local test page. |

## Build and package

No build step is needed to run the extension. To rebuild the icons and both
zips after a change:

```
node tools/build-icons.mjs
node tools/package.mjs
```

`node tools/package.mjs` writes `dist/odins-eye-0.1.0.zip` and
`dist/odins-eye-0.1.0-firefox.zip`. The release workflow builds the same two
zips and attaches them to each GitHub Release. The GitLab release carries the
same two zips.

Run the tests:

```
node --test tests/link-cleaner.test.cjs tests/scanner-samples.test.cjs tests/popup.test.cjs tests/package.test.cjs
npx playwright install chromium
node --test tests/browser-capture.test.cjs
```

The browser tests unzip `dist/odins-eye-0.1.0.zip` and load the shipped
`link-cleaner.js` and `picker.js` from that package into real Chromium. They
click a normal link, a button-styled link, a link inside a paragraph, an image
link with no text, a plain element and a far link that needs scrolling. They
check the gold outline, the captured href, that the page never navigates, that
the real clipboard holds the link, that Copy shows **Copied**, that swipe and
tap keep/drop work, and that Esc and right click stop picking.

To load the extension by hand, open `chrome://extensions` or `edge://extensions`,
turn on **Developer mode**, click **Load unpacked**, and pick the `extension/`
folder. Open a page with links, click the Odin's Eye icon, then click **Pick
links on this page** and click a few links. Try **Copy**, **Keep**, **Drop**,
swipe, **Esc**, and right click. Then try **Read all links** for the scan list.

## Licence

Odin's Eye is released under the MIT License (see `LICENSE`).
Copyright (c) 2026 TokenJunction.

ValhallaOS is operated by TokenJunction, a sole proprietor trading as
ValhallaOS, in Maryland, USA.
