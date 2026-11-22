/* TabKeeper — session manager page. */
"use strict";

const $ = (id) => document.getElementById(id);
let filterQuery = "";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function match(q, t) {
  return !q || (t.title + " " + t.url).toLowerCase().includes(q);
}

/* ---------- Rendering ---------- */

async function render() {
  const q = filterQuery.toLowerCase();
  await renderOpen(q);
  await renderSessions(q);
  await renderBackups();
  await renderSettings();
}

async function renderOpen(q) {
  const box = $("open-list");
  box.innerHTML = "";
  const wins = await chrome.windows.getAll({ populate: true, windowTypes: ["normal"] });
  const wl = await TS.storeGet("whitelist");
  for (const w of wins) {
    const tabs = (w.tabs || []).filter((t) => t.url && !t.url.startsWith("chrome://") && match(q, { title: t.title || "", url: t.url }));
    if (!tabs.length) continue;
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `<div class="card-head"><b>Window</b> · ${tabs.length} tabs
      <span class="spacer"></span>
      <button data-act="save-window">💾 save as session</button>
      <button data-act="suspend-window">😴 suspend all</button></div>
      <ul class="tabs"></ul>`;
    const ul = card.querySelector("ul");
    for (const t of tabs) {
      const li = document.createElement("li");
      const suspended = t.url.startsWith(chrome.runtime.getURL("suspended.html"));
      li.innerHTML = `${t.favIconUrl ? `<img class="fav" src="${esc(t.favIconUrl)}">` : ""}
        <span class="t-title">${esc(t.title || t.url)}${suspended ? " 😴" : ""}</span>
        <button data-act="go">↗</button>
        ${suspended ? "" : '<button data-act="suspend">😴</button>'}`;
      li.querySelector('[data-act="go"]').addEventListener("click", () => {
        chrome.tabs.update(t.id, { active: true });
        chrome.windows.update(t.windowId, { focused: true });
      });
      const sb = li.querySelector('[data-act="suspend"]');
      if (sb) sb.addEventListener("click", async () => {
        if (TS.isWhitelisted(t.url, wl)) { alert("This site is whitelisted."); return; }
        await chrome.tabs.update(t.id, { url: TS.suspendUrl(t.url, t.title) });
        render();
      });
      ul.appendChild(li);
    }
    card.querySelector('[data-act="save-window"]').addEventListener("click", async () => {
      const name = prompt("Session name:", "Window from " + TS.fmtTime(Date.now()));
      if (name === null) return;
      const session = await TS.captureWindow(w.id, name || "Untitled");
      if (session.windows[0].tabs.length) { await TS.addSession(session, "manual save"); render(); }
    });
    card.querySelector('[data-act="suspend-window"]').addEventListener("click", async () => {
      let n = 0;
      for (const t of tabs) {
        if (t.url.startsWith("chrome") || TS.isWhitelisted(t.url, wl)) continue;
        await chrome.tabs.update(t.id, { url: TS.suspendUrl(t.url, t.title) });
        n++;
      }
      if (n) render();
    });
    box.appendChild(card);
  }
  if (!box.children.length) box.innerHTML = '<div class="empty">No open tabs match the filter.</div>';
}

async function renderSessions(q) {
  const box = $("sessions-list");
  box.innerHTML = "";
  const sessions = await TS.storeGet("sessions");
  for (const s of sessions) {
    const count = s.windows.reduce((n, w) => n + w.tabs.length, 0);
    const visibleWindows = s.windows
      .map((w) => ({ tabs: w.tabs.filter((t) => match(q, t)) }))
      .filter((w) => w.tabs.length);
    if (q && !visibleWindows.length && !s.name.toLowerCase().includes(q)) continue;
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `<div class="card-head">
      <b>${esc(s.name)}</b> · ${count} tabs · ${TS.fmtTime(s.createdAt)}
      <span class="spacer"></span>
      <button data-act="restore">↩ Restore</button>
      <button data-act="rename">✏</button>
      <button data-act="del">🗑</button></div>
      <ul class="tabs"></ul>`;
    const ul = card.querySelector("ul");
    for (const w of visibleWindows) {
      for (const t of w.tabs) {
        const li = document.createElement("li");
        li.innerHTML = `${t.favIconUrl ? `<img class="fav" src="${esc(t.favIconUrl)}">` : ""}
          <span class="t-title">${esc(t.title)}</span><button data-act="open">↗</button>`;
        li.querySelector('[data-act="open"]').addEventListener("click", () => chrome.tabs.create({ url: t.url }));
        ul.appendChild(li);
      }
    }
    card.querySelector('[data-act="restore"]').addEventListener("click", async () => {
      for (const w of s.windows) {
        const win = await chrome.windows.create({ url: w.tabs[0].url });
        for (const t of w.tabs.slice(1)) await chrome.tabs.create({ windowId: win.id, url: t.url, active: false });
      }
    });
    card.querySelector('[data-act="rename"]').addEventListener("click", async () => {
      const name = prompt("New name:", s.name);
      if (!name) return;
      const all = await TS.storeGet("sessions");
      const target = all.find((x) => x.id === s.id);
      if (target) { target.name = name; target.updatedAt = Date.now(); await TS.makeBackup(all, "rename"); await TS.storeSet("sessions", all); render(); }
    });
    card.querySelector('[data-act="del"]').addEventListener("click", async () => {
      if (!confirm(`Delete session "${s.name}"? You can roll back via backup versions.`)) return;
      const all = await TS.storeGet("sessions");
      await TS.makeBackup(all, "before delete");
      await TS.storeSet("sessions", all.filter((x) => x.id !== s.id));
      render();
    });
    box.appendChild(card);
  }
  if (!box.children.length) box.innerHTML = '<div class="empty">No sessions yet. Save the current window with the button above.</div>';
}

