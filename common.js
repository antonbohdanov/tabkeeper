/* TabKeeper — shared storage and session helpers.
   Included as a plain script on extension pages (popup, manager, suspended). */
"use strict";

const TS = {};

TS.DEFAULTS = {
  sessions: [],        // [{id, name, createdAt, updatedAt, windows:[{tabs:[{url,title,favIconUrl}]}]}]
  backups: [],         // [{at, reason, sessions}] — version history, capped at TS.MAX_BACKUPS
  whitelist: [],       // hosts that must never be suspended
  settings: { autoSaveMinutes: 30, autoSaveEnabled: true }
};

TS.MAX_BACKUPS = 15;
TS.MAX_AUTO_SESSIONS = 30;

TS.uid = function () {
  return "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
};

TS.storeGet = function (key) {
  return new Promise((resolve) => {
    chrome.storage.local.get(key, (res) => {
      const v = res[key];
      resolve(v === undefined ? TS.DEFAULTS[key] : v);
    });
  });
};

TS.storeSet = function (key, value) {
  return new Promise((resolve) => chrome.storage.local.set({ [key]: value }, resolve));
};

/* Snapshot of all open windows as a session object. */
TS.captureAllWindows = async function (name) {
  const wins = await chrome.windows.getAll({ populate: true, windowTypes: ["normal"] });
  const windows = wins.map((w) => ({
    tabs: (w.tabs || [])
      .filter((t) => t.url && !t.url.startsWith("chrome://") && !t.url.startsWith("chrome-extension://"))
      .map((t) => ({ url: t.url, title: t.title || t.url, favIconUrl: t.favIconUrl || "" }))
  })).filter((w) => w.tabs.length > 0);
  const now = Date.now();
  return { id: TS.uid(), name, createdAt: now, updatedAt: now, windows, auto: !!name && name.startsWith("Autosave") };
};

/* Snapshot of a single window. */
TS.captureWindow = async function (windowId, name) {
  const w = await chrome.windows.get(windowId, { populate: true });
  const tabs = (w.tabs || [])
    .filter((t) => t.url && !t.url.startsWith("chrome://") && !t.url.startsWith("chrome-extension://"))
    .map((t) => ({ url: t.url, title: t.title || t.url, favIconUrl: t.favIconUrl || "" }));
  const now = Date.now();
  return { id: TS.uid(), name, createdAt: now, updatedAt: now, windows: [{ tabs }], auto: false };
};

/* Save a session + automatically take a versioned backup of the whole set. */
TS.addSession = async function (session, reason) {
  const sessions = await TS.storeGet("sessions");
  sessions.unshift(session);
  await TS.makeBackup(sessions, reason || "перед сохранением сессии");
  await TS.storeSet("sessions", sessions);
};

TS.makeBackup = async function (sessions, reason) {
  const backups = await TS.storeGet("backups");
  backups.unshift({ at: Date.now(), reason, sessions: JSON.parse(JSON.stringify(sessions)) });
  while (backups.length > TS.MAX_BACKUPS) backups.pop();
  await TS.storeSet("backups", backups);
};

TS.fmtTime = function (ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/* --- Import --- */

/* OneTab: lines "url | title", groups separated by blank lines. */
TS.importOneTab = function (text) {
  const groups = [];
  let current = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      if (current.length) { groups.push(current); current = []; }
      continue;
    }
    const m = line.match(/^(https?:\/\/\S+)(?:\s*\|\s*(.+))?$/);
    if (m) current.push({ url: m[1], title: (m[2] || m[1]).trim(), favIconUrl: "" });
  }
  if (current.length) groups.push(current);
  if (!groups.length) return null;
  const now = Date.now();
  return {
    id: TS.uid(), name: "OneTab import", createdAt: now, updatedAt: now, auto: false,
    windows: groups.map((tabs) => ({ tabs }))
  };
};

/* Session Buddy JSON: array of windows {links:[{url,title}]} or {windows:[...]}.
   Also accepts its text export (Title:/URL: pairs) and plain URL lists. */
TS.importSessionBuddy = function (text) {
  const trimmed = text.trim();
  const now = Date.now();
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const data = JSON.parse(trimmed);
      const wins = Array.isArray(data) ? data : (data.windows || []);
      const windows = wins.map((w) => ({
        tabs: (w.links || w.tabs || [])
          .map((l) => ({ url: l.url, title: l.title || l.url, favIconUrl: "" }))
          .filter((t) => t.url && /^https?:\/\//.test(t.url))
      })).filter((w) => w.tabs.length > 0);
      if (!windows.length) return null;
      return { id: TS.uid(), name: "Session Buddy import", createdAt: now, updatedAt: now, auto: false, windows };
    } catch (e) { return null; }
  }
  // Text format: "Title:" and "URL:" lines; fallback — any http(s) lines.
  const urls = trimmed.split(/\r?\n/).map((l) => l.trim())
    .map((l) => { const m = l.match(/^(?:URL:\s*)?(https?:\/\/\S+)$/i); return m && m[1]; })
    .filter(Boolean).map((u) => ({ url: u, title: u, favIconUrl: "" }));
  if (!urls.length) return null;
  return { id: TS.uid(), name: "Session Buddy import", createdAt: now, updatedAt: now, auto: false, windows: [{ tabs: urls }] };
};

/* --- Export --- */

TS.exportJSON = function (sessions) {
  return JSON.stringify({ app: "TabKeeper", version: 1, exportedAt: new Date().toISOString(), sessions }, null, 2);
};

/* Netscape Bookmark File — importable as bookmarks in any browser. */
TS.exportBookmarksHTML = function (sessions) {
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  let out = "<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV=\"Content-Type\" CONTENT=\"text/html; charset=UTF-8\">\n<TITLE>TabKeeper</TITLE>\n<H1>TabKeeper</H1>\n<DL><p>\n";
  for (const s of sessions) {
    out += `  <DT><H3>${esc(s.name)} (${TS.fmtTime(s.createdAt)})</H3>\n  <DL><p>\n`;
    for (const w of s.windows) {
      for (const t of w.tabs) out += `    <DT><A HREF="${esc(t.url)}">${esc(t.title)}</A>\n`;
    }
    out += "  </DL><p>\n";
  }
  out += "</DL><p>\n";
  return out;
};

TS.downloadText = function (filename, text, mime) {
  const blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
};

/* --- Suspending --- */

TS.hostOf = function (url) {
  try { return new URL(url).hostname; } catch (e) { return ""; }
};

TS.isWhitelisted = function (url, whitelist) {
  const host = TS.hostOf(url);
  if (!host) return true; // leave internal pages alone
  return whitelist.some((p) => host === p || host.endsWith("." + p));
};

TS.suspendUrl = function (url, title) {
  return chrome.runtime.getURL("suspended.html") +
    "?u=" + encodeURIComponent(url) + "&t=" + encodeURIComponent(title || url);
};
