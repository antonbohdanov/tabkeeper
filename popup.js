/* TabKeeper — popup logic. */
"use strict";

const $ = (id) => document.getElementById(id);

async function currentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function refreshWhitelistButton() {
  const tab = await currentTab();
  const btn = $("whitelist-toggle");
  if (!tab.url || !/^https?:\/\//.test(tab.url)) {
    btn.disabled = true;
    btn.textContent = "✅ Whitelist (unavailable on this page)";
    return;
  }
  const host = TS.hostOf(tab.url);
  const wl = await TS.storeGet("whitelist");
  const on = host && wl.includes(host);
  btn.textContent = on
    ? `❌ Remove ${host} from whitelist`
    : `✅ Never suspend ${host || "this site"}`;
}

$("save-window").addEventListener("click", async () => {
  const name = prompt("Session name:", "Window from " + TS.fmtTime(Date.now()));
  if (name === null) return;
  const win = await chrome.windows.getCurrent();
  const session = await TS.captureWindow(win.id, name || "Untitled");
  if (!session.windows[0].tabs.length) { alert("No saveable tabs in this window."); return; }
  await TS.addSession(session, "manual save");
  window.close();
  chrome.tabs.create({ url: chrome.runtime.getURL("manager.html") });
});

$("suspend-tab").addEventListener("click", async () => {
  const tab = await currentTab();
  const wl = await TS.storeGet("whitelist");
  if (!tab.url || tab.url.startsWith("chrome") || TS.isWhitelisted(tab.url, wl)) {
    alert("This tab cannot be suspended (internal page or whitelisted site).");
    return;
  }
  await chrome.tabs.update(tab.id, { url: TS.suspendUrl(tab.url, tab.title) });
  window.close();
});

$("suspend-others").addEventListener("click", async () => {
  const cur = await currentTab();
  const wl = await TS.storeGet("whitelist");
  const tabs = await chrome.tabs.query({ windowId: cur.windowId });
  for (const t of tabs) {
    if (t.id === cur.id || !t.url || t.url.startsWith("chrome") || TS.isWhitelisted(t.url, wl)) continue;
    await chrome.tabs.update(t.id, { url: TS.suspendUrl(t.url, t.title) });
  }
  window.close();
});

$("whitelist-toggle").addEventListener("click", async () => {
  const tab = await currentTab();
  const host = TS.hostOf(tab.url || "");
  if (!host) return;
  let wl = await TS.storeGet("whitelist");
  wl = wl.includes(host) ? wl.filter((h) => h !== host) : wl.concat(host);
  await TS.storeSet("whitelist", wl);
  refreshWhitelistButton();
});

$("open-manager").addEventListener("click", () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("manager.html") });
  window.close();
});

let searchTimer = null;
$("search").addEventListener("input", (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => runSearch(e.target.value.trim()), 200);
});

async function runSearch(q) {
  const box = $("search-results");
  box.innerHTML = "";
  if (q.length < 2) return;
  const low = q.toLowerCase();
  const openTabs = await chrome.tabs.query({});
  const open = openTabs.filter((t) =>
    ((t.title || "") + " " + (t.url || "")).toLowerCase().includes(low) &&
    t.url && !t.url.startsWith("chrome://"));
  const sessions = await TS.storeGet("sessions");
  const saved = [];
  for (const s of sessions) {
    for (const w of s.windows) {
      for (const t of w.tabs) {
        if ((t.title + " " + t.url).toLowerCase().includes(low)) saved.push({ ...t, session: s.name });
      }
    }
  }
  const row = (label, title, url, onclick) => {
    const div = document.createElement("div");
    div.className = "sr-row";
    div.innerHTML = `<span class="sr-badge">${label}</span><span class="sr-title"></span>`;
    div.querySelector(".sr-title").textContent = title;
    div.title = url;
    div.addEventListener("click", onclick);
    box.appendChild(div);
  };
  open.slice(0, 8).forEach((t) =>
    row("open", t.title || t.url, t.url, () => {
      chrome.tabs.update(t.id, { active: true });
      chrome.windows.update(t.windowId, { focused: true });
      window.close();
    }));
  saved.slice(0, 12).forEach((t) =>
    row(t.session, t.title, t.url, () => {
      chrome.tabs.create({ url: t.url });
      window.close();
    }));
  if (!open.length && !saved.length) {
    box.innerHTML = '<div class="sr-empty">Nothing found</div>';
  }
}

refreshWhitelistButton();
