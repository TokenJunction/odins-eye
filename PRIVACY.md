# Odin's Eye privacy statement

Odin's Eye does not collect user data. It runs only in your browser. It makes no network calls. It has no
server, no account, no analytics and no remote code. Nothing from the page
leaves the browser.

## What it reads

Nothing runs on a page until you click the Odin's Eye icon and then click
**Pick links on this page** or **Read all links**.

- **Pick links** adds one left-click listener to the current tab. It reads the
  link target and visible text of the one link or element you click. It uses
  the page's own scroll and rectangle only to outline that element and scroll it
  into view. Press Esc or right click to stop picking.
- **Read all links** reads the visible page once and finds its links.

On a browser page, a store page or a protected page, the popup says plainly why
it cannot read the page and does not inject anything.

## What it sends

Nothing. Odin's Eye makes no network calls. It does not load remote images,
fonts, scripts or favicons. Nothing from the page leaves the browser.

## What it stores

Nothing. Cards in the on-page feed live only in the open page. Scan results
live only in the open popup. They are gone when the page reloads or the popup
closes. The extension does not use browser storage, cookies or a remote favicon
lookup.

## Permissions

| Permission | Why Odin's Eye needs it |
| --- | --- |
| `activeTab` | Reads the current tab only after the person clicks the extension and then clicks **Pick links on this page** or **Read all links**. |
| `scripting` | Runs the packaged picker or page reader in that tab on that click. No content script runs by default. |
| `sidePanel` | Lets the person open the same popup page in the browser side panel. Chrome and Edge only; the Firefox variant does not request it. |

Host permissions: none. Remote code: no. Tracking: none. Account required: no.

## Contact

Questions or reports: open an issue at
https://github.com/TokenJunction/odins-eye/issues or
https://gitlab.com/valos1/odins-eye/-/issues

ValhallaOS is operated by TokenJunction, a sole proprietor trading as
ValhallaOS, in Maryland, USA.