async function renderBackups() {
  const box = $("backups-list");
  box.innerHTML = "";
  const backups = await TS.storeGet("backups");
  backups.forEach((b) => {
    const count = b.sessions.reduce((n, s) => n + s.windows.reduce((m, w) => m + w.tabs.length, 0), 0);
    const row = document.createElement("div");
    row.className = "backup-row";
    row.innerHTML = `<span>${TS.fmtTime(b.at)} — ${esc(b.reason)} (${b.sessions.length} sessions, ${count} tabs)</span>
      <button data-act="dl">⬇ JSON</button><button data-act="restore">↩ Roll back</button>`;
    row.querySelector('[data-act="dl"]').addEventListener("click", () =>
      TS.downloadText(`tabkeeper-backup-${b.at}.json`, TS.exportJSON(b.sessions), "application/json"));
    row.querySelector('[data-act="restore"]').addEventListener("click", async () => {
      if (!confirm(`Roll back all sessions to the version from ${TS.fmtTime(b.at)}? The current state will be kept as another version.`)) return;
      const current = await TS.storeGet("sessions");
      await TS.makeBackup(current, "before rollback");
      await TS.storeSet("sessions", JSON.parse(JSON.stringify(b.sessions)));
      render();
    });
    box.appendChild(row);
  });
  if (!backups.length) box.innerHTML = '<div class="empty">No versions yet — they appear after the first save.</div>';
}

async function renderSettings() {
  const settings = (await TS.storeGet("settings")) || TS.DEFAULTS.settings;
  $("autosave-enabled").checked = settings.autoSaveEnabled;
  $("autosave-min").value = settings.autoSaveMinutes;
  const wl = await TS.storeGet("whitelist");
  $("whitelist-view").textContent = wl.length ? wl.join(", ") : "empty";
}

/* ---------- Toolbar actions ---------- */

$("search").addEventListener("input", (e) => {
  filterQuery = e.target.value.trim();
  render();
});

$("save-all").addEventListener("click", async () => {
  const name = prompt("Session name:", "All windows from " + TS.fmtTime(Date.now()));
  if (name === null) return;
  const session = await TS.captureAllWindows(name || "Untitled");
  if (!session.windows.length) { alert("No saveable tabs."); return; }
  await TS.addSession(session, "manual save");
  render();
});

$("export-json").addEventListener("click", async () => {
  const sessions = await TS.storeGet("sessions");
  TS.downloadText("tabkeeper-export.json", TS.exportJSON(sessions), "application/json");
});

$("export-bookmarks").addEventListener("click", async () => {
  const sessions = await TS.storeGet("sessions");
  TS.downloadText("tabkeeper-bookmarks.html", TS.exportBookmarksHTML(sessions), "text/html");
});

$("import-btn").addEventListener("click", () => $("import-file").click());
$("import-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const text = await file.text();
  const session = TS.importOneTab(text) || TS.importSessionBuddy(text);
  if (!session) {
    // Maybe a TabKeeper export of our own
    try {
      const data = JSON.parse(text);
      if (data.app === "TabKeeper" && Array.isArray(data.sessions)) {
        const sessions = await TS.storeGet("sessions");
        await TS.makeBackup(sessions, "before import");
        await TS.storeSet("sessions", data.sessions.concat(sessions));
        render();
        alert(`Imported sessions: ${data.sessions.length}`);
        return;
      }
    } catch (err) { /* not JSON */ }
    alert("Format not recognized. Supported: OneTab export (text), Session Buddy export (JSON or text), TabKeeper export (JSON).");
    return;
  }
  await TS.addSession(session, "import");
  render();
  const count = session.windows.reduce((n, w) => n + w.tabs.length, 0);
  alert(`Imported ${count} tabs into session "${session.name}".`);
  e.target.value = "";
});

$("autosave-enabled").addEventListener("change", saveSettings);
$("autosave-min").addEventListener("change", saveSettings);
async function saveSettings() {
  const settings = {
    autoSaveEnabled: $("autosave-enabled").checked,
    autoSaveMinutes: Math.max(5, Math.min(240, parseInt($("autosave-min").value, 10) || 30))
  };
  await TS.storeSet("settings", settings);
  chrome.runtime.sendMessage({ type: "reset-alarm" });
}

// Search from popup: manager.html?q=...
const initialQ = new URLSearchParams(location.search).get("q");
if (initialQ) { filterQuery = initialQ; $("search").value = initialQ; }
render();
