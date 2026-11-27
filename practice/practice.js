// Connects the practice application to Fillup when it is opened from the
// extension. Opened as a plain file (as in the tests) it does nothing.
(function () {
  if (!globalThis.chrome || !chrome.runtime || !chrome.runtime.id || !chrome.tabs) return;
  let myTab = null;
  chrome.tabs.getCurrent((t) => { myTab = t ? t.id : null; });

  // The background cannot inject scripts into an extension page, so it asks this
  // page to run Fillup's functions, which it loads itself.
  chrome.runtime.onMessage.addListener((m, sender, send) => {
    if (!m || m.type !== 'fillup-practice' || m.tabId !== myTab || sender.id !== chrome.runtime.id) return;
    if (m.fn === 'ping') { send({ practice: true }); return; }
    const panel = m.fn.startsWith('panel.');
    const obj = panel ? globalThis.__fillupPanel : globalThis.__fillup;
    const name = panel ? m.fn.slice(6) : m.fn;
    Promise.resolve(obj && obj[name] ? obj[name](...(m.args || [])) : null)
      .then((r) => send(r === undefined ? null : r), (e) => send({ ok: false, why: String((e && e.message) || e) }));
    return true;
  });

  const btn = document.getElementById('practice-fill');
  btn.hidden = false;
  document.getElementById('practice-keys').hidden = false;
  btn.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'fillup', action: 'fill' }));
})();
