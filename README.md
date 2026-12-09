# TabKeeper — tabs & sessions

Local-first tab and session manager for Chrome (Manifest V3).

**Principles:** no accounts, no publisher server, no analytics. Your sessions stay on your machine and are never sent to us. The extension requests **no host permissions at all**; the only network requests are ordinary image loads for tab favicons, described under Data storage. Fully open source — audit it yourself.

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

Everything lives in `chrome.storage.local` — on your disk, inside your Chrome profile. TabKeeper sends nothing to a publisher server: there is no backend, no account and no telemetry.

One thing does touch the network: the manager page shows the favicon of each open and saved tab when its image address is available, and Chrome loads those images from the sites themselves. Those sites can see an ordinary image request, including your IP address and the usual request headers. Version 0.1.1 has no setting to turn favicons off.

## License

MIT.
