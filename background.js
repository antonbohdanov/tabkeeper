/* TabKeeper — background service worker: periodic session autosave. */
importScripts("common.js");

chrome.runtime.onInstalled.addListener(async () => {
  const settings = await TS.storeGet("settings");
  if (!settings) await TS.storeSet("settings", TS.DEFAULTS.settings);
  setupAlarm();
});

chrome.runtime.onStartup.addListener(setupAlarm);

async function setupAlarm() {
  const settings = (await TS.storeGet("settings")) || TS.DEFAULTS.settings;
  await chrome.alarms.clear("autosave");
  if (settings.autoSaveEnabled) {
    chrome.alarms.create("autosave", {
      delayInMinutes: settings.autoSaveMinutes,
      periodInMinutes: settings.autoSaveMinutes
    });
  }
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== "autosave") return;
  const settings = (await TS.storeGet("settings")) || TS.DEFAULTS.settings;
  if (!settings.autoSaveEnabled) return;
  const session = await TS.captureAllWindows("Autosave " + TS.fmtTime(Date.now()));
  if (!session.windows.length) return;
  const sessions = await TS.storeGet("sessions");
  sessions.unshift(session);
  // Cap the number of autosave sessions
  let auto = 0;
  const kept = [];
  for (const s of sessions) {
    if (s.auto) { auto++; if (auto > TS.MAX_AUTO_SESSIONS) continue; }
    kept.push(s);
  }
  await TS.makeBackup(kept, "autosave");
  await TS.storeSet("sessions", kept);
});

// The manager asks us to recreate the alarm after settings change
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === "reset-alarm") {
    setupAlarm().then(() => sendResponse({ ok: true }));
    return true;
  }
});
