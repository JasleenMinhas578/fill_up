// Fillup report panel: shown on the page after a fill. Lives in a closed shadow
// root so the page's own scripts and styles cannot read or restyle it.
(function () {
  if (globalThis.__fillupPanel) return;
  let host = null;

  const CSS = `
    :host { all: initial; }
    .box { width: 336px; max-height: 82vh; display: flex; flex-direction: column; background: #fff; color: #1d212b;
      font: 13.5px/1.45 "Avenir Next", "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif;
      border: 1px solid #1f37a6; border-radius: 6px; box-shadow: 0 10px 34px rgba(18, 28, 84, .28); overflow: hidden; }
    header { display: flex; align-items: center; padding: 11px 10px 11px 16px; background: #1f37a6; color: #fff; }
    header b { flex: 1; font-size: 17px; font-weight: 700; letter-spacing: -0.02em; }
    header b::after { content: ""; display: block; width: 34px; height: 4px; margin-top: 2px; background: #ffe66d; transform: rotate(-1.2deg); }
    .x { border: 0; background: none; font-size: 20px; line-height: 1; cursor: pointer; color: #fff; padding: 2px 8px; border-radius: 4px; }
    .x:hover { background: rgba(255, 255, 255, .16); }
    .stats { display: grid; grid-template-columns: repeat(3, 1fr); border-bottom: 1px solid #c3cad9; }
    .stat { padding: 10px 6px 9px; text-align: center; color: #5d6577; font-size: 12px; border-left: 1px solid #e3e7f0; }
    .stat:first-child { border-left: 0; }
    .stat b { display: block; font-size: 22px; font-weight: 700; line-height: 1.1; color: #1d212b; font-variant-numeric: tabular-nums; }
    .stat.check b { width: fit-content; margin: 0 auto; padding: 0 6px; background: linear-gradient(transparent 55%, #ffe66d 55%); }
    .also { padding: 7px 16px; color: #5d6577; font-size: 12.5px; border-bottom: 1px solid #e3e7f0; }
    .list { overflow: auto; }
    details { border-bottom: 1px solid #e3e7f0; }
    summary { cursor: pointer; padding: 9px 16px; font-weight: 650; color: #1f37a6; }
    summary:hover { background: #f3f5fb; }
    .dot { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 8px; }
    .item { display: block; width: 100%; text-align: left; border: 0; background: none; padding: 6px 16px 6px 34px;
      cursor: pointer; font: inherit; color: inherit; }
    .item:hover, .item:focus-visible { background: #f3f5fb; outline: 0; }
    .item span { display: block; color: #1f37a6; font-size: 12.5px; font-weight: 500; overflow-wrap: anywhere; }
    .none .item span { color: #8a5a00; }
    footer { display: flex; flex-wrap: wrap; gap: 7px; padding: 12px 16px 6px; }
    footer button { font: inherit; font-size: 13px; font-weight: 600; padding: 5px 11px; border: 1.5px solid #1f37a6; border-radius: 6px;
      background: #fff; color: #1f37a6; cursor: pointer; }
    footer button:hover { background: #e8ecfb; }
    footer button:disabled { opacity: .5; cursor: default; }
    .note { padding: 4px 16px 12px; color: #5d6577; font-size: 12.5px; }
  `;

  function el(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'onclick') e.addEventListener('click', v);
      else e.setAttribute(k, v);
    }
    for (const k of kids) if (k) e.append(k);
    return e;
  }

  const send = (action, extra) => new Promise((res) => {
    try {
      chrome.runtime.sendMessage(Object.assign({ type: 'fillup', action }, extra || {}), (r) => {
        void chrome.runtime.lastError;
        res(r || { ok: false });
      });
    } catch (e) { res({ ok: false }); }
  });

  function group(title, color, items, open, cls) {
    if (!items.length) return null;
    const d = el('details', open ? { open: '', class: cls || '' } : { class: cls || '' });
    const s = el('summary', {});
    const dot = el('span', { class: 'dot' });
    dot.style.background = color;
    s.append(dot, `${title} (${items.length})`);
    d.append(s);
    for (const it of items) {
      const b = el('button', { class: 'item', title: 'Go to this field', onclick: () => send('jump', { frameId: it.frameId, fid: it.fid }) });
      b.append(it.label, el('span', { text: it.detail }));
      d.append(b);
    }
    return d;
  }

  function show(r) {
    close();
    host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;top:12px;right:12px;z-index:2147483647;';
    const sh = host.attachShadow({ mode: 'closed' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    sh.adoptedStyleSheets = [sheet];

    const by = (s) => r.items.filter((i) => i.status === s);
    const filled = by('filled'), check = by('check'), none = by('none');
    const note = el('div', { class: 'note', text: 'Nothing was submitted. Review the form, then submit it yourself.' });
    const stat = (n, label, cls) => {
      const s = el('div', { class: 'stat ' + cls });
      s.append(el('b', { text: String(n) }), label);
      return s;
    };

    const list = el('div', { class: 'list' },
      group('Check these', '#f2c200', check, true),
      group('Not filled', '#b93426', none, true, 'none'),
      group('Filled', '#1e8e5a', filled, false));
    if (!r.items.length) list.append(el('div', { class: 'also', text: r.already ? 'Every field here already has a value.' : 'No form fields found on this page.' }));

    const undoBtn = el('button', { text: 'Undo fill', onclick: async () => { await send('undo'); note.textContent = 'Fill undone.'; undoBtn.disabled = true; } });
    const learnBtn = el('button', {
      text: 'Save answers I typed',
      title: 'Saves what you typed into the "Not filled" fields, so Fillup can fill them next time',
      onclick: async () => {
        const res = await send('learn');
        note.textContent = res.ok ? (res.saved ? `Saved ${res.saved} answer${res.saved === 1 ? '' : 's'} to your profile.`
          : 'Nothing new to save: type into the "Not filled" fields first.') : 'Could not save. Is Fillup unlocked?';
      },
    });

    sh.append(el('div', { class: 'box' },
      el('header', {}, el('b', { text: 'Fillup' }), el('button', { class: 'x', title: 'Close', text: '×', onclick: close })),
      el('div', { class: 'stats' }, stat(filled.length, 'filled', 'ok'), stat(check.length, 'to check', 'check'), stat(none.length, 'not filled', 'no')),
      r.already ? el('div', { class: 'also', text: `${r.already} field${r.already === 1 ? '' : 's'} already had a value and ${r.already === 1 ? 'was' : 'were'} left alone.` }) : null,
      list,
      el('footer', {}, undoBtn, none.length ? learnBtn : null, el('button', { text: 'Edit profile', onclick: () => send('options') })),
      note));
    document.documentElement.append(host);
  }

  function close() {
    if (host) host.remove();
    host = null;
  }

  globalThis.__fillupPanel = { show, close };
})();
