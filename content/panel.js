// Fillup report panel: shown on the page after a fill. Lives in a closed shadow
// root so the page's own scripts and styles cannot read or restyle it.
(function () {
  if (globalThis.__fillupPanel) return;
  let host = null;

  const CSS = `
    :host { all: initial; }
    [hidden] { display: none !important; }
    .box {
      --bg: #ffffff; --text: #1d212b; --muted: #5d6577; --rule: #c3cad9; --soft: #e3e7f0; --line: #eef0f6; --tint: #f3f5fb;
      --ink: #1f37a6; --ink-soft: #e8ecfb; --on-ink: #ffffff; --warn: #8a5a00; --good: #17744a; --check: #a87400; --save: #fff8d6; --err: #b93426;
      --shadow: rgba(18, 28, 84, .28); --head: #1f37a6;
      color-scheme: light;
    }
    .box.dark {
      --bg: #1a1e28; --text: #e6e9f1; --muted: #a3abbe; --rule: #3b4459; --soft: #2c3345; --line: #262c3a; --tint: #222838;
      --ink: #a9b9ff; --ink-soft: #283158; --on-ink: #11152b; --warn: #f2c46b; --good: #52c98f; --check: #f2c200; --save: #383218; --err: #ff8f80;
      --shadow: rgba(0, 0, 0, .55); --head: #23338a;
      color-scheme: dark;
    }
    @media (prefers-color-scheme: dark) {
      .box.system {
        --bg: #1a1e28; --text: #e6e9f1; --muted: #a3abbe; --rule: #3b4459; --soft: #2c3345; --line: #262c3a; --tint: #222838;
        --ink: #a9b9ff; --ink-soft: #283158; --on-ink: #11152b; --warn: #f2c46b; --good: #52c98f; --check: #f2c200; --save: #383218; --err: #ff8f80;
        --shadow: rgba(0, 0, 0, .55); --head: #23338a;
        color-scheme: dark;
      }
    }
    .box { width: 348px; max-height: 86vh; display: flex; flex-direction: column; background: var(--bg); color: var(--text);
      font: 13.5px/1.45 "Avenir Next", "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif;
      border: 1px solid var(--head); border-radius: 10px; box-shadow: 0 10px 34px var(--shadow); overflow: hidden; }
    button { font: inherit; cursor: pointer; }
    button:focus-visible, a:focus-visible, input:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
    header { display: flex; align-items: center; gap: 2px; padding: 10px 8px 10px 16px; background: var(--head); color: #fff; }
    header b { font-size: 17px; font-weight: 700; letter-spacing: -0.02em; }
    header b::after { content: ""; display: block; width: 34px; height: 4px; margin-top: 2px; background: #ffe66d; transform: rotate(-1.2deg); }
    .mini { flex: 1; min-width: 0; padding-left: 12px; font-size: 12.5px; font-weight: 600; line-height: 1.3; opacity: 0; }
    .x { border: 0; background: none; font-size: 19px; line-height: 1; color: #fff; padding: 3px 9px; border-radius: 4px; }
    .x:hover, .x:focus-visible { background: rgba(255, 255, 255, .18); }
    .x:focus-visible { outline-color: #fff; outline-offset: -2px; }
    .min .body { display: none; }
    .min .mini { opacity: 1; }

    .body { display: flex; flex-direction: column; min-height: 0; }
    .lead { padding: 14px 16px 4px; font-size: 15px; font-weight: 650; }
    .lead:focus { outline: 0; }
    .meter { display: flex; height: 8px; margin: 8px 16px 0; border-radius: 4px; overflow: hidden; background: var(--soft); }
    .meter i { display: block; box-sizing: border-box; height: 100%; }
    .meter i:not(:last-child) { border-right: 2px solid var(--bg); }
    .next { padding: 8px 16px 12px; color: var(--muted); }
    .next a { color: var(--ink); font-weight: 600; }

    .tabs { display: flex; border-top: 1px solid var(--rule); border-bottom: 1px solid var(--rule); background: var(--tint); }
    .tab { flex: 1; padding: 9px 4px 8px; border: 0; border-bottom: 3px solid transparent; background: none; color: var(--muted); font-size: 12.5px; font-weight: 600; }
    .tab b { display: block; font-size: 19px; font-weight: 700; line-height: 1.15; color: var(--text); font-variant-numeric: tabular-nums; }
    .tab:hover { background: var(--ink-soft); }
    .tab[aria-selected="true"] { background: var(--bg); color: var(--ink); border-bottom-color: var(--ink); }
    .tab:focus-visible { outline: 2px solid var(--ink); outline-offset: -2px; }
    .tab .sw { display: inline-block; width: 9px; height: 9px; margin-right: 5px; border-radius: 2px; }

    .pane { overflow: auto; min-height: 60px; }
    .how { margin: 0; padding: 10px 16px 6px; color: var(--muted); font-size: 12.5px; }
    .sub { margin: 0; padding: 7px 16px 6px; font-size: 12px; font-weight: 700; color: var(--ink); background: var(--tint); border-top: 1px solid var(--soft); border-bottom: 1px solid var(--soft); }
    .sub + .row { border-top: 0; }
    .row { display: flex; align-items: flex-start; border-top: 1px solid var(--line); }
    .row:first-of-type { border-top: 0; }
    .go { flex: 1; min-width: 0; text-align: left; border: 0; background: none; padding: 8px 6px 8px 16px; color: inherit; }
    .go:hover, .go:focus-visible { background: var(--tint); }
    .go:focus-visible { outline-offset: -2px; }
    .go span { display: block; margin-top: 1px; color: var(--ink); font-size: 12.5px; font-weight: 550; overflow-wrap: anywhere; }
    .why span { color: var(--warn); font-weight: 500; }
    .ok { display: flex; align-items: center; gap: 4px; flex: none; margin: 8px 12px 0 4px; padding: 3px 9px; border: 1.5px solid var(--good); border-radius: 6px; background: var(--bg); color: var(--good); font-size: 12px; font-weight: 700; }
    .ok:hover, .ok:focus-visible { background: var(--good); color: var(--bg); }
    .empty { padding: 18px 16px; color: var(--muted); }
    .item { border-top: 1px solid var(--line); }
    .item .row { border-top: 0; }
    .edit { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; padding: 0 16px 10px; }
    .edit input[type="text"], .edit select, .edit textarea { flex: 1 1 170px; min-width: 0; padding: 5px 8px; border: 1.5px solid var(--rule); border-radius: 6px;
      font: inherit; font-size: 13px; color: var(--text); background: var(--bg); }
    .edit textarea { flex-basis: 100%; line-height: 1.45; resize: vertical; }
    .edit input[type="text"]:focus, .edit select:focus, .edit textarea:focus { border-color: var(--ink); outline: 2px solid var(--ink); outline-offset: -1px; }
    .fill { display: inline-flex; align-items: center; gap: 4px; padding: 5px 11px; border: 1.5px solid var(--ink); border-radius: 6px;
      background: var(--ink); color: var(--on-ink); font-size: 12.5px; font-weight: 600; }
    .draft { display: inline-flex; align-items: center; padding: 5px 11px; border: 1.5px solid var(--ink); border-radius: 6px;
      background: var(--bg); color: var(--ink); font-size: 12.5px; font-weight: 600; }
    .fill:disabled, .draft:disabled { opacity: .55; cursor: default; }
    .keep { display: inline-flex; align-items: center; gap: 5px; color: var(--muted); font-size: 12px; cursor: pointer; }
    .keep input { margin: 0; accent-color: var(--ink); }
    .err { flex-basis: 100%; color: var(--err); font-size: 12px; }
    .save { margin: 6px 16px 12px; padding: 10px 12px; background: var(--save); border-radius: 6px; font-size: 12.5px; }
    .save button { display: flex; align-items: center; gap: 7px; margin-top: 8px; padding: 5px 11px; border: 1.5px solid var(--ink); border-radius: 6px; background: var(--ink); color: var(--on-ink); font-size: 13px; font-weight: 600; }

    footer { display: flex; gap: 6px; padding: 10px 16px 2px; border-top: 1px solid var(--rule); }
    .act { display: inline-flex; align-items: center; gap: 4px; padding: 6px 7px; border: 1.5px solid var(--rule); border-radius: 6px;
      min-width: 0; flex: 0 1 auto; background: var(--bg); color: var(--ink); font-size: 12px; font-weight: 600; white-space: nowrap; transition: background .12s, border-color .12s, transform .12s; }
    .act:hover, .act:focus-visible { background: var(--ink-soft); border-color: var(--ink); transform: translateY(-1px); }
    .act:disabled { color: var(--muted); border-color: var(--soft); background: var(--bg); cursor: default; transform: none; opacity: .7; }
    .act svg, .save svg, .ok svg { display: block; flex: none; }
    /* With a wide fallback font the labels shorten instead of wrapping; the tooltip holds the full text. */
    .act span { overflow: hidden; text-overflow: ellipsis; }
    @media (prefers-reduced-motion: reduce) { .act { transition: none; } .act:hover { transform: none; } }
    .note { min-height: 36px; padding: 8px 16px 12px; color: var(--muted); font-size: 12.5px; }
    .out { display: block; width: calc(100% - 32px); height: 100px; margin: 0 16px 8px; color: var(--text); background: var(--bg); border: 1px solid var(--rule);
      font: 11.5px/1.4 ui-monospace, Menlo, monospace; }
  `;

  function el(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'onclick') e.addEventListener('click', v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k) e.append(k);
    return e;
  }

  const ICONS = {
    undo: ['M9 14l-4-4 4-4', 'M5 10h9a5 5 0 0 1 0 10h-3'],
    edit: ['M4 20h4L18.5 9.5l-4-4L4 16v4z', 'M13 7l4 4'],
    flag: ['M5 21V4', 'M5 4h12l-2.5 4 2.5 4H5'],
    save: ['M7 4h10v16l-5-3.5L7 20z'],
    check: ['M5 12.5l4.5 4.5L19 7.5'],
  };
  function icon(name, size) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size || 18, height: size || 18, fill: 'none', stroke: 'currentColor',
      'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
    for (const d of ICONS[name]) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); svg.append(p); }
    return svg;
  }

  const send = (action, extra) => new Promise((res) => {
    try {
      chrome.runtime.sendMessage(Object.assign({ type: 'fillup', action }, extra || {}), (r) => {
        void chrome.runtime.lastError;
        res(r || { ok: false });
      });
    } catch (e) { res({ ok: false }); }
  });

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  // Sorts "not filled" items by what the person has to do about them.
  function reasonGroup(it) {
    if (/^Not in your profile/.test(it.detail)) return 'Not in your profile yet';
    if (/know this question|No label/.test(it.detail)) return 'Questions Fillup does not know yet';
    return 'Needs you';
  }

  let live = null;   // hooks into the open panel, for update() and say()
  let side = 'right';   // which side of the page the panel sits on

  function show(r, keep) {
    // Where focus was on the page, to go back to when the panel is closed.
    const before = keep ? keep.before : document.activeElement;
    close();
    // Remove panels left by an earlier run, including one from before the
    // extension was reloaded (its own script can no longer reach it).
    for (const d of [...document.documentElement.children]) {
      if (d.tagName === 'DIV' && (d.hasAttribute('data-fillup-panel') || (d.style.position === 'fixed' && d.style.zIndex === '2147483647' && d.style.top === '12px' && (d.style.right === '12px' || d.style.left === '12px')))) d.remove();
    }
    host = document.createElement('div');
    host.setAttribute('data-fillup-panel', '');
    // Important, so the page's own !important rules cannot hide or move it.
    for (const [k, v] of [['all', 'initial'], ['position', 'fixed'], ['top', '12px'], [side, '12px'], ['z-index', '2147483647']]) host.style.setProperty(k, v, 'important');
    const sh = host.attachShadow({ mode: 'closed' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    sh.adoptedStyleSheets = [sheet];

    const groups = { check: [], none: [], filled: [] };
    for (const it of r.items) if (groups[it.status]) groups[it.status].push(it);
    const META = {
      check: { label: 'to check', color: 'var(--check)', how: 'Filled, but worth a second look. Click a question to see it on the page, and press Right if the answer is correct.' },
      none: { label: 'not filled', color: 'var(--err)', how: 'Left empty rather than guessed. Type an answer here and press Fill, or click a question to go to it on the page.' },
      filled: { label: 'filled', color: 'var(--good)', how: 'Filled and outlined in green on the page. Click one to see it.' },
    };
    // A form in a frame from another site: link to it (http and https only).
    let frame = null;
    try { frame = r.frame ? new URL(r.frame) : null; } catch (e) { frame = null; }
    if (frame && !/^https?:$/.test(frame.protocol)) frame = null;
    const TABS = ['check', 'none', 'filled'];
    const id = (it) => `:${it.frameId}:${it.fid}`;
    let current = keep && keep.current && groups[keep.current] ? keep.current : groups.check.length ? 'check' : groups.none.length ? 'none' : 'filled';

    const box = el('div', { class: 'box ' + (r.theme === 'dark' || r.theme === 'light' ? r.theme : 'system') });
    const mini = el('span', { class: 'mini' });
    const lead = el('div', { class: 'lead', tabindex: '-1', 'data-k': 'lead' });
    const meter = el('div', { class: 'meter', role: 'img' });
    const next = el('div', { class: 'next' });
    const tabs = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Fields' });
    const pane = el('div', { class: 'pane', role: 'tabpanel', id: 'pane' });
    const REST = 'Nothing has been submitted. Review the form, then submit it yourself.';
    const note = el('div', { class: 'note', role: 'status', text: REST });
    let noteText = REST;
    const say = (t) => { noteText = t; note.textContent = t; };
    // An icon button whose tip is its tooltip and accessible description; the status line is kept for results.
    function act(name, label, tip, onclick) {
      const b = el('button', { class: 'act', title: tip, onclick });
      const text = document.createElement('span');
      text.textContent = label;
      b.append(icon(name, 14), text);
      return b;
    }

    function jump(it) { send('jump', { frameId: it.frameId, fid: it.fid }); }

    // An empty field with a box to answer it from the panel.
    function editable(it) {
      const wrap = el('div', { class: 'item' }, row(it, 'none'));
      if (it.kind === 'file' || it.kind === 'hint') return wrap;
      let input;
      if (it.opts && it.opts.length) {
        input = el('select', { 'aria-label': `Answer for "${it.label}"` }, el('option', { value: '', text: 'Choose…' }), ...it.opts.map((o) => el('option', { value: o, text: o })));
      } else if (it.long) {
        input = el('textarea', { rows: '4', 'aria-label': `Answer for "${it.label}"`, placeholder: 'Type your answer, or let the AI draft one' });
      } else {
        input = el('input', { type: 'text', 'aria-label': `Answer for "${it.label}"`, placeholder: 'Type your answer' });
      }
      // A question with no clear wording on the page can't be remembered: the answer would land on every such field.
      const keep = el('input', { type: 'checkbox', checked: !it.noRemember });
      const err = el('div', { class: 'err', role: 'alert' });
      input.dataset.k = 'in' + id(it);
      const fill = el('button', { class: 'fill', type: 'button', text: 'Fill', 'data-k': 'fill' + id(it) });
      const go = async () => {
        err.textContent = '';
        if (!input.value.trim()) { err.textContent = 'Type an answer first.'; input.focus(); return; }
        fill.disabled = true;
        const res = await send('fillOne', { frameId: it.frameId, fid: it.fid, value: input.value, remember: keep.checked, label: it.label, key: it.key });
        fill.disabled = false;
        if (!res.ok) { err.textContent = res.why || 'Could not fill this field.'; return; }
        groups.none.splice(groups.none.indexOf(it), 1);
        it.status = 'filled';
        it.detail = res.shown || input.value;
        it.cat = it.cat || 'Your answers';
        groups.filled.push(it);
        say(res.notSaved ? `Filled on this page, but not saved to your profile: ${res.notSaved}`
          : !res.remembered ? 'Filled.' : res.remembered === 'answer' ? 'Filled. This answer is saved for next time.'
          : `Filled, and saved to your profile as your ${res.remembered}.`);
        if (!groups.none.length) current = groups.check.length ? 'check' : 'filled';
        redraw();
      };
      fill.addEventListener('click', go);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && input.tagName !== 'TEXTAREA') { e.preventDefault(); go(); } });
      input.addEventListener('input', () => { err.textContent = ''; });
      let draftBtn = null;
      if (it.long) {
        draftBtn = el('button', { class: 'draft', type: 'button', text: 'Draft with AI', onclick: async () => {
          err.textContent = '';
          draftBtn.disabled = true;
          say('Writing a draft on this computer. The first one can take a minute…');
          const res = await send('draft', { question: it.label });
          draftBtn.disabled = false;
          if (!res.ok) { err.textContent = res.why || res.error || 'The AI could not write a draft.'; say(noteText); return; }
          input.value = res.text;
          input.focus();
          say('Draft ready. Edit it so it sounds like you, then press Fill.');
        } });
      }
      wrap.append(el('div', { class: 'edit' }, input, fill, draftBtn, it.noRemember ? el('span') : el('label', { class: 'keep' }, keep, 'Remember'), err));
      return wrap;
    }

    function row(it, kind) {
      const go = el('button', { class: 'go' + (kind === 'none' ? ' why' : ''), title: 'Show this field on the page', 'data-k': 'go' + id(it), onclick: () => jump(it) });
      go.append(it.label, el('span', { text: it.detail }));
      const out = el('div', { class: 'row' }, go);
      if (kind === 'check') {
        const okBtn = el('button', { class: 'ok', title: 'This answer is correct', 'aria-label': `Mark "${it.label}" as right`, 'data-k': 'ok' + id(it), onclick: () => {
          groups.check.splice(groups.check.indexOf(it), 1);
          it.status = 'filled';
          groups.filled.push(it);
          send('confirm', { frameId: it.frameId, fid: it.fid });
          if (!groups.check.length) { current = groups.none.length ? 'none' : 'filled'; say('All answers checked.'); }
          redraw();
        } });
        okBtn.append(icon('check', 13), 'Right');
        out.append(okBtn);
      }
      return out;
    }

    function drawPane() {
      const list = groups[current];
      pane.replaceChildren(el('p', { class: 'how', text: META[current].how }));
      if (!list.length) {
        pane.append(el('div', { class: 'empty', text: current === 'check' ? 'Nothing left to check.' : current === 'none' ? 'No fields were left empty.' : 'Nothing has been filled on this page yet.' }));
        return;
      }
      if (current === 'none') {
        const by = {};
        for (const it of list) (by[reasonGroup(it)] = by[reasonGroup(it)] || []).push(it);
        for (const name of ['Not in your profile yet', 'Questions Fillup does not know yet', 'Needs you']) {
          if (!by[name]) continue;
          pane.append(el('p', { class: 'sub', text: `${name} (${by[name].length})` }), ...by[name].map((it) => editable(it)));
        }
        const saveBox = el('div', { class: 'save' }, 'Typed answers into the page yourself? Fillup can save them for next time.');
        const saveBtn = el('button', { onclick: async () => {
          const res = await send('learn');
          say(res.ok ? (res.saved ? `${plural(res.saved, 'answer', 'answers')} saved for next time.`
            : 'Nothing new to save. Type into the empty fields first.') : 'Could not save your answers. Check that Fillup is unlocked.');
        } });
        saveBtn.append(icon('save', 15), 'Remember my answers');
        saveBox.append(saveBtn);
        pane.append(saveBox);
      } else {
        // Grouped by the kind of information, in the order it appears on the form.
        const by = new Map();
        for (const it of list) {
          const name = it.cat || 'Other';
          if (!by.has(name)) by.set(name, []);
          by.get(name).push(it);
        }
        for (const [name, items] of by) {
          pane.append(el('p', { class: 'sub', text: `${name} (${items.length})` }), ...items.map((it) => row(it, current)));
        }
      }
    }

    function draw() {
      const c = groups.check.length, n = groups.none.length, f = groups.filled.length, total = c + n + f;
      lead.textContent = total ? (n + c === 0 ? `All ${plural(total, 'field', 'fields')} filled` : `Filled ${f + c} of ${plural(total, 'field', 'fields')} for you`) : (r.already ? 'Every field here already has a value' : 'No form fields found on this page');
      // Empty parts are left out, so the 2px gaps only separate parts that are shown.
      meter.replaceChildren(...[[f, 'var(--good)'], [c, 'var(--check)'], [n, 'transparent']].filter(([count]) => count).map(([count, color]) => {
        const i = el('i');
        i.style.width = (count / total) * 100 + '%';
        i.style.background = color;
        return i;
      }));
      meter.setAttribute('aria-label', `${f} filled, ${c} to check, ${n} not filled`);
      const steps = [];
      if (c) steps.push(`check ${plural(c, 'answer', 'answers')}`);
      if (n) steps.push(`fill ${plural(n, 'field', 'fields')} yourself`);
      next.textContent = (steps.length ? 'Up next: ' + steps.join(', then ') + '.' : total ? 'Review the form, then submit it yourself.' : '')
        + (r.already ? ` ${plural(r.already, 'field', 'fields')} already had a value and ${r.already === 1 ? 'was' : 'were'} left alone.` : '');
      if (!total && !r.already && frame) {
        lead.textContent = `The form is in a frame from ${frame.origin}`;
        next.replaceChildren('Fillup cannot reach it from this page. ',
          el('a', { href: frame.href, target: '_blank', rel: 'noopener noreferrer', text: 'Open the form directly' }), ', then click Fillup again.');
      }
      mini.textContent = `${f + c}\u00a0filled · ${c}\u00a0to\u00a0check · ${n}\u00a0empty`;   // wraps only between the counts
      // With nothing to list, the meter, tabs and Undo would only show zeros.
      meter.hidden = tabs.hidden = pane.hidden = !total;
      if (!total) undoBtn.disabled = true;
      tabs.replaceChildren(...TABS.map((k) => {
        const sw = el('span', { class: 'sw' });
        sw.style.background = META[k].color;
        const t = el('button', { class: 'tab', role: 'tab', id: 'tab-' + k, 'data-k': 'tab-' + k, 'aria-controls': 'pane', 'aria-selected': String(k === current),
          tabindex: k === current ? '0' : '-1', onclick: () => { current = k; redraw(); } },
          el('b', { text: String(groups[k].length) }));
        t.append(sw, META[k].label);
        return t;
      }));
      pane.setAttribute('aria-labelledby', 'tab-' + current);
      drawPane();
    }

    // Redraws, then puts focus back on the same control, or the one now in its place.
    const focusables = () => [...box.querySelectorAll('button, input, select, textarea, a[href]')].filter((e) => !e.disabled && e.getClientRects().length);
    function redraw() {
      const a = sh.activeElement;
      const key = a && a.dataset.k;
      const at = focusables().indexOf(a);
      draw();
      if (!a || a.isConnected) return;
      const now = focusables();
      const to = now.find((e) => key && e.dataset.k === key) || now[Math.min(at, now.length - 1)];
      if (to) to.focus();
    }

    // Arrow keys move between the tabs; Escape closes the panel.
    tabs.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      const i = TABS.indexOf(current);
      const k = e.key === 'Home' ? TABS[0] : e.key === 'End' ? TABS[2] : step ? TABS[(i + step + 3) % 3] : null;
      if (!k) return;
      e.preventDefault();
      current = k;
      draw();
      sh.getElementById('tab-' + k).focus();
    });
    function dismiss() {
      close();
      if (before && before.isConnected && before.focus) before.focus();
    }
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); dismiss(); } });

    const out = el('textarea', { class: 'out', readonly: true, 'aria-label': 'Problem report' });
    out.hidden = true;
    const undoBtn = act('undo', 'Undo fill', 'Puts every field Fillup filled back the way it was.', async () => {
      await send('undo');
      undoBtn.disabled = true;
      say('Every field is back the way it was. Click the Fillup icon to fill again.');
    });
    const editBtn = act('edit', 'Edit profile', 'Opens your Fillup profile.', () => send('options'));
    const reportBtn = act('flag', 'Report problem', 'Copies a description of how this page builds its form, for a bug report. It never includes what you typed.', async () => {
      const res = await send('report');
      if (!res.ok) { say('Could not build a report for this page.'); return; }
      try {
        await navigator.clipboard.writeText(res.text);
        say('Report copied. Paste it where you are reporting the problem.');
      } catch (e) {
        out.hidden = false;
        out.value = res.text;
        out.select();
        say('Copy the text above and paste it where you are reporting the problem.');
      }
    });
    const moveBtn = el('button', { class: 'x', title: 'Move to the other side', 'aria-label': 'Move the panel to the other side of the page', text: '⇆', onclick: () => {
      side = side === 'right' ? 'left' : 'right';
      host.style.removeProperty(side === 'left' ? 'right' : 'left');
      host.style.setProperty(side, '12px', 'important');
    } });
    const minBtn = el('button', { class: 'x', title: 'Shrink', 'aria-label': 'Shrink the panel', text: '–', onclick: () => {
      const small = box.classList.toggle('min');
      setMin(small);
    } });
    function setMin(small) {
      box.classList.toggle('min', small);
      minBtn.textContent = small ? '+' : '–';
      minBtn.title = small ? 'Expand' : 'Shrink';
      minBtn.setAttribute('aria-label', small ? 'Expand the panel' : 'Shrink the panel');
    }

    box.append(
      el('header', {}, el('b', { text: 'Fillup' }), mini, moveBtn, minBtn, el('button', { class: 'x', title: 'Close', 'aria-label': 'Close the panel', text: '×', onclick: dismiss })),
      el('div', { class: 'body' }, lead, meter, next, tabs, pane,
        el('footer', {}, undoBtn, editBtn, reportBtn),
        out, note));
    sh.append(box);
    draw();
    if (keep && keep.min) setMin(true);
    if (keep && keep.say) say(keep.say);
    live = { say, keep: () => ({ current, min: box.classList.contains('min'), before, focus: sh.activeElement && sh.activeElement.dataset.k }) };
    document.documentElement.append(host);
    // A new report takes focus; a redraw of the same one keeps it where it was, if it was in the panel.
    const again = keep && keep.focus && focusables().find((e) => e.dataset.k === keep.focus);
    if (!keep) lead.focus();
    else if (again) again.focus();
  }

  // Redraws with a newer report, keeping the open tab and size.
  function update(r, message) {
    show(r, Object.assign(live ? live.keep() : {}, { say: message }));
  }

  function say(text) {
    if (live) live.say(text);
  }

  function close() {
    if (host) host.remove();
    host = null;
    live = null;
  }

  globalThis.__fillupPanel = { show, update, say, close };
})();
