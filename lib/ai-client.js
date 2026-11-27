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

  async function call(op, extra) {
    if (!runtime) throw new Error('This page is not running inside the extension.');
    const opened = await chrome.runtime.sendMessage({ type: 'fillup-ai-open' });
    if (!opened || !opened.ok) throw new Error((opened && opened.error) || 'The AI page could not be started.');
    // The hidden page may still be starting up: retry briefly until it answers.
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

  globalThis.FillupAI = {
    onIdle(fn) { idleFn = fn; },
    status: () => call('status'),
    async load(onProgress) {
      progressFn = onProgress || null;
      try { await call('load'); } finally { progressFn = null; }
    },
    unload: () => call('unload'),
    remove: () => call('remove'),
    async suggestSkills(text) { return (await call('suggestSkills', { text })).skills || []; },
  };
})();
