// Fillup filler: runs inside the job page only after the person clicks the
// toolbar button. It reads the form fields, writes saved answers into them and
// returns a report. It never clicks submit, next or any other button: the only
// things it clicks are radio options and the choices inside a dropdown.
(function () {
  if (globalThis.__fillup) return;
  const R = globalThis.FillupRules;

  const st = { undo: [], fields: new Map(), marks: [], seq: 0 };
  const SKIP_TYPES = new Set(['hidden', 'submit', 'button', 'reset', 'image', 'password', 'search', 'range', 'color', 'checkbox']);
  const SKIP_ATTR = /captcha|password|passcode|user ?name|login|search|\botp\b|verification|coupon|promo|csrf|token|honeypot/;
  const GREEN = '#1e8e5a', AMBER = '#e0a800';

  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

  function labelText(node) {
    if (!node) return '';
    const c = node.cloneNode(true);
    c.querySelectorAll('select,input,textarea,option,script,style').forEach((n) => n.remove());
    return clean(c.textContent);
  }

  function byId(el, id) {
    const root = el.getRootNode();
    return (root.getElementById ? root.getElementById(id) : null) || document.getElementById(id);
  }

  function labelFor(el) {
    const lb = el.getAttribute('aria-labelledby');
    if (lb) {
      const t = clean(lb.split(/\s+/).map((id) => labelText(byId(el, id))).join(' '));
      if (t) return t;
    }
    if (el.labels && el.labels.length) {
      const t = clean([...el.labels].map(labelText).join(' '));
      if (t) return t;
    }
    const al = el.getAttribute('aria-label');
    if (al && clean(al)) return clean(al);
    const wrap = el.closest('label');
    if (wrap && labelText(wrap)) return labelText(wrap);
    let p = el.parentElement;
    for (let i = 0; i < 4 && p; i++, p = p.parentElement) {
      let found = '';
      for (const c of p.querySelectorAll('label,legend,[class*="label" i],[class*="question" i]')) {
        if (c.contains(el)) continue;
        if (!(c.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
        if (c.tagName === 'LABEL' && c.htmlFor && c.htmlFor !== el.id) continue;
        const t = labelText(c);
        if (t && t.length <= 300) found = t;
      }
      if (found) return found;
    }
    return clean(el.getAttribute('placeholder') || el.getAttribute('title') || '');
  }

  function groupLabel(radios) {
    const first = radios[0];
    const fs = first.closest('fieldset');
    if (fs) {
      const lg = fs.querySelector('legend');
      if (lg && clean(lg.textContent)) return clean(lg.textContent);
    }
    const rg = first.closest('[role="radiogroup"],[role="group"]');
    if (rg) {
      const lb = rg.getAttribute('aria-labelledby');
      if (lb) {
        const t = clean(lb.split(/\s+/).map((id) => labelText(byId(first, id))).join(' '));
        if (t) return t;
      }
      if (clean(rg.getAttribute('aria-label'))) return clean(rg.getAttribute('aria-label'));
    }
    let box = first.parentElement;
    while (box && !radios.every((r) => box.contains(r))) box = box.parentElement;
    for (let i = 0; i < 4 && box; i++, box = box.parentElement) {
      let found = '';
      for (const c of box.querySelectorAll('legend,label,[class*="label" i],[class*="question" i],h1,h2,h3,h4,h5,h6,p,span,div')) {
        if (!(c.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
        if (radios.some((r) => c.contains(r))) continue;
        if (c.tagName === 'LABEL' && c.htmlFor && radios.some((r) => r.id === c.htmlFor)) continue;
        if (c.querySelector('input,select,textarea')) continue;
        const t = clean(c.textContent);
        if (t.length >= 3 && t.length <= 300) found = t;
      }
      if (found) return found;
    }
    return '';
  }

  // Is this field inside an "Education" or "Experience" block?
  function sectionOf(el) {
    const classify = (s) => (/educat|school/i.test(s) ? 'education'
      : /experience|employment|work.?history/i.test(s) ? 'experience' : null);
    let p = el.parentElement;
    for (let i = 0; i < 10 && p && p !== document.body; i++, p = p.parentElement) {
      const own = classify([p.id, typeof p.className === 'string' ? p.className : '',
        p.getAttribute('data-automation-id') || '', p.getAttribute('aria-label') || ''].join(' '));
      if (own) return own;
      let last = null;
      for (const hd of p.querySelectorAll('h1,h2,h3,h4,h5,h6,legend')) {
        if (!hd.contains(el) && (hd.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) last = hd;
      }
      if (last) return classify(last.textContent);
    }
    return null;
  }

  function visible(el) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  }

  function collect(root, out) {
    for (const el of root.querySelectorAll('input,select,textarea,[role="combobox"],[aria-haspopup="listbox"]')) out.push(el);
    for (const el of root.querySelectorAll('*')) if (el.shadowRoot) collect(el.shadowRoot, out);
    return out;
  }

  function fire(el) {
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new FocusEvent('blur'));
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  }

  // React and similar frameworks only notice a change made through the native
  // setter followed by real events.
  function setValue(el, v) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype
      : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
    fire(el);
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const EMPTY_CHOICE = /^(select|choose|please|pick|search|none$|--)/i;
  const NEVER_CLICK = /\b(submit|apply|next|continue|save|send|finish|confirm|sign|pay|delete|remove)\b/i;

  // The single place a click can happen. Refuses anything that is not a radio
  // option, a dropdown, or a choice inside a dropdown.
  function safeClick(el) {
    const isRadio = el.tagName === 'INPUT' && el.type === 'radio';
    const isOption = el.getAttribute('role') === 'option';
    const isTrigger = el.getAttribute('role') === 'combobox' || el.getAttribute('aria-haspopup') === 'listbox';
    if (!isRadio && !isOption && !isTrigger) return false;
    if (isTrigger) {
      if (el.tagName === 'BUTTON' && el.type === 'submit' && el.form) return false;
      if (NEVER_CLICK.test(el.getAttribute('aria-label') || '') || el.matches('[type="submit"]')) return false;
    }
    el.click();
    return true;
  }

  function pickRadio(radio) {
    if (!safeClick(radio)) throw new Error('Fillup only clicks radio options and dropdown choices');
  }

  // Does the form itself say this field is wrong?
  function invalid(el) {
    if (el.getAttribute('aria-invalid') === 'true') return true;
    return !!(el.value && el.validity && !el.validity.valid);
  }

  function deepAll(sel, root, out) {
    root = root || document; out = out || [];
    for (const n of root.querySelectorAll(sel)) out.push(n);
    for (const n of root.querySelectorAll('*')) if (n.shadowRoot) deepAll(sel, n.shadowRoot, out);
    return out;
  }

  // Dropdowns built from buttons and lists: open it, find the matching choice, pick it.
  async function pickFromList(el, value) {
    if (!safeClick(el)) return { why: 'Custom dropdown: choose it yourself' };
    let opts = [];
    for (let i = 0; i < 12 && !opts.length; i++) {
      await sleep(120);
      const id = el.getAttribute('aria-controls') || el.getAttribute('aria-owns');
      const box = id && byId(el, id);
      opts = (box ? [...box.querySelectorAll('[role="option"]')] : deepAll('[role="option"]')).filter(visible);
    }
    const close = () => {
      for (const t of [document.activeElement, el]) if (t) t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    };
    if (!opts.length) { close(); return { why: 'Could not open this dropdown: choose it yourself' }; }
    const texts = opts.map((o) => clean(o.textContent));
    const mo = R.matchOption(value, texts);
    if (!mo) {
      close();
      await sleep(120);
      if (opts[0].isConnected && visible(opts[0])) safeClick(el);
      return { why: `No option matches "${value}"` };
    }
    safeClick(opts[mo.index]);
    await sleep(200);
    const confirmed = el.isConnected && R.norm(el.textContent).includes(R.norm(texts[mo.index]));
    return { ok: true, text: texts[mo.index], sure: mo.sure, confirmed };
  }

  function mark(el, status) {
    st.marks.push({ el, outline: el.style.outline, offset: el.style.outlineOffset });
    el.style.outline = '2px solid ' + (status === 'filled' ? GREEN : AMBER);
    el.style.outlineOffset = '1px';
  }
  function clearMarks() {
    for (const m of st.marks) { m.el.style.outline = m.outline; m.el.style.outlineOffset = m.offset; }
    st.marks = [];
  }

  function attach(el, res) {
    const bin = atob(res.data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], res.name, { type: res.type || 'application/octet-stream' }));
    el.files = dt.files;
    fire(el);
  }

  async function run(data) {
    clearMarks();
    st.undo = []; st.fields = new Map();
    const P = data.profile;
    const counters = {};
    const items = [];
    let already = 0;
    const seenGroups = new Set();
    const seenCustom = new WeakSet();
    const pending = [];   // custom dropdowns to open after the first pass
    const retry = [];     // fields with other layouts to try if the form rejects the first
    const watch = [];     // everything typed in, to check for form errors afterwards
    const hasPhoneCode = /country (phone )?code|phone (country )?code|dial(l)?ing code/i.test(document.body ? document.body.innerText : '');

    function add(el, kind, label, status, detail, extra) {
      const fid = ++st.seq;
      st.fields.set(fid, Object.assign({ el, kind, label, status }, extra || {}));
      const item = { fid, label: cut(label || '(unlabelled field)', 90), status, detail: cut(String(detail || ''), 80) };
      items.push(item);
      return item;
    }

    // Which saved answer does this field want? Returns { value, sure } or { reason }.
    function decide(desc) {
      const cx = R.matchCustom(desc.rawLabel, P.custom);
      if (cx && cx.exact) return { value: cx.a, sure: true };
      const m = R.matchKey(desc);
      if (m && m.ambiguous) return { reason: 'Combined question: answer it yourself' };
      if (m) {
        let idx = 0;
        if (R.LIST_KEYS.has(m.key) && !m.first) { idx = counters[m.key] || 0; counters[m.key] = idx + 1; }
        const v = R.valueFor(P, m.key, idx);
        if (!v) return { reason: 'No saved answer: ' + R.friendly(m.key) };
        return { value: v, key: m.key, sure: !R.CHECK_KEYS.has(m.key) };
      }
      if (cx) return { value: cx.a, sure: false };
      return { reason: desc.rawLabel ? 'Not recognised' : 'No label found' };
    }

    function describe(el, rawLabel) {
      const attr = R.norm([el.name, el.id, el.getAttribute('placeholder'), el.getAttribute('data-automation-id')].filter(Boolean).join(' '));
      const ac = (el.getAttribute('autocomplete') || '').toLowerCase().split(/\s+/).filter(Boolean);
      return { rawLabel, label: R.norm(rawLabel), attr, ac, type: (el.type || '').toLowerCase(), section: sectionOf(el) };
    }

    for (const el of collect(document, [])) {
      const tag = el.tagName;
      const type = (el.getAttribute('type') || el.type || '').toLowerCase();
      const native = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';

      // Dropdowns built from divs and buttons differ on every site.
      if (!native) {
        if (seenCustom.has(el) || !visible(el) || el.querySelector('input,select,textarea')) continue;
        el.querySelectorAll('[role="combobox"],[aria-haspopup="listbox"]').forEach((n) => seenCustom.add(n));
        // Language pickers and account menus in the page header are not part of the form.
        if (el.closest('header,nav,footer,[role="banner"],[role="navigation"],[role="menubar"],[role="menu"]')) continue;
        const lab = labelFor(el);
        if (!lab) continue;
        const shown = clean(el.textContent);
        if (shown && shown !== lab && !EMPTY_CHOICE.test(shown)) { already++; continue; }
        const d = decide(describe(el, lab));
        if (d.reason) { add(el, 'custom', lab, 'none', d.reason); continue; }
        pending.push({ el, lab, d });
        continue;
      }
      if (tag === 'INPUT' && SKIP_TYPES.has(type)) continue;
      if (el.disabled || el.readOnly) continue;

      if (type === 'radio') {
        const root = el.getRootNode();
        const radios = el.name
          ? [...root.querySelectorAll('input[type="radio"]')].filter((r) => r.name === el.name && r.form === el.form)
          : [el];
        if (seenGroups.has(radios[0])) continue;
        seenGroups.add(radios[0]);
        const usable = radios.filter((r) => !r.disabled);
        if (!usable.length) continue;
        if (usable.some((r) => r.checked)) { already++; continue; }
        const rawLabel = groupLabel(usable);
        const optLabels = usable.map((r) => labelFor(r) || r.value);
        const desc = describe(el, rawLabel);
        if (SKIP_ATTR.test(desc.attr)) continue;
        const d = decide(desc);
        if (d.reason) { add(usable[0], 'radio', rawLabel, 'none', d.reason, { radios: usable, optLabels }); continue; }
        const mo = R.matchOption(d.value, optLabels);
        if (!mo) { add(usable[0], 'radio', rawLabel, 'none', `No option matches "${d.value}"`, { radios: usable, optLabels }); continue; }
        const chosen = usable[mo.index];
        pickRadio(chosen);
        st.undo.push({ kind: 'radio', el: chosen });
        const status = d.sure && mo.sure ? 'filled' : 'check';
        mark(chosen.closest('label') || chosen.parentElement || chosen, status);
        add(chosen, 'radio', rawLabel, status, optLabels[mo.index], { radios: usable, optLabels });
        continue;
      }

      const rawLabel = labelFor(el);
      const desc = describe(el, rawLabel);
      if (SKIP_ATTR.test(desc.attr) || (desc.label.length < 40 && SKIP_ATTR.test(desc.label))) continue;

      if (type === 'file') {
        const what = desc.label + ' ' + desc.attr;
        if (el.files && el.files.length) { already++; continue; }
        if (/\bresume\b|\bcv\b|curriculum/.test(what) && !/cover/.test(what)) {
          if (!data.resume) { add(el, 'file', rawLabel || 'Résumé', 'none', 'No résumé saved in your profile'); continue; }
          try {
            attach(el, data.resume);
            st.undo.push({ kind: 'file', el });
            add(el, 'file', rawLabel || 'Résumé', 'check', 'Attached ' + data.resume.name);
          } catch (e) {
            add(el, 'file', rawLabel || 'Résumé', 'none', 'Could not attach the file here');
          }
        } else {
          add(el, 'file', rawLabel || 'File upload', 'none', 'File upload: add it yourself');
        }
        continue;
      }

      if (!visible(el)) continue;

      if (tag === 'SELECT') {
        if (el.multiple) { add(el, 'select', rawLabel, 'none', 'Multi-select: choose yourself'); continue; }
        if (el.selectedIndex > 0 && el.value) { already++; continue; }
        const d = decide(desc);
        if (d.reason) { add(el, 'select', rawLabel, 'none', d.reason); continue; }
        const opts = [...el.options];
        const texts = opts.map((o) => (o.disabled || (!o.value && !clean(o.textContent)) ? '' : clean(o.textContent)));
        const tries = R.DATE_KEYS.has(d.key) ? R.dateCandidates(d.value, desc) : [d.value];
        let mo = null;
        for (const t of tries) { mo = R.matchOption(t, texts); if (mo) break; }
        if (!mo) { add(el, 'select', rawLabel, 'none', `No option matches "${d.value}"`); continue; }
        st.undo.push({ kind: 'value', el, prev: el.value });
        setValue(el, opts[mo.index].value);
        const status = d.sure && mo.sure ? 'filled' : 'check';
        mark(el, status);
        add(el, 'select', rawLabel, status, texts[mo.index]);
        continue;
      }

      // Text inputs and textareas.
      if (el.value) { already++; continue; }
      const d = decide(desc);
      if (d.reason) { add(el, 'text', rawLabel || el.name, 'none', d.reason); continue; }
      let cands = [d.value];
      if (d.key === 'phone') cands = R.phoneCandidates(d.value, hasPhoneCode);
      else if (R.DATE_KEYS.has(d.key)) cands = R.dateCandidates(d.value, Object.assign({ placeholder: el.getAttribute('placeholder') }, desc));
      const value = cands[0];
      st.undo.push({ kind: 'value', el, prev: el.value });
      setValue(el, value);
      const searchBox = el.getAttribute('role') === 'combobox' || el.hasAttribute('aria-autocomplete') || el.hasAttribute('list');
      const status = d.sure && !searchBox ? 'filled' : 'check';
      mark(el, status);
      const item = add(el, 'text', rawLabel || el.name, status, searchBox ? value + ' (search box: pick from its list)' : value);
      watch.push({ el, item });
      if (cands.length > 1) retry.push({ el, item, cands, i: 0 });
    }

    for (const p of pending) {
      const res = await pickFromList(p.el, p.d.value);
      if (!res.ok) { add(p.el, 'custom', p.lab, 'none', res.why); continue; }
      const status = p.d.sure && res.sure && res.confirmed ? 'filled' : 'check';
      mark(p.el, status);
      add(p.el, 'custom', p.lab, status, res.text);
    }

    // Self-correction: if the form flags a value, try the other layouts, then
    // report anything the form still rejects.
    if (watch.length) {
      for (let round = 0; round < 4; round++) {
        await sleep(350);
        let again = false;
        for (const r of retry) {
          if (!r.el.isConnected || !invalid(r.el) || r.i + 1 >= r.cands.length) continue;
          r.i++;
          setValue(r.el, r.cands[r.i]);
          r.item.detail = cut(r.cands[r.i] + ' (reformatted: the form rejected the first layout)', 110);
          again = true;
        }
        if (!again) break;
      }
      for (const w of watch) {
        if (!w.el.isConnected || !invalid(w.el)) continue;
        w.item.status = 'check';
        w.item.detail = cut(w.item.detail + ' (the form shows an error here)', 110);
        st.fields.get(w.item.fid).status = 'check';
        w.el.style.outline = '2px solid ' + AMBER;
      }
    }

    return { items, already };
  }

  function undo() {
    for (const u of st.undo.reverse()) {
      try {
        if (u.kind === 'value') setValue(u.el, u.prev);
        else if (u.kind === 'radio') { u.el.checked = false; fire(u.el); }
        else if (u.kind === 'file') { u.el.value = ''; fire(u.el); }
      } catch (e) { /* field no longer on the page */ }
    }
    st.undo = [];
    clearMarks();
    return true;
  }

  function jump(fid) {
    const f = st.fields.get(fid);
    if (!f || !f.el.isConnected) return false;
    const target = f.el.offsetParent || f.kind !== 'radio' ? f.el : f.el.parentElement;
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    try { f.el.focus({ preventScroll: true }); } catch (e) { /* not focusable */ }
    return true;
  }

  // Answers the person typed into fields Fillup left empty, so they can be saved.
  function collectTyped() {
    const out = [];
    for (const f of st.fields.values()) {
      if (f.status !== 'none' || !f.label || !f.el.isConnected) continue;
      let a = '';
      if (f.kind === 'text') a = f.el.value;
      else if (f.kind === 'select') a = f.el.selectedIndex > 0 ? clean(f.el.options[f.el.selectedIndex].textContent) : '';
      else if (f.kind === 'radio') { const i = f.radios.findIndex((r) => r.checked); a = i >= 0 ? f.optLabels[i] : ''; }
      if (clean(a)) out.push({ q: f.label, a: clean(a) });
    }
    return out;
  }

  globalThis.__fillup = { run, undo, jump, collectTyped };
})();
