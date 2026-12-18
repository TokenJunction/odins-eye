# Odin's Eye privacy statement

Odin's Eye is a browser extension made by ValhallaOS™ by Token Junction™.
ValhallaOS is operated by TokenJunction, a sole proprietor trading as
ValhallaOS, in Maryland, USA.

Odin's Eye does not collect user data.

## What it reads

Odin's Eye reads the visible page in the current tab only when the person
clicks the extension icon and then clicks **Scan this page**. It does not run
on any page before that click.

## What it sends

Nothing. Odin's Eye makes no network calls. It has no server, no account, no
analytics and no remote code. Nothing from the page leaves the browser.

## What it stores

Nothing. Scan results live in the open popup. They are gone when the popup
closes. The extension does not use browser storage, cookies or a remote
favicon lookup.

## Permissions

| Permission | Why Odin's Eye needs it |
| --- | --- |
| `activeTab` | Reads the current tab only after the person clicks the extension and then clicks **Scan this page**. |
| `scripting` | Runs the packaged page reader in that tab on that click. No content script runs by default. |
| `sidePanel` | Lets the person open the same popup page in the browser side panel. Chrome and Edge only; the Firefox variant does not request it. |

Host permissions: none. Remote code: no. Tracking: none. Account required: no.

## Contact

Questions or reports: open an issue at
https://github.com/TokenJunction/odins-eye/issues
