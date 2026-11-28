// Fillup AI client for the profile page. The model itself lives in the hidden
// AI page (offscreen.html); this file only passes messages to it.
(function () {
  if (globalThis.FillupAI) return;
  let progressFn = null;
  let idleFn = null;

  const runtime = globalThis.chrome && chrome.runtime && chrome.runtime.onMessage ? chrome.runtime : null;
  if (runtime) {
    runtime.onMessage.addListener((m) => {
      if (!m || m.type !== 'fillup-ai-event') return;
      if (m.event === 'progress' && progressFn) progressFn(m.p, m.text);
      if (m.event === 'idle' && idleFn) idleFn();
    });
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // The hidden page may still be starting up: retry briefly until it answers.
  // The background uses this too, after opening the page itself.
  async function ask(op, extra) {
    for (let i = 0; ; i++) {
      try {
        const r = await chrome.runtime.sendMessage(Object.assign({ type: 'fillup-ai', target: 'offscreen', op }, extra || {}));
        if (!r) throw new Error('No answer from the AI page.');
        if (!r.ok) throw Object.assign(new Error(r.error || 'The AI model failed.'), { final: true });
        return r;
      } catch (e) {
        if (e.final || i >= 15) throw e;
        await wait(200);
      }
    }
  }

  async function call(op, extra) {
    if (!runtime) throw new Error('This page is not running inside the extension.');
    const opened = await chrome.runtime.sendMessage({ type: 'fillup-ai-open' });
    if (!opened || !opened.ok) throw new Error((opened && opened.error) || 'The AI page could not be started.');
    return ask(op, extra);
  }

  const OFFSCREEN = { permissions: ['offscreen'] };
  // Tells the background a fill may ask the model, so it never starts the AI page for nothing.
  const mark = (on) => (on ? chrome.storage.local.set({ fillupAiDownloaded: true }) : chrome.storage.local.remove('fillupAiDownloaded'));

  globalThis.FillupAI = {
    ask,
    onIdle(fn) { idleFn = fn; },
    // Asks for the permission the hidden AI page needs. Call it straight from a
    // click, before any other await, because Chrome only grants it during one.
    allow: () => chrome.permissions.request(OFFSCREEN),
    // Without the permission the AI page has never run, so nothing is downloaded.
    // Whether this computer can run the model is found out on download.
    async status() {
      if (runtime && !(await chrome.permissions.contains(OFFSCREEN))) return { ok: true, supported: true, downloaded: false, loaded: false };
      const st = await call('status');
      if (st.downloaded) await mark(true);   // also covers a model downloaded before this flag existed
      return st;
    },
    async load(onProgress) {
      progressFn = onProgress || null;
      try { await call('load'); } finally { progressFn = null; }
      await mark(true);
    },
    unload: () => call('unload'),
    async remove() {
      await call('remove');
      await mark(false);
      await chrome.permissions.remove(OFFSCREEN);
    },
    async suggestSkills(text) { return (await call('suggestSkills', { text })).skills || []; },
  };
})();
