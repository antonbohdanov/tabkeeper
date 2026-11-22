# TabKeeper — tabs & sessions

Local-first tab and session manager for Chrome (Manifest V3).

**Principles:** no accounts, no servers, your data never leaves your machine. The extension requests **no host permissions at all**. Fully open source — audit it yourself.

## Features

- **Sessions**: save a window or all windows as a named session, restore in a couple of clicks.
- **Autosave**: periodic snapshot of all windows (configurable, default 30 minutes).
- **Versioned backups**: a full snapshot of all sessions is taken before every change (last 15 kept). Download any version as JSON or roll back with one click.
- **Export**: JSON and a bookmarks HTML file (Netscape format, importable into any browser).
- **Import**: OneTab (its `url | title` text export), Session Buddy (JSON or text export), and TabKeeper's own exports.
- **Tab suspending**: manual suspend, suspend all in window, per-site whitelist. Suspended tabs are replaced by a lightweight placeholder page.
- **Search**: across open and saved tabs, from the popup and the manager page.

## Screenshots

![Session manager](screenshots/store-manager.png)
![Suspended tab](screenshots/store-suspended.png)

## Install

1. Download and unpack the zip (or clone this repo).
2. Open `chrome://extensions`.
3. Enable "Developer mode" (top right).
4. Click "Load unpacked" and select the folder.

## Data storage

Everything lives in `chrome.storage.local` — on your disk, inside your Chrome profile. The extension makes no network requests.

## License

MIT.
