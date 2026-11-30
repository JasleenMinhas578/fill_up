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
  // Elements that open a custom dropdown: the standard ARIA patterns plus the
  // wrappers used by common widget libraries (Kendo, Select2, Chosen).
  const TRIGGER = '[role="combobox"],[aria-haspopup="listbox"],[role="listbox"][aria-haspopup],[role="listbox"][aria-owns],.k-dropdown,.k-dropdownlist,.k-combobox,.k-picker,.select2-selection,.chosen-single';
  const NATIVE = 'input,select,textarea';
  // Choices inside an open list. Workday marks its own with data-automation-id.
  const OPTION = '[role="option"],[data-automation-id="promptOption"]';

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

  // A name that is only the control's prompt ("Select One Required" on Workday's
  // dropdowns), or just repeats what the box shows, is not the question: keep looking.
  function realLabel(el, t) {
    t = clean(t);
    if (!t || R.isPlaceholderLabel(t)) return '';
    if (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA' && t === labelText(el)) return '';
    return t;
  }

  function labelFor(el) {
    const lb = el.getAttribute('aria-labelledby');
    if (lb) {
      const t = realLabel(el, lb.split(/\s+/).map((id) => labelText(byId(el, id))).join(' '));
      if (t) return t;
    }
    if (el.labels && el.labels.length) {
      const t = realLabel(el, [...el.labels].map(labelText).join(' '));
      if (t) return t;
    }
    const al = realLabel(el, el.getAttribute('aria-label'));
    if (al) return al;
    const wrap = el.closest('label');
    if (wrap && realLabel(el, labelText(wrap))) return labelText(wrap);
    // Another field in the same box: hidden or invisible helper inputs (Workday puts
    // one beside every dropdown) don't count.
    const other = (n) => n !== el && !el.contains(n) && n.type !== 'hidden' && drawn(n);
    let p = el.parentElement;
    for (let i = 0; i < 4 && p; i++, p = p.parentElement) {
      // Beyond the direct parent, a box holding other fields is too wide: its
      // labels belong to those fields, and borrowing one would mislabel this field.
      if (i > 0 && [...p.querySelectorAll('input,select,textarea')].some(other)) break;
      let found = '';
      for (const c of p.querySelectorAll('label,legend,[class*="label" i],[class*="question" i]')) {
        if (c.contains(el)) continue;
        if (!(c.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
        if (c.tagName === 'LABEL' && c.htmlFor && c.htmlFor !== el.id && !el.querySelector('#' + CSS.escape(c.htmlFor))) {
          // A label for a helper input that nobody can see still names this field.
          const target = byId(el, c.htmlFor);
          if (!target || !p.contains(target) || drawn(target)) continue;
        }
        const t = realLabel(el, labelText(c));
        if (t && t.length <= 300) found = t;
      }
      if (found) return found;
    }
    return realLabel(el, el.getAttribute('placeholder') || el.getAttribute('title') || '');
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
      // As in labelFor: beyond the first box, one holding other fields is too wide.
      if (i > 0 && [...box.querySelectorAll('input:not([type="hidden"]),select,textarea')].some((n) => !radios.includes(n) && !(first.name && n.type === 'radio' && n.name === first.name))) break;
      // The nearest text before the first option wins, so search backwards and stop at the first.
      const cands = box.querySelectorAll('legend,label,[class*="label" i],[class*="question" i],h1,h2,h3,h4,h5,h6,p,span,div');
      for (let j = cands.length - 1; j >= 0; j--) {
        const c = cands[j];
        if (!(c.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
        if (radios.some((r) => c.contains(r))) continue;
        if (c.tagName === 'LABEL' && c.htmlFor && radios.some((r) => r.id === c.htmlFor)) continue;
        if (c.querySelector('input,select,textarea')) continue;
        const t = clean(c.textContent);
        if (t.length >= 3 && t.length <= 300) return t;
      }
    }
    return '';
  }

  // Is this field inside an "Education" or "Experience" block?
  function sectionOf(el) {
    const classify = (s) => (/educat|school/i.test(s) ? 'education'
      : /experience|employment|work.?history/i.test(s) ? 'experience' : null);
    let p = el.parentElement;
    for (let i = 0; i < 18 && p && p !== document.body; i++, p = p.parentElement) {
      // Workday names its sections through aria-labelledby (the "Work Experience" heading).
      const named = (p.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean).map((id) => labelText(byId(p, id))).join(' ');
      const own = classify([p.id, typeof p.className === 'string' ? p.className : '',
        p.getAttribute('data-automation-id') || '', p.getAttribute('aria-label') || '', named].join(' '));
      if (own) return own;
      let last = null;
      for (const hd of p.querySelectorAll('h1,h2,h3,h4,h5,h6,legend')) {
        if (!hd.contains(el) && (hd.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) last = hd;
      }
      if (last) return classify(last.textContent);
    }
    return null;
  }

  // Only fields a person can actually see are filled. Pages sometimes hide
  // trap fields (pushed off screen, transparent, one pixel wide, clipped away
  // or covered by another element) to collect details the visible form never
  // asked for; those are left alone.
  const visible = (el) => drawn(el) && !covered(el);

  // Drawn on the page at all, ignoring anything placed on top of it.
  function drawn(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    const pageW = Math.max(document.documentElement.scrollWidth, innerWidth);
    const pageH = Math.max(document.documentElement.scrollHeight, innerHeight);
    if (r.right + scrollX <= 0 || r.bottom + scrollY <= 0 || r.left + scrollX >= pageW || r.top + scrollY >= pageH) return false;
    let left = r.left, top = r.top, right = r.right, bottom = r.bottom, alpha = 1;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement || n.getRootNode().host) {
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
      // Opacity multiplies down the tree, and filter: opacity() fades the same way.
      alpha *= Number(cs.opacity);
      for (const m of cs.filter.matchAll(/opacity\(([\d.]+)(%?)\)/g)) alpha *= m[2] ? m[1] / 100 : Number(m[1]);
      if (alpha < 0.1) return false;
      if ((cs.maskImage || cs.webkitMaskImage || 'none') !== 'none') return false;
      if (clippedAway(n, cs)) return false;
      // Overflow set on html or body applies to the window, not to the body's box.
      if (n === el || n === document.documentElement || n === document.body) continue;
      const box = n.getBoundingClientRect();
      // A box that clips its content and is itself near zero hides everything in it
      // (scrolling boxes included). A box that hides overflow also hides the part
      // of the field outside it.
      if (cs.overflowX !== 'visible' && box.width < 4) return false;
      if (cs.overflowY !== 'visible' && box.height < 4) return false;
      if (/hidden|clip/.test(cs.overflowX)) { left = Math.max(left, box.left); right = Math.min(right, box.right); }
      if (/hidden|clip/.test(cs.overflowY)) { top = Math.max(top, box.top); bottom = Math.min(bottom, box.bottom); }
      if (right - left < 4 || bottom - top < 4) return false;
    }
    return true;
  }

  // The screen-reader-only pattern: clip or clip-path cuts the element down to nothing.
  function clippedAway(n, cs) {
    const rect = /^rect\(([^)]*)\)/.exec(cs.clip);
    if (rect && /absolute|fixed/.test(cs.position)) {
      const [t, rt, b, l] = rect[1].split(/[\s,]+/).map(parseFloat);
      if (rt - l < 4 || b - t < 4) return true;
    }
    const cp = cs.clipPath;
    if (/^(circle|ellipse)\(\s*0(px|%)?[\s)]/.test(cp)) return true;
    const inset = /^inset\(([^)]*?)(\s+round\b[^)]*)?\)/.exec(cp);
    if (inset) {
      const box = n.getBoundingClientRect();
      const v = inset[1].trim().split(/\s+/);
      const [t, rt, b, l] = [v[0], v[1] || v[0], v[2] || v[0], v[3] || v[1] || v[0]]
        .map((x, i) => (x.endsWith('%') ? parseFloat(x) / 100 * (i % 2 ? box.width : box.height) : parseFloat(x) || 0));
      if (box.width - l - rt < 4 || box.height - t - b < 4) return true;
    }
    const poly = /^polygon\((?:(?:nonzero|evenodd),\s*)?([^)]*)\)/.exec(cp);
    if (poly) {
      const box = n.getBoundingClientRect();
      const pts = poly[1].split(',').map((p) => p.trim().split(/\s+/)
        .map((x, i) => (x.endsWith('%') ? parseFloat(x) / 100 * (i ? box.height : box.width) : parseFloat(x) || 0)));
      // Shoelace area: a polygon of points on one line or one spot shows nothing.
      const area = Math.abs(pts.reduce((s, [x, y], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; return s + x * y2 - x2 * y; }, 0)) / 2;
      if (area < 16) return true;
    }
    return false;
  }

  // Is another element sitting on top of the field? Only checked when its centre
  // is on screen: elementFromPoint sees nothing off screen, and most fields on a
  // long form are below the fold.
  let passThrough = null;
  function covered(el) {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
    const root = el.getRootNode(), at = root.elementFromPoint ? root : document;
    const mine = (n) => {
      if (n === el || el.contains(n) || n.closest('div[data-fillup-panel]')) return true;
      const label = n.closest('label');
      return !!(label && (label.contains(el) || [...(el.labels || [])].includes(label)));
    };
    const hit = at.elementFromPoint(x, y);
    if (hit && !mine(hit)) return true;
    // An overlay with pointer-events: none lets clicks through but still hides the
    // field, and hit tests skip it, so look again with pointer events on everywhere.
    // shortcut: only the page's own styles are overridden, not those inside shadow roots.
    if (!passThrough) { passThrough = new CSSStyleSheet(); passThrough.replaceSync('* { pointer-events: auto !important; }'); }
    const sheets = document.adoptedStyleSheets;
    let stack;
    try { document.adoptedStyleSheets = [...sheets, passThrough]; stack = at.elementsFromPoint(x, y); } finally { document.adoptedStyleSheets = sheets; }
    for (const n of stack) {
      if (n === el || n.contains(el)) break;   // reached the field: the rest is under it
      if (mine(n)) continue;
      // A see-through layer (a placeholder or an outline) does not hide the field.
      if (/^(IMG|VIDEO)$/.test(n.tagName) || !/^(transparent|rgba\(.*,\s*0\))$/.test(getComputedStyle(n).backgroundColor)) return true;
    }
    return false;
  }

  // A content script can open closed shadow roots too; a plain page only sees open ones.
  // Fillup's own panel is skipped, and chrome.dom throws on non-HTML elements such as SVG.
  function shadowOf(el) {
    if (!(el instanceof HTMLElement) || el.hasAttribute('data-fillup-panel')) return null;
    return globalThis.chrome && chrome.dom && chrome.dom.openOrClosedShadowRoot ? chrome.dom.openOrClosedShadowRoot(el) : el.shadowRoot;
  }

  function collect(root, out) {
    for (const el of root.querySelectorAll(NATIVE + ',' + TRIGGER)) out.push(el);
    for (const el of root.querySelectorAll('*')) { const sr = shadowOf(el); if (sr) collect(sr, out); }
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

  // A field under a cookie banner or pop-up is listed, never filled, and has no answer box in the panel.
  const HIDDEN = 'Hidden behind something on the page: close it, then click Fillup again';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const EMPTY_CHOICE = /^(select|choose|please|pick|search|none$|--)/i;
  const NEVER_CLICK = /\b(submit|apply|next|continue|save|send|finish|confirm|sign|pay|delete|remove)\b/i;

  // The single place a click can happen. Refuses anything that is not a radio
  // option, a dropdown, or a choice inside a dropdown.
  function safeClick(el) {
    const isRadio = el.tagName === 'INPUT' && el.type === 'radio';
    const isOption = el.matches(OPTION);
    const isTrigger = el.matches(TRIGGER) || isPrompt(el);
    if (!isRadio && !isOption && !isTrigger) return false;
    // A choice that is really a submit button or a link away is never clicked.
    if (isOption && el.matches('button:not([type=button]),input[type=submit],input[type=image],a[href]:not([href^="#"])')) return false;
    if (isTrigger) {
      if (el.tagName === 'BUTTON' && el.type === 'submit' && el.form) return false;
      if (NEVER_CLICK.test(el.getAttribute('aria-label') || '') || el.matches('[type="submit"]')) return false;
    }
    mouseClick(el);
    return true;
  }

  // Click the way a mouse does: on whatever is drawn at the middle of the
  // element (Workday listens on the text inside its options, not the option),
  // with real coordinates, the button held, and focus moving on mousedown.
  // Some widget libraries (react-select, MUI) open on mousedown, not click.
  // Only safeClick and addEntry call this, after their own checks.
  function mouseClick(el) {
    // Off-screen, nothing can be hit-tested: bring it into view first (only as far as needed).
    try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* detached */ }
    let r = el.getBoundingClientRect();
    let x = r.left + Math.min(r.width / 2, 24), y = r.top + r.height / 2;
    let target = el;
    const root = el.getRootNode();
    const hit = (root.elementFromPoint ? root : document).elementFromPoint(x, y);
    if (hit && hit !== el && el.contains(hit)) target = hit;
    else if (el.matches(OPTION)) {
      // The element holding the option's text, where a mouse would land.
      const text = clean(el.textContent);
      for (let k = [...el.children].find((c) => clean(c.textContent) === text); k; k = [...k.children].find((c) => clean(c.textContent) === text)) target = k;
      r = target.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2;
    }
    const at = { bubbles: true, cancelable: true, composed: true, view: window, button: 0, buttons: 1, detail: 1, clientX: x, clientY: y };
    const up = Object.assign({}, at, { buttons: 0 });
    const pt = { pointerId: 1, pointerType: 'mouse', isPrimary: true };
    target.dispatchEvent(new PointerEvent('pointerdown', Object.assign({}, at, pt)));
    target.dispatchEvent(new MouseEvent('mousedown', at));
    const focusable = target.closest('input,select,textarea,button,a[href],[tabindex]');
    if (focusable && focusable !== document.activeElement) { try { focusable.focus({ preventScroll: true }); } catch (e) { /* not focusable */ } }
    target.dispatchEvent(new PointerEvent('pointerup', Object.assign({}, up, pt)));
    target.dispatchEvent(new MouseEvent('mouseup', up));
    target.dispatchEvent(new MouseEvent('click', up));
  }

  // An open pop-up list (Workday's stay open until you click elsewhere) covers the fields
  // below it: close it with a click on an empty spot of the page.
  function closeOpenLists() {
    if (!choices().some(visible) && !deepAll('[data-automation-id="activeListContainer"]').some(drawn)) return false;
    const at = { bubbles: true, cancelable: true, composed: true, view: window, button: 0, clientX: 1, clientY: 1 };
    for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) document.body.dispatchEvent(new (t.startsWith('pointer') ? PointerEvent : MouseEvent)(t, at));
    return true;
  }

  // A section's own "Add" / "Add another" button for jobs or schools (never a link,
  // and never a button that would send a form).
  function addButton(sec) {
    return deepAll('button,[role="button"]').find((b) => {
      const t = clean(b.textContent || b.getAttribute('aria-label') || '');
      return t.length <= 40 && /^\+?\s*add( another)?\b/i.test(t) && !NEVER_CLICK.test(t) && visible(b) && sectionOf(b) === sec
        && !(b.form && (b.type === 'submit' || b.type === 'image')) && !b.closest('a[href]');
    });
  }
  // Type like a person, one key at a time: Workday's search boxes ignore a value set all at once.
  function typeInto(el, text, noEnter) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    const key = (type, k) => el.dispatchEvent(new KeyboardEvent(type, { key: k, code: k.length === 1 ? 'Key' + k.toUpperCase() : k,
      keyCode: k === 'Enter' ? 13 : k.toUpperCase().charCodeAt(0), which: k === 'Enter' ? 13 : k.toUpperCase().charCodeAt(0), bubbles: true, cancelable: true, composed: true }));
    try { el.focus({ preventScroll: true }); } catch (e) { /* not focusable */ }
    setter.call(el, '');
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' }));
    for (const ch of String(text)) {
      key('keydown', ch); key('keypress', ch);
      el.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType: 'insertText', data: ch }));
      setter.call(el, el.value + ch);
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: ch }));
      key('keyup', ch);
    }
    if (!noEnter) { key('keydown', 'Enter'); key('keyup', 'Enter'); }
    else fire(el);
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
    for (const n of root.querySelectorAll('*')) { const sr = shadowOf(n); if (sr) deepAll(sel, sr, out); }
    return out;
  }

  // Dropdowns built from buttons and lists: open it, find the matching choice, pick it.
  async function pickFromList(el, value, key) {
    const before = shownOptions();
    if (!safeClick(el)) return { why: 'Could not use this dropdown: choose it yourself' };
    const res = await chooseOption(el, value, key, before);
    if (res.left) {
      await sleep(120);
      if (res.left.isConnected && visible(res.left)) safeClick(el);   // still open: click it shut
    }
    return res;
  }

  // Choices on screen now. A list that does not say which dropdown it belongs to
  // counts only if it appeared after the dropdown was used.
  // Workday's chips are role="option" too, inside the box's list of picked items: never choices.
  // An empty Workday list shows a "No Items." row marked as an option: not a choice either.
  const choices = () => deepAll(OPTION).filter((o) => !o.closest('[data-automation-id="selectedItemList"]') && !/^no (items|results|matches)\b/i.test(clean(o.textContent)));
  // A choice is on show when it is visible, or sits in an open list that is (long lists scroll).
  const shownChoice = (o) => visible(o) || (() => { const l = o.closest('[role="listbox"],[data-automation-id="activeListContainer"]'); return !!l && drawn(l); })();
  const shownOptions = () => new Set(choices().filter(shownChoice));

  // The list el opened (by a click, or by typing into a search box): click the
  // choice that matches value. before: shownOptions() from just before el was used.
  async function chooseOption(el, value, key, before) {
    let opts = [];
    for (let i = 0; i < 12 && !opts.length; i++) {
      await sleep(120);
      const id = el.getAttribute('aria-controls') || el.getAttribute('aria-owns');
      const box = id && byId(el, id);
      // Choices scrolled out of an open list's view are still choices: the list is what must be on screen.
      opts = box ? (drawn(box) ? [...box.querySelectorAll(OPTION)].filter((o) => !/^no (items|results|matches)\b/i.test(clean(o.textContent))) : [])
        : choices().filter((o) => !before.has(o) && shownChoice(o));
      // An option wrapping another option (Workday) counts once, as the outer one.
      opts = opts.filter((o) => !opts.some((p) => p !== o && p.contains(o)));
    }
    const close = () => {
      for (const t of [document.activeElement, el]) if (t) t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    };
    // Escape clears what was typed in a search box (react-select, Places), so only send it to one whose list opened.
    if (!opts.length) { if (el.tagName !== 'INPUT') close(); return { why: 'Could not open this dropdown: choose it yourself' }; }
    const texts = opts.map((o) => clean(o.textContent));
    const mo = R.matchAnswer(value, texts, key);
    if (!mo) {
      close();
      return { why: `No option matches "${value}"`, left: opts[0] };
    }
    safeClick(opts[mo.index]);
    await sleep(200);
    const confirmed = el.isConnected && R.norm(el.tagName === 'INPUT' ? el.value : labelText(el)).includes(R.norm(texts[mo.index]));
    return { ok: true, text: texts[mo.index], sure: mo.sure, confirmed };
  }

  // Workday's search-and-pick boxes: a text input with a list icon that opens a
  // pop-up list and turns each choice into a chip with an ✕. Its placeholder says
  // "Search", but it is a question, not a site search bar.
  const PROMPT_BOX = '[data-automation-id="multiselectInputContainer"],[data-automation-id="multiSelectContainer"]';
  function isPrompt(el) {
    if (el.tagName !== 'INPUT' || el.type === 'search') return false;
    if (el.getAttribute('data-uxi-widget-type') === 'selectinput' || el.closest(PROMPT_BOX)) return true;
    let p = el.parentElement;
    for (let i = 0; i < 2 && p; i++, p = p.parentElement) if (p.querySelector('[data-automation-id="promptIcon"]')) return true;
    return false;
  }
  function promptBox(el) {
    return el.closest(PROMPT_BOX) || el.closest('[data-automation-id^="formField"]') || el.parentElement;
  }
  // The choices already picked in a search-and-pick box, as their chips' text.
  function chipsOf(el) {
    return [...promptBox(el).querySelectorAll('[data-automation-id="selectedItem"]')].filter(drawn)
      .map((c) => clean(c.getAttribute('aria-label') || c.textContent)).filter(Boolean);
  }
  // Open the box's list and pick the choice matching value. A sure match on the
  // first page is taken; otherwise the box is searched, as a person would, and only
  // then a looser match from the first page. Confirmed only when its chip appears.
  async function pickPrompt(el, value, key, searchOnly) {
    const press = (k, code) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k, keyCode: code, bubbles: true }));
    const current = () => {
      const opts = choices().filter(shownChoice);
      return opts.filter((o) => !opts.some((p) => p !== o && p.contains(o)));
    };
    // An open list that says it found nothing. Only open lists are read, and only their
    // text: checking every node's visibility made big Workday pages freeze.
    const noItems = () => deepAll('[data-automation-id="activeListContainer"],[role="listbox"]')
      .some((l) => !l.closest('[data-automation-id="selectedItemList"]') && /^no (items|results|matches)\b/i.test(clean(l.textContent)) && drawn(l));
    const read = (opts) => { const texts = opts.map((o) => clean(o.textContent)); return { opts, texts, mo: opts.length ? R.matchAnswer(value, texts, key) : null }; };
    // Click the box open and wait for its list.
    const open = async () => {
      const before = new Set(current());
      if (!safeClick(el)) return null;
      let opts = [];
      for (let i = 0; i < 12 && !opts.length; i++) { await sleep(120); opts = current().filter((o) => !before.has(o)); }
      return read(opts);
    };
    // Type a search and press Enter. Workday asks its server, so wait until the
    // list changes (up to 5 s), or until it says there's nothing.
    // When the search finds exactly one match, Workday picks it on Enter and closes the
    // list: a new chip is the answer then.
    const search = async (q) => {
      const was = current().map((o) => clean(o.textContent)).join('|');
      const chipsBefore = chipsOf(el);
      typeInto(el, q);
      let opts = [];
      for (let i = 0; i < 48; i++) {
        await sleep(125);
        const chips = chipsOf(el);
        if (chips.length > chipsBefore.length) {
          const t = chips.find((c) => !chipsBefore.includes(c)) || chips[chips.length - 1];
          const mo = R.matchAnswer(value, [t], key);
          return { opts: [], texts: [], mo: null, chip: t, sure: !!(mo && mo.sure) };
        }
        opts = current();
        if (opts.length && opts.map((o) => clean(o.textContent)).join('|') !== was) break;
        // The list says it found nothing (the empty list opened by the click says so too, so wait a moment first).
        if (i >= 12 && noItems()) { opts = []; break; }
      }
      return read(opts);
    };
    // Lists that close only when you click elsewhere: click an empty spot of the page.
    const closeLists = async () => {
      if (el.value) setValue(el, '');
      press('Escape', 27);
      if (choices().some(visible)) {
        const at = { bubbles: true, cancelable: true, composed: true, view: window, button: 0, clientX: 1, clientY: 1 };
        for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) document.body.dispatchEvent(new (t.startsWith('pointer') ? PointerEvent : MouseEvent)(t, at));
      }
      el.blur();
      await sleep(150);
    };
    const finish = async (o, text, sure) => {
      const had = chipsOf(el).length;
      safeClick(o);
      const want = R.norm(text);
      const match = () => chipsOf(el).some((c) => R.norm(c).includes(want) || want.includes(R.norm(c)));
      for (let i = 0; i < 12 && !match() && chipsOf(el).length === had; i++) await sleep(125);
      const confirmed = match();
      await closeLists();
      return { ok: true, text, sure, confirmed };
    };
    // A skills box lists nothing until you type, so go straight to searching.
    let first = { opts: [], texts: [], mo: null };
    if (searchOnly) safeClick(el);
    else first = await open();
    if (!first) return { why: 'Could not use this field: choose it yourself' };
    if (first.mo && first.mo.sure) return finish(first.opts[first.mo.index], first.texts[first.mo.index], true);
    // Search for the whole answer first ("Memorial University of Newfoundland"), then
    // its first real word ("Heterosexual / straight" → "Heterosexual").
    const word = (clean(value).match(/[\p{L}\p{N}][\p{L}\p{N}'-]{2,}/u) || [clean(value)])[0];
    let found = { opts: [], texts: [], mo: null };
    const picked = async (f) => { await closeLists(); return { ok: true, text: f.chip, sure: f.sure, confirmed: true }; };
    if (clean(value).length <= 50 && clean(value) !== word) {
      found = await search(clean(value));
      if (found.chip) return picked(found);
    }
    if (!found.mo) {
      if (!current().length) safeClick(el);   // the list closed: open it again before the next search
      found = await search(word);
      if (found.chip) return picked(found);
    }
    if (found.mo) return finish(found.opts[found.mo.index], found.texts[found.mo.index], found.mo.sure);
    if (first.mo) {
      // The search didn't help: go back to the first page and take its looser match.
      await closeLists();
      const again = await open();
      const i = again ? again.texts.indexOf(first.texts[first.mo.index]) : -1;
      if (i >= 0) return finish(again.opts[i], again.texts[i], false);
    }
    await closeLists();
    if (!first.opts.length && !found.opts.length) return { why: `Nothing in its list matched "${word}": choose it yourself` };
    return { why: `No option matches "${value}"` };
  }

  // Fields Fillup has filled carry a marker, so a second click on the icon can
  // report them as its own work instead of "already had a value".
  const stamp = (el, status) => { if (status) el.setAttribute('data-fillup', status); else el.removeAttribute('data-fillup'); };
  // The page can set this attribute too, so only Fillup's own two values count.
  const stamped = (el) => (/^(filled|check)$/.test(el.getAttribute('data-fillup')) ? el.getAttribute('data-fillup') : '');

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

  // data.again: a second pass after Fillup pressed "Add" for more jobs or schools.
  // It fills only the fields that appeared (data.seen holds every field of the first
  // pass) and carries on the job and school numbering (data.counters).
  // One fill at a time: a second call while one runs (the background retrying after a
  // frame error) gets the running fill's report instead of starting another.
  function run(data) {
    if (data.again) return fill(data);
    if (st.running) return st.running;
    st.running = fill(data).finally(() => { st.running = null; });
    return st.running;
  }

  async function fill(data) {
    if (!data.again) { clearMarks(); st.undo = []; st.fields = new Map(); }
    const P = data.profile;
    const counters = Object.assign({}, data.counters || {});
    const pieces = new Map();   // date boxes: group → { key, idx }
    const items = [];
    let already = 0;
    const seenGroups = new Set();
    const seenCustom = new WeakSet();
    const handledNative = new WeakSet();
    const pending = [];   // custom dropdowns to open after the first pass
    const retry = [];     // fields with other layouts to try if the form rejects the first
    const watch = [];     // everything typed in, to check for form errors afterwards
    if (closeOpenLists()) await sleep(300);
    const fields = collect(document, []);
    // Another field asks for the country code, so the phone number goes in without it.
    const codeField = (phone) => !/\binclud/i.test(labelFor(phone)) && fields.some((n) =>
      n !== phone && n.type !== 'hidden' && /country (phone )?code|phone (country )?code|dial(l)?ing code/i.test(labelFor(n) || ''));

    function add(el, kind, label, status, detail, extra) {
      const fid = ++st.seq;
      st.fields.set(fid, Object.assign({ el, kind, label, status }, extra || {}));
      const item = { fid, kind, label: cut(label || '(unlabelled field)', 90), status, detail: cut(String(detail || ''), 80), cat: (extra && extra.cat) || cat };
      // Open questions get a bigger answer box, and the AI can draft them.
      if (el.tagName === 'TEXTAREA' || (/\b(why|describe|tell us|explain|how would|what makes)\b/i.test(label || '') && String(label).length > 40)) item.long = true;
      if (status === 'none' && lastKey) item.key = lastKey;
      if (status === 'none' && lastUnknown) item.unknown = true;   // for the AI pass
      // Without real wording, a remembered answer would land on every such field.
      if (!label || R.isPlaceholderLabel(label)) item.noRemember = true;
      // Choices the person can pick from in the panel, for lists and radio groups.
      if (extra && extra.optLabels) item.opts = extra.optLabels.map((o) => cut(clean(o), 60)).slice(0, 80);
      else if (el.tagName === 'SELECT') item.opts = [...el.options].map((o) => cut(clean(o.textContent), 60)).filter((o) => o && !EMPTY_CHOICE.test(o)).slice(0, 80);
      items.push(item);
      return item;
    }

    let cat = '';   // the kind of information the field being handled belongs to
    let lastKey = '';   // for an empty field, the profile detail it asked for
    let lastUnknown = false;   // the rules did not recognise the field's question

    // Which saved answer does this field want? Returns { value, sure } or { reason }.
    function decide(desc) {
      const d = decideInner(desc);
      cat = d.reason ? '' : (d.cat || R.category(d.key, d.idx));
      lastKey = d.reason && d.key && !d.idx ? d.key : '';
      lastUnknown = !!d.unknown;
      return d;
    }
    function decideInner(desc) {
      const cx = R.matchCustom(desc.rawLabel, P.custom);
      // A job or school detail comes from that entry in the profile, never from a saved
      // answer: "Role Description" answered once on one form must not land in every job.
      const early = R.matchKey(desc);
      const listed = early && !early.ambiguous && R.LIST_KEYS.has(early.key);
      if (cx && cx.exact && !listed) return { value: cx.a, sure: true };
      const link = R.matchExtraLink(desc, P.extraLinks);
      if (link) return { value: link, sure: true, cat: 'Links' };
      const m = R.matchKey(desc);
      if (m && m.ambiguous) return { reason: 'Two questions in one: answer it yourself' };
      if (m) {
        let idx = 0;
        if (R.LIST_KEYS.has(m.key) && !m.first) {
          const g = desc.group && pieces.get(desc.group);
          if (g && g.key === m.key) idx = g.idx;
          else { idx = counters[m.key] || 0; counters[m.key] = idx + 1; if (desc.group) pieces.set(desc.group, { key: m.key, idx }); }
        }
        const v = R.valueFor(P, m.key, idx);
        if (!v) return { reason: 'Not in your profile: ' + R.friendly(m.key), key: m.key, idx };
        return { value: v, key: m.key, idx, sure: !R.CHECK_KEYS.has(m.key) };
      }
      if (cx && !listed) return { value: cx.a, sure: false };
      return desc.rawLabel ? { reason: 'Fillup does not know this question yet', unknown: true } : { reason: 'No label found for this field' };
    }

    function describe(el, rawLabel) {
      const attr = R.norm([el.name, el.id, el.getAttribute('placeholder'), el.getAttribute('data-automation-id')].filter(Boolean).join(' '));
      const ac = (el.getAttribute('autocomplete') || '').toLowerCase().split(/\s+/).filter(Boolean);
      // A date split into boxes (Workday's month and year): every box of one date
      // belongs to the same job or school, so they share one entry number.
      const piece = /\b(month|year|day|mm|yyyy|dd)\b/.test(R.norm(rawLabel) + ' ' + attr);
      const group = piece ? ((el.id || '').replace(/[-_]*(date)?[-_]*section[-_]*(month|year|day).*$/i, '').replace(/[-_]*(month|year|day)[-_]*(input)?$/i, '') || el.parentElement) : null;
      // The field's own name can say which section it is in ("workExperience-3--roleDescription").
      const section = sectionOf(el) || (/\b(education|school)\b/.test(attr) ? 'education' : /\b(work ?experience|employment)\b/.test(attr) ? 'experience' : null);
      return { rawLabel, label: R.norm(rawLabel), attr, ac, type: (el.type || '').toLowerCase(), section, group };
    }

    for (const el of fields) {
      if (data.seen && data.seen.has(el)) continue;
      cat = '';
      lastKey = '';
      lastUnknown = false;
      const tag = el.tagName;
      const type = (el.getAttribute('type') || el.type || '').toLowerCase();
      const native = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';

      // Dropdowns built from divs and buttons differ on every site.
      if (!native) {
        if (seenCustom.has(el) || !drawn(el)) continue;
        // A wrapper around a visible native control is handled as that control.
        const inner = [...el.querySelectorAll(NATIVE)];
        if (inner.some((n) => n.type !== 'hidden' && drawn(n))) continue;
        el.querySelectorAll(TRIGGER).forEach((n) => seenCustom.add(n));
        inner.forEach((n) => handledNative.add(n));   // the widget's own hidden field
        // Language pickers and account menus in the page header are not part of the form.
        if (el.closest('header,nav,footer,[role="banner"],[role="navigation"],[role="menubar"],[role="menu"]')) continue;
        const lab = inner.map(labelFor).find(Boolean) || labelFor(el) || '';
        if (!lab) continue;
        // Often only Fillup's own last list is in the way: close it and look again.
        if (covered(el)) { closeOpenLists(); await sleep(300); }
        if (covered(el)) { add(el, 'hint', lab, 'none', HIDDEN); continue; }
        const shown = labelText(el);
        if (shown && shown !== lab && !EMPTY_CHOICE.test(shown)) {
          decide(describe(el, lab));   // even when skipped, so job 2 still gets job 2's data
          if (!stamped(el)) { already++; continue; }
          mark(el, stamped(el));
          add(el, 'custom', lab, stamped(el), shown);
          continue;
        }
        const d = decide(describe(el, lab));
        if (d.reason) { add(el, 'custom', lab, 'none', d.reason); continue; }
        pending.push({ el, lab, d, cat });
        continue;
      }
      // The one checkbox Fillup ticks: a job entry's "I currently work here", for a saved
      // job with no end date. It is ticked only, never unticked.
      // Workday draws its own box and hides the real one (opacity 0): its visible label counts.
      if (type === 'checkbox' && !el.disabled && !el.checked && (visible(el) || [...(el.labels || [])].some(visible) || (drawn(el.parentElement) && !covered(el.parentElement)))) {
        const lab = labelFor(el);
        const desc = describe(el, lab);
        const m = desc.section === 'experience' ? R.matchKey(desc) : null;
        if (m && m.key === 'expCurrent') {
          const d = decide(desc);
          if (d.value === 'Yes') {
            mouseClick(el);
            await sleep(300);
            if (el.checked) {
              st.undo.push({ kind: 'radio', el });
              stamp(el, 'filled');
              mark(el.closest('label') || el.parentElement || el, 'filled');
              add(el, 'text', lab, 'filled', 'Ticked: you still work here');
            }
          }
          continue;
        }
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
        const picked = usable.find((r) => r.checked);
        if (picked && stamped(picked)) {
          const lab = groupLabel(usable);
          decide(describe(el, lab));
          const again = stamped(picked);
          st.undo.push({ kind: 'radio', el: picked });
          mark(picked.closest('label') || picked.parentElement || picked, again);
          add(picked, 'radio', lab, again, labelFor(picked) || picked.value, { radios: usable, optLabels: usable.map((r) => labelFor(r) || r.value) });
          continue;
        }
        if (picked) { decide(describe(el, groupLabel(usable))); already++; continue; }
        const rawLabel = groupLabel(usable);
        const optLabels = usable.map((r) => labelFor(r) || r.value);
        const desc = describe(el, rawLabel);
        if (SKIP_ATTR.test(desc.attr)) continue;
        const d = decide(desc);
        if (d.reason) { add(usable[0], 'radio', rawLabel, 'none', d.reason, { radios: usable, optLabels }); continue; }
        const mo = R.matchAnswer(d.value, optLabels, d.key);
        if (!mo) { add(usable[0], 'radio', rawLabel, 'none', `No option matches "${d.value}"`, { radios: usable, optLabels }); continue; }
        const chosen = usable[mo.index];
        pickRadio(chosen);
        st.undo.push({ kind: 'radio', el: chosen });
        stamp(chosen, d.sure && mo.sure ? 'filled' : 'check');
        const status = d.sure && mo.sure ? 'filled' : 'check';
        mark(chosen.closest('label') || chosen.parentElement || chosen, status);
        add(chosen, 'radio', rawLabel, status, optLabels[mo.index], { radios: usable, optLabels });
        continue;
      }

      const rawLabel = labelFor(el);
      const desc = describe(el, rawLabel);

      // Workday's search-and-pick boxes say "Search" but answer a question.
      if (isPrompt(el) && rawLabel && !el.closest('header,nav,footer,[role="banner"],[role="navigation"],[role="search"]')) {
        // Only a box a person can see is typed into; an invisible one is left alone like any trap field.
        const chips = chipsOf(el);
        if (!drawn(el)) { if (chips.length && drawn(promptBox(el))) already++; continue; }
        if (covered(el)) { add(el, 'hint', rawLabel, 'none', HIDDEN); continue; }
        if (chips.length) {
          decide(desc);
          if (!stamped(el)) { already++; continue; }
          mark(promptBox(el), stamped(el));
          add(el, 'prompt', rawLabel, stamped(el), chips.join(', '));
          continue;
        }
        const d = decide(desc);
        if (d.reason) { add(el, 'prompt', rawLabel, 'none', d.reason); continue; }
        // A skills box takes one chip per skill.
        const many = d.key === 'skills' ? (P.skills || []).filter(Boolean).slice(0, 20) : null;
        pending.push({ el, lab: rawLabel, d, cat, prompt: true, many });
        continue;
      }
      if (SKIP_ATTR.test(desc.attr) || (desc.label.length < 40 && SKIP_ATTR.test(desc.label))) continue;

      if (type === 'file') {
        const what = desc.label + ' ' + desc.attr;
        if (el.files && el.files.length) {
          if (!stamped(el)) { already++; continue; }
          st.undo.push({ kind: 'file', el });
          add(el, 'file', rawLabel || 'Resume', 'check', 'Attached ' + el.files[0].name, { cat: 'Documents' });
          continue;
        }
        if (/\bresume\b|\bcv\b|curriculum/.test(what) && !/cover/.test(what)) {
          if (!data.resume) { add(el, 'file', rawLabel || 'Resume', 'none', 'Not in your profile: resume file'); continue; }
          try {
            attach(el, data.resume);
            st.undo.push({ kind: 'file', el });
            stamp(el, 'check');
            add(el, 'file', rawLabel || 'Resume', 'check', 'Attached ' + data.resume.name, { cat: 'Documents' });
          } catch (e) {
            add(el, 'file', rawLabel || 'Resume', 'none', 'Could not attach the file here');
          }
        } else {
          add(el, 'file', rawLabel || 'File upload', 'none', 'File upload: add the file yourself');
        }
        continue;
      }

      // A hidden <select> usually sits behind a styled dropdown. If no clickable
      // widget was found for it, set the hidden list itself and ask for a check.
      let hiddenList = false;
      if (drawn(el) && covered(el)) { add(el, 'hint', rawLabel || el.name, 'none', HIDDEN); continue; }
      // Workday's month and year boxes are near-zero inputs inside the visible "MM" and
      // "YYYY" pieces a person clicks: the piece holding only this box counts as the box.
      const datePiece = el.getAttribute('role') === 'spinbutton' && !drawn(el) && el.parentElement
        && el.parentElement.querySelectorAll('input').length === 1 && visible(el.parentElement);
      if (!datePiece && !visible(el)) {
        if (handledNative.has(el) || tag !== 'SELECT' || el.options.length < 2) continue;
        let box = el.parentElement, shownBox = null;
        for (let i = 0; i < 3 && box; i++, box = box.parentElement) {
          // Stop at a box that holds other fields: it is no longer this field's own wrapper.
          if ([...box.querySelectorAll(NATIVE)].some((n) => n !== el && n.type !== 'hidden')) break;
          if (box.querySelector(TRIGGER)) { shownBox = null; break; }
          if (!shownBox && visible(box)) shownBox = box;
        }
        if (!shownBox || el.closest('template,[hidden],[aria-hidden="true"]')) continue;
        hiddenList = true;
      }

      if (tag === 'SELECT') {
        if (el.multiple) { add(el, 'select', rawLabel, 'none', 'Pick-several list: choose yourself'); continue; }
        if (el.selectedIndex > 0 && el.value) {
          decide(desc);
          if (!stamped(el)) { already++; continue; }
          st.undo.push({ kind: 'value', el, prev: '' });   // Fillup only fills empty fields
          mark(hiddenList ? el.parentElement : el, stamped(el));
          add(el, 'select', rawLabel, stamped(el), clean(el.options[el.selectedIndex].textContent));
          continue;
        }
        const d = decide(desc);
        if (d.reason) { add(el, 'select', rawLabel, 'none', d.reason); continue; }
        const opts = [...el.options];
        const texts = opts.map((o) => (o.disabled || (!o.value && !clean(o.textContent)) ? '' : clean(o.textContent)));
        const tries = R.DATE_KEYS.has(d.key) ? R.dateCandidates(d.value, desc) : [d.value];
        let mo = null;
        for (const t of tries) { mo = R.matchAnswer(t, texts, d.key); if (mo) break; }
        if (!mo) { add(el, 'select', rawLabel, 'none', `No option matches "${d.value}"`); continue; }
        st.undo.push({ kind: 'value', el, prev: el.value });
        setValue(el, opts[mo.index].value);
        const status = d.sure && mo.sure && !hiddenList ? 'filled' : 'check';
        mark(hiddenList ? el.parentElement : el, status);
        stamp(el, status);
        add(el, 'select', rawLabel, status, texts[mo.index] + (hiddenList ? ' (check that the dropdown shows this)' : ''));
        continue;
      }

      // Text inputs and textareas.
      if (el.value) {
        decide(desc);
        if (!stamped(el)) { already++; continue; }
        st.undo.push({ kind: 'value', el, prev: '' });
        mark(el, stamped(el));
        add(el, 'text', rawLabel || el.name, stamped(el), el.value);
        continue;
      }
      const d = decide(desc);
      // A job you still have has no end date: nothing to fill, nothing to report.
      if (d.reason && d.key === 'expEnd' && R.valueFor(P, 'expCurrent', d.idx) === 'Yes') continue;
      if (d.reason) { add(el, 'text', rawLabel || el.name, 'none', d.reason); continue; }
      let cands = [d.value];
      if (d.key === 'phone') cands = R.phoneCandidates(d.value, codeField(el));
      else if (R.DATE_KEYS.has(d.key)) cands = R.dateCandidates(d.value, Object.assign({ placeholder: el.getAttribute('placeholder') }, desc));
      const value = cands[0];
      st.undo.push({ kind: 'value', el, prev: el.value });
      const before = el.getAttribute('role') === 'combobox' ? shownOptions() : null;
      // Date pieces (Workday's month and year boxes) only take typed keys.
      if (el.getAttribute('role') === 'spinbutton') typeInto(el, value, true);
      else setValue(el, value);
      const searchBox = el.getAttribute('role') === 'combobox' || el.hasAttribute('aria-autocomplete') || el.hasAttribute('list');
      // A search box that lists matches as you type: pick the matching one.
      const pick = el.getAttribute('role') === 'combobox' ? await chooseOption(el, value, d.key, before) : {};
      const status = d.sure && (!searchBox || (pick.ok && pick.sure && pick.confirmed)) ? 'filled' : 'check';
      mark(el, status);
      stamp(el, status);
      const item = add(el, 'text', rawLabel || el.name, status, pick.ok ? pick.text : searchBox ? value + ' (pick the matching item from its list)' : value);
      watch.push({ el, item });
      if (cands.length > 1) retry.push({ el, item, cands, i: 0 });
    }

    for (const p of pending) {
      try { await pickPending(p); } catch (e) { add(p.el, p.prompt ? 'prompt' : 'custom', p.lab, 'none', 'Could not use this field: choose it yourself'); }
    }
    async function pickPending(p) {
      if (p.many) {
        const added = [];
        for (const skill of p.many) {
          const res = await pickPrompt(p.el, skill, 'skills', true);
          if (res.ok && res.confirmed) added.push(res.text);
        }
        if (!added.length) { add(p.el, 'prompt', p.lab, 'none', 'None of your skills were in its list: add them yourself'); return; }
        mark(promptBox(p.el), 'check');
        stamp(p.el, 'check');
        add(p.el, 'prompt', p.lab, 'check', `Added ${added.length} of ${p.many.length} skills: ${added.join(', ')}`, { cat: p.cat });
        return;
      }
      const kind = p.prompt ? 'prompt' : 'custom';
      const res = p.prompt ? await pickPrompt(p.el, p.d.value, p.d.key) : await pickFromList(p.el, p.d.value, p.d.key);
      if (!res.ok) { add(p.el, kind, p.lab, 'none', res.why); return; }
      const status = p.d.sure && res.sure && res.confirmed ? 'filled' : 'check';
      mark(p.prompt ? promptBox(p.el) : p.el, status);
      stamp(p.el, status);
      add(p.el, kind, p.lab, status, res.text, { cat: p.cat });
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
          r.item.detail = cut(r.cands[r.i] + ' (reformatted after the form rejected it)', 110);
          again = true;
        }
        if (!again) break;
      }
      for (const w of watch) {
        if (!w.el.isConnected || !invalid(w.el)) continue;
        w.item.status = 'check';
        stamp(w.el, 'check');
        w.item.detail = cut(w.item.detail + ' (the form shows an error here)', 110);
        st.fields.get(w.item.fid).status = 'check';
        w.el.style.outline = '2px solid ' + AMBER;
      }
    }

    // More jobs or schools saved than the form shows: press the section's own "Add"
    // button for each missing one (at most 5), then fill again. If that can't be
    // done, point the person at the button instead.
    const SECTIONS = [
      ['experience', 'Work experience', ['expTitle', 'expCompany', 'expLocation', 'expStart', 'expEnd', 'expDescription'], P.experience, 'job', 'jobs'],
      ['education', 'Education', ['eduSchool', 'eduDegree', 'eduField', 'eduGpa', 'eduStart', 'eduEnd'], P.education, 'school', 'schools'],
    ];
    let added = 0;
    for (const [sec, title, keys, list, one, many] of SECTIONS) {
      const used = Math.max(0, ...keys.map((k) => counters[k] || 0));
      const left = (list || []).length - used;
      if (left <= 0) continue;
      let btn = addButton(sec);
      if (!btn) continue;
      const name = cut(clean(btn.textContent || btn.getAttribute('aria-label') || 'Add'), 30);
      // Entries Fillup itself added on this page and that are still unfilled count as used,
      // so a second click never adds them again.
      const prior = Number(btn.closest('[role="group"],section,form,body').getAttribute('data-fillup-added-' + sec) || 0);
      if (!data.again && prior < left) {
        const host = btn.closest('[role="group"],section,form,body');
        for (let i = 0; i < Math.min(left - prior, 5) && btn; i++) {
          mouseClick(btn);
          added++;
          host.setAttribute('data-fillup-added-' + sec, String(prior + i + 1));
          // Workday draws the new entry, then swaps "Add" for "Add Another".
          btn = null;
          for (let w = 0; w < 20 && !btn; w++) { await sleep(150); btn = addButton(sec); }
        }
        continue;
      }
      if (!used) continue;
      add(btn, 'hint', title, 'none', `${left} more ${left === 1 ? one : many} saved. Click "${name}" on the page, then click Fillup again.`, { cat: title });
    }
    if (added) {
      await sleep(500);
      const next = await fill(Object.assign({}, data, { again: true, seen: new Set(fields), counters }));
      const out = { items: items.concat(next.items), already: already + next.already, frame: '', addedEntries: added };
      st.last = { id: data.runId, out };
      return out;
    }

    // Nothing here: the form may sit in a frame from another site, which Fillup can't reach.
    const out = { items, already, frame: items.length || already ? '' : formFrame() };
    if (!data.again) st.last = { id: data.runId, out };
    return out;
  }

  // The largest visible frame from another site, so the panel can link to it.
  function formFrame() {
    let best = '', area = 0;
    for (const f of deepAll('iframe[src]')) {
      let u;
      try { u = new URL(f.src, location.href); } catch (e) { continue; }
      if (!/^https?:$/.test(u.protocol) || u.origin === location.origin || !visible(f)) continue;
      const r = f.getBoundingClientRect();
      if (r.width * r.height > area) { area = r.width * r.height; best = u.href; }
    }
    return best;
  }

  function undo() {
    for (const u of st.undo.reverse()) {
      try {
        stamp(u.el, null);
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

  // The person typed an answer for an empty field in the panel: put it on the page.
  // opts.status: how to mark it ('check' for AI suggestions). opts.key: the profile detail, for matching choices.
  async function fillOne(fid, value, opts) {
    opts = opts || {};
    const as = opts.status === 'check' ? 'check' : 'filled';
    const f = st.fields.get(fid);
    if (!f || !f.el.isConnected) return { ok: false, why: 'That field is no longer on the page.' };
    const v = f.el.tagName === 'TEXTAREA' ? String(value || '').trim() : clean(value);
    if (!v) return { ok: false, why: 'Type an answer first.' };
    const done = (target, shown) => {
      f.status = as;
      stamp(f.el, as);
      mark(target, as);
      return { ok: true, shown };
    };
    if (f.kind === 'file') return { ok: false, why: 'Files have to be added on the page itself.' };
    if (f.kind === 'radio') {
      const mo = R.matchAnswer(v, f.optLabels, opts.key);
      if (!mo) return { ok: false, why: 'None of the choices match that.' };
      const r = f.radios[mo.index];
      pickRadio(r);
      st.undo.push({ kind: 'radio', el: r });
      f.el = r;
      return done(r.closest('label') || r.parentElement || r, f.optLabels[mo.index]);
    }
    if (f.el.tagName === 'SELECT') {
      const choices = [...f.el.options];
      const mo = R.matchAnswer(v, choices.map((o) => (o.disabled ? '' : clean(o.textContent))), opts.key);
      if (!mo) return { ok: false, why: 'None of the choices match that.' };
      st.undo.push({ kind: 'value', el: f.el, prev: f.el.value });
      setValue(f.el, choices[mo.index].value);
      return done(f.el, clean(choices[mo.index].textContent));
    }
    if (f.kind === 'custom') {
      const res = await pickFromList(f.el, v, opts.key);
      return res.ok ? done(f.el, res.text) : { ok: false, why: res.why };
    }
    if (f.kind === 'prompt') {
      const res = await pickPrompt(f.el, v, opts.key);
      return res.ok ? done(promptBox(f.el), res.text) : { ok: false, why: res.why };
    }
    st.undo.push({ kind: 'value', el: f.el, prev: f.el.value });
    setValue(f.el, v);
    await sleep(300);
    if (invalid(f.el)) {
      mark(f.el, 'check');
      return { ok: true, shown: v + ' (the form shows an error here)' };
    }
    return done(f.el, v);
  }

  // The person ticked a "to check" answer as right: show it as filled on the page.
  function confirm(fid) {
    const f = st.fields.get(fid);
    if (!f) return false;
    f.status = 'filled';
    if (f.el.hasAttribute('data-fillup')) stamp(f.el, 'filled');
    const target = f.kind === 'radio' ? (f.el.closest('label') || f.el.parentElement || f.el) : f.el;
    for (const m of st.marks) if (m.el === target || m.el === f.el || m.el === f.el.parentElement) m.el.style.outline = '2px solid ' + GREEN;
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

  // A description of the page's form controls for bug reports. It lists how each
  // control is built and labelled, never what is typed into it.
  function describePage() {
    const rows = [];
    const extra = '[class*="select" i][tabindex],[class*="dropdown" i][tabindex],[class*="combo" i][tabindex],[class*="picker" i][tabindex]';
    const seen = new Set();
    for (const el of collect(document, []).concat(deepAll(extra))) {
      if (seen.has(el) || rows.length >= 80) continue;
      seen.add(el);
      const type = (el.getAttribute('type') || '').toLowerCase();
      if (type === 'hidden' || type === 'password') continue;
      const bits = [el.tagName.toLowerCase() + (type ? `[${type}]` : '')];
      for (const a of ['role', 'aria-haspopup', 'aria-owns', 'aria-controls', 'aria-autocomplete']) if (el.getAttribute(a)) bits.push(`${a}=${el.getAttribute(a)}`);
      if (typeof el.className === 'string' && el.className) bits.push('class=' + cut(el.className, 70));
      bits.push(visible(el) ? 'visible' : 'hidden');
      if (el.disabled) bits.push('disabled');
      if (el.readOnly) bits.push('readonly');
      if (el.options) bits.push(`options=${el.options.length}: ` + [...el.options].slice(0, 4).map((o) => cut(clean(o.textContent), 24)).join(' / '));
      bits.push('has value: ' + ((el.value || (el.tagName !== 'INPUT' && labelText(el))) ? 'yes' : 'no'));
      const parent = el.parentElement;
      if (parent) bits.push('inside ' + parent.tagName.toLowerCase() + (typeof parent.className === 'string' && parent.className ? '.' + cut(parent.className, 50) : ''));
      rows.push(`- "${cut(labelFor(el) || '(no label)', 60)}": ` + bits.join(', '));
    }
    return rows.join('\n');
  }

  // The report of the fill with this id, if it ran here (see background.js).
  function lastReport(id) { return id && st.last && st.last.id === id ? st.last.out : null; }

  globalThis.__fillup = { lastReport, run, undo, jump, confirm, fillOne, collectTyped, describePage };
})();
