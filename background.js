// Fillup background: runs a fill when the toolbar button (or Alt+Shift+F) is used.
// There is no network code anywhere in this extension.
importScripts('lib/vault.js', 'content/rules.js');

chrome.runtime.onInstalled.addListener((d) => {
  if (d.reason === 'install') chrome.runtime.openOptionsPage();
});

chrome.action.onClicked.addListener((tab) => {
  fill(tab).catch((e) => flag(tab.id, 'Fillup hit a problem: ' + (e && e.message ? e.message : e)));
});

function flag(tabId, title) {
  chrome.action.setBadgeBackgroundColor({ color: '#b9423a', tabId });
  chrome.action.setBadgeText({ text: '!', tabId });
  chrome.action.setTitle({ title, tabId });
}

function inject(target, files, func, args) {
  return chrome.scripting.executeScript({ target, files })
    .then(() => chrome.scripting.executeScript({ target, func, args: args || [] }));
}

async function fill(tab) {
  const st = await Vault.status();
  if (!st.exists || !st.unlocked) {
    chrome.runtime.openOptionsPage();
    return;
  }
  const profile = await Vault.getProfile();
  let resume = null;
  if (profile.defaultResumeId) {
    try { resume = await Vault.getResume(profile.defaultResumeId); } catch (e) { resume = null; }
  }
  const data = { profile, resume };
  const files = ['content/rules.js', 'content/filler.js'];
  const run = (d) => globalThis.__fillup.run(d);

  let frames;
  try {
    frames = await inject({ tabId: tab.id, allFrames: true }, files, run, [data]);
  } catch (e) {
    try {
      frames = await inject({ tabId: tab.id }, files, run, [data]);
    } catch (e2) {
      flag(tab.id, 'Fillup cannot run on this page');
      return;
    }
  }
  chrome.action.setBadgeText({ text: '', tabId: tab.id });

  const report = { items: [], already: 0 };
  for (const f of frames || []) {
    if (!f.result) continue;
    report.already += f.result.already || 0;
    for (const it of f.result.items) report.items.push(Object.assign({ frameId: f.frameId }, it));
  }
  await inject({ tabId: tab.id }, ['content/panel.js'], (r) => globalThis.__fillupPanel.show(r), [report]);
}

// Messages from the report panel on the page.
chrome.runtime.onMessage.addListener((msg, sender, send) => {
  if (!msg || msg.type !== 'fillup' || !sender.tab || sender.id !== chrome.runtime.id) return;
  const tabId = sender.tab.id;
  (async () => {
    if (msg.action === 'options') {
      chrome.runtime.openOptionsPage();
      return { ok: true };
    }
    if (msg.action === 'undo') {
      await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        func: () => (globalThis.__fillup ? globalThis.__fillup.undo() : false),
      });
      return { ok: true };
    }
    if (msg.action === 'jump') {
      await chrome.scripting.executeScript({
        target: { tabId, frameIds: [msg.frameId || 0] },
        func: (fid) => (globalThis.__fillup ? globalThis.__fillup.jump(fid) : false),
        args: [msg.fid],
      });
      return { ok: true };
    }
    if (msg.action === 'learn') {
      const frames = await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        func: () => (globalThis.__fillup ? globalThis.__fillup.collectTyped() : []),
      });
      const typed = frames.flatMap((f) => f.result || []);
      const profile = await Vault.getProfile();
      let saved = 0;
      for (const t of typed) {
        const q = FillupRules.norm(t.q);
        if (!q) continue;
        const old = profile.custom.find((c) => FillupRules.norm(c.q) === q);
        if (old) {
          if (old.a === t.a) continue;
          old.a = t.a;
        } else {
          profile.custom.push({ q: t.q, a: t.a });
        }
        saved++;
      }
      if (saved) await Vault.saveProfile(profile);
      return { ok: true, saved };
    }
    return { ok: false };
  })().then(send, (e) => send({ ok: false, error: String(e && e.message ? e.message : e) }));
  return true;
});
