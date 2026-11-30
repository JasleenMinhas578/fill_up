// Fillup profile page: create or unlock the vault, then edit what gets filled.
(function () {
  const $ = (id) => document.getElementById(id);

  const ICONS = {
    gear: ['M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6', 'M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14', 'M12 3v2', 'M12 19v2', 'M3 12h2', 'M19 12h2', 'M5.6 5.6l1.4 1.4', 'M17 17l1.4 1.4', 'M5.6 18.4l1.4-1.4', 'M17 7l1.4-1.4'],
    trash: ['M4 7h16', 'M10 11v6', 'M14 11v6', 'M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12', 'M9 7V4h6v3'] };
  function icon(name) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: 18, height: 18, fill: 'none', stroke: 'currentColor',
      'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
    for (const d of ICONS[name]) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); svg.append(p); }
    return svg;
  }

  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'icon') e.append(icon(v));
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
    return e;
  }

  const YN = ['Yes', 'No'];
  const YNP = ['Yes', 'No', 'Prefer not to say'];
  const PERSONAL = [
    ['firstName', 'First name'], ['middleName', 'Middle name'], ['lastName', 'Last name'],
    ['preferredName', 'Preferred name'], ['email', 'Email', { type: 'email' }], ['phone', 'Phone', { type: 'tel' }],
    ['address1', 'Address line 1'], ['address2', 'Address line 2'], ['city', 'City'],
    ['province', 'Province / state'], ['postalCode', 'Postal / ZIP code'], ['country', 'Country'],
    ['dateOfBirth', 'Date of birth', { type: 'date' }],
  ];
  const LINKS = [['linkedin', 'LinkedIn URL', { type: 'url' }], ['github', 'GitHub URL', { type: 'url' }], ['website', 'Portfolio / website', { type: 'url' }],
    ['twitter', 'X / Twitter URL', { type: 'url' }], ['instagram', 'Instagram URL', { type: 'url' }]];
  const COMMON = [
    ['workAuth', 'Legally authorized to work where you are applying?', { options: YN }],
    ['sponsorship', 'Need visa sponsorship now or in the future?', { options: YN }],
    ['over18', 'Are you 18 or older?', { options: YN }],
    ['relocate', 'Willing to relocate?', { options: YN }],
    ['previousEmployee', 'Worked for the employer before? (usual answer)', { options: YN }],
    ['citizenship', 'Country of citizenship'],
    ['gender', 'Gender', { list: 'dl-gender' }],
    ['pronouns', 'Pronouns'],
    ['orientation', 'Sexual orientation', { list: 'dl-orientation' }],
    ['race', 'Race / ethnicity', { list: 'dl-race' }],
    ['veteran', 'Veteran', { options: YNP }],
    ['disability', 'Disability', { options: YNP }],
    ['startDate', 'Earliest start date', { type: 'date' }],
    ['salary', 'Salary expectation'],
    ['noticePeriod', 'Notice period'],
    ['hearAbout', 'How did you hear about us? (usual answer)'],
  ];
  const EDUCATION = [
    ['school', 'School'], ['degree', 'Degree'], ['field', 'Field of study'],
    ['start', 'Start', { type: 'month' }], ['end', 'End (or expected)', { type: 'month' }], ['gpa', 'GPA'],
  ];
  const EXPERIENCE = [
    ['title', 'Job title'], ['company', 'Company'], ['location', 'Location'],
    ['start', 'Start', { type: 'month' }], ['end', 'End (blank if current)', { type: 'month' }],
    ['description', 'Description', { textarea: true, wide: true }],
  ];
  const GENDERS = ['Male', 'Female', 'Non-binary', 'Prefer not to say'];
  const ORIENTATIONS = ['Heterosexual / straight', 'Gay or lesbian', 'Bisexual', 'Queer', 'Asexual', 'Another orientation', 'Prefer not to say'];
  const RACES = ['Asian', 'South Asian', 'East Asian', 'Southeast Asian', 'Black or African American', 'Hispanic or Latino', 'Indigenous',
    'Middle Eastern', 'White', 'Two or more races', 'Prefer not to say'];

  // Forms word ethnicity in many ways. This only offers the wordings most often
  // used for people from a country; the person picks, and nothing is assumed.
  const HERITAGE = [
    [/^(india|pakistan|bangladesh|sri lanka|nepal|bhutan|maldives)$/, ['South Asian', 'Asian']],
    [/^(china|japan|south korea|korea|taiwan|hong kong|mongolia)$/, ['East Asian', 'Asian']],
    [/^(philippines|vietnam|thailand|indonesia|malaysia|singapore|myanmar|cambodia|laos)$/, ['Southeast Asian', 'Asian']],
    [/^(nigeria|ghana|kenya|ethiopia|south africa|jamaica|haiti|uganda|tanzania|cameroon|senegal|zimbabwe)$/, ['Black']],
    [/^(mexico|brazil|colombia|argentina|peru|chile|venezuela|ecuador|cuba|guatemala|dominican republic)$/, ['Hispanic or Latino']],
    [/^(iran|iraq|egypt|saudi arabia|lebanon|syria|jordan|turkey|uae|united arab emirates|morocco|algeria|tunisia)$/, ['Middle Eastern']],
  ];
  let suggestHost = null;

  function drawSuggest() {
    if (!suggestHost || !profile) return;
    const c = (profile.common.citizenship || '').trim();
    const row = c && !profile.common.race ? HERITAGE.find((r) => r[0].test(c.toLowerCase())) : null;
    if (!row) { suggestHost.replaceChildren(); return; }
    const pick = (t) => () => { profile.common.race = t; queueSave(); render(); document.getElementById('s-common').scrollIntoView(); };
    suggestHost.replaceChildren(h('div', { class: 'notice' },
      h('h3', { text: 'Not sure what to put for ethnicity?' }),
      h('p', { text: `Forms word it differently. People from ${c} are most often listed as ${row[1].join(' or ')}. Citizenship does not decide ethnicity, so choose what you identify as, or leave it blank. If a form only offers a broader group, Fillup picks that and flags it for you to check.` }),
      h('div', { class: 'actions' }, row[1].map((t) => h('button', { type: 'button', text: t, onclick: pick(t) })),
        h('button', { type: 'button', text: 'Prefer not to say', onclick: pick('Prefer not to say') }))));
  }

  let profile = null;
  let knownAnswers = new Set();   // saved answers (by question) this page has loaded or saved
  let saveTimer = null;

  // ---------- vault gate ----------

  let gateMode = 'create';

  // The three setup steps shown during first run: passphrase, details, try it.
  function steps(now) {
    const order = ['pass', 'resume', 'try'];
    $('setup-steps').hidden = !now;
    for (const li of $('setup-steps').children) {
      const i = order.indexOf(li.dataset.step), at = order.indexOf(now);
      li.dataset.state = i < at ? 'done' : i === at ? 'now' : 'later';
    }
  }

  function gate(mode) {
    gateMode = mode;
    $('app').hidden = true;
    $('start').hidden = true;
    $('gate').hidden = false;
    $('nav').replaceChildren();
    const create = mode === 'create';
    steps(create ? 'pass' : null);
    $('gate-title').textContent = create ? 'Welcome to Fillup' : 'Unlock Fillup';
    $('gate-text').textContent = create
      ? 'Save your details once, then fill job applications in one click. First, choose a passphrase of at least 8 characters. It locks your details on this computer and cannot be recovered, so write it down somewhere safe.'
      : 'Enter your passphrase to use Fillup.';
    $('pass2-wrap').hidden = !create;
    $('pass2').required = create;
    $('gate-restore').hidden = !create;
    $('gate-forgot').hidden = create;
    $('gate-go').textContent = create ? 'Continue' : 'Unlock';
    $('pass-hint').textContent = '';
    $('pass-hint').hidden = !create;
    Vault.stayUnlocked().then((on) => { $('stay').checked = on; });
    $('pass1').focus();
  }

  // Starting over: the details can't be recovered without the passphrase, so this
  // is also the way out when it is forgotten.
  async function eraseAll() {
    if (!confirm('Delete your profile, resumes and saved answers from this browser and start again? This cannot be undone. A backup file you exported can still be restored.')) return;
    clearTimeout(saveTimer);
    await Vault.erase();
    location.reload();
  }
  $('gate-erase').addEventListener('click', eraseAll);
  $('erase').addEventListener('click', eraseAll);

  // A value too long for its box shows in full on hover, straight away (a native
  // title tooltip waits about a second).
  const tip = h('div', { class: 'tip', 'aria-hidden': 'true', hidden: true });
  document.body.append(tip);
  $('app').addEventListener('mouseover', (e) => {
    const el = e.target;
    tip.hidden = true;
    if (!el.matches('input:not([type=checkbox]):not([type=radio]):not([type=file])') || !el.value || el.scrollWidth <= el.clientWidth) return;
    const r = el.getBoundingClientRect();
    tip.textContent = el.value;
    tip.hidden = false;
    tip.style.left = Math.max(4, Math.min(r.left, innerWidth - tip.offsetWidth - 4)) + 'px';
    // Below the field, or above it when there is no room left at the bottom of the window.
    tip.style.top = (r.bottom + 4 + tip.offsetHeight > innerHeight ? r.top - 4 - tip.offsetHeight : r.bottom + 4) + 'px';
  });
  for (const ev of ['mouseout', 'input', 'scroll']) addEventListener(ev, () => { tip.hidden = true; }, true);

  // Settings menu at the top right: opens on click, closes on Escape or a click elsewhere.
  const menuBtn = $('settings'), menu = $('settings-menu');
  menuBtn.append(icon('gear'));
  const openMenu = (on) => { menu.hidden = !on; menuBtn.setAttribute('aria-expanded', String(on)); };
  menuBtn.addEventListener('click', () => { openMenu(menu.hidden); if (!menu.hidden) menu.querySelector('button').focus(); });
  document.addEventListener('click', (e) => { if (!e.target.closest('.menu')) openMenu(false); });
  menu.addEventListener('keydown', (e) => { if (e.key === 'Escape') { openMenu(false); menuBtn.focus(); } });

  $('gate-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const err = $('gate-error');
    const p1 = $('pass1').value;
    err.textContent = '';
    if (gateMode === 'create' && p1 !== $('pass2').value) {
      err.textContent = 'The two passphrases do not match.';
      return;
    }
    $('gate-go').disabled = true;
    try {
      await Vault.setStayUnlocked($('stay').checked);
      if (gateMode === 'create') await Vault.create(p1);
      else if (!(await Vault.unlock(p1))) {
        err.textContent = 'That passphrase is not right.';
        return;
      }
      $('pass1').value = '';
      $('pass2').value = '';
      $('show-pass').checked = false;
      $('pass1').type = $('pass2').type = 'password';
      await app();
    } catch (e) {
      err.textContent = 'Could not open Fillup: ' + e.message;
    } finally {
      $('gate-go').disabled = false;
    }
  });

  // A plain-language strength hint while creating a passphrase.
  function strength(p) {
    if (!p) return '';
    const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9\s]/].filter((r) => r.test(p)).length;
    const words = p.trim().split(/\s+/).length;
    if (p.length < 8) return 'Too short: use at least 8 characters.';
    if (p.length >= 16 || (words >= 3 && p.length >= 12)) return 'Strong. Write it down somewhere safe.';
    if (p.length >= 12 && kinds >= 2) return 'Good. A few more characters, or an extra word, makes it stronger.';
    return 'Weak. Three or four unrelated words, like "lamp river orange cloud", are easy to remember and much stronger.';
  }
  $('pass1').addEventListener('input', () => {
    $('pass-hint').textContent = gateMode === 'create' ? strength($('pass1').value) : '';
  });

  $('show-pass').addEventListener('change', (ev) => {
    $('pass1').type = $('pass2').type = ev.target.checked ? 'text' : 'password';
  });

  // A backup opens only with the passphrase it was made with, so ask for it
  // below the button that chose the file. Nothing is replaced until it checks out.
  function restore(file, anchor) {
    const pass = h('input', { type: 'password', autocomplete: 'off', required: true });
    const err = h('p', { class: 'error', role: 'alert' });
    const go = h('button', { type: 'submit', class: 'primary', text: 'Restore' });
    const box = h('form', { class: 'restore' },
      h('label', {}, `Passphrase of the backup ${file.name}`, pass), err,
      h('div', { class: 'actions' }, go, h('button', { type: 'button', text: 'Cancel', onclick: () => box.remove() })));
    box.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      go.disabled = true;
      err.textContent = '';
      try {
        await Vault.importBackup(JSON.parse(await file.text()), pass.value);
        location.reload();
      } catch (e) {
        err.textContent = 'Could not restore: ' + (e instanceof SyntaxError ? 'that is not a Fillup backup file.' : e.message);
      } finally {
        go.disabled = false;
      }
    });
    document.querySelectorAll('form.restore').forEach((f) => f.remove());
    anchor.after(box);
    pass.focus();
  }
  $('gate-import').addEventListener('change', (ev) => {
    const f = ev.target.files[0];
    ev.target.value = '';
    if (f) restore(f, $('gate-restore'));
  });

  // ---------- saving ----------

  function queueSave() {
    clearTimeout(saveTimer);
    $('saved').textContent = 'Saving…';
    drawNav();
    drawSuggest();
    saveTimer = setTimeout(saveNow, 500);
  }

  async function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    try {
      // Answers saved from a form since this page loaded are kept; ones removed here stay removed.
      const have = new Set(profile.custom.map((c) => c.q));
      for (const c of (await Vault.getProfile()).custom) if (!knownAnswers.has(c.q) && !have.has(c.q)) profile.custom.push(c);
      await Vault.saveProfile(profile);
      knownAnswers = new Set(profile.custom.map((c) => c.q));
      drawNav();
      const when = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const left = [...bad].filter((c) => c.isConnected).length;
      $('saved').textContent = left ? `Saved ${when}, except ${left} field${left === 1 ? '' : 's'} marked in red` : 'Saved ' + when;
    } catch (e) {
      $('saved').textContent = 'Not saved: Fillup is locked. Reload this page and unlock.';
    }
  }

  // ---------- starting from a resume ----------

  // Reads a resume on this computer and merges what it finds into the profile:
  // blank fields are filled, and empty lists (schools, jobs, skills) are set.
  async function importResume(file) {
    const read = await FillupResume.readFile(file);
    const parsed = FillupResume.parse(read.lines, read.links);
    const cleaned = FillupSchema.cleanProfile(parsed.draft);
    const draft = cleaned.profile;
    const notes = parsed.notes.concat(cleaned.dropped.map((d) => 'Left out ' + d));
    const added = [];
    for (const k of ['personal', 'links']) {
      for (const [a, b] of Object.entries(draft[k])) if (b && !profile[k][a]) profile[k][a] = b;
    }
    for (const [k, word] of [['education', 'school'], ['experience', 'job'], ['skills', 'skill']]) {
      if (!draft[k].length) continue;
      if (profile[k].length) { added.push(`kept your existing ${word}s`); continue; }
      profile[k] = draft[k];
      added.push(`${draft[k].length} ${word}${draft[k].length === 1 ? '' : 's'}`);
    }
    if (!profile.resumes.some((r) => r.name === file.name && r.size === file.size)) {
      const id = await Vault.addResume(file.name, file.type, await file.arrayBuffer());
      profile.resumes.push({ id, name: file.name, size: file.size });
      if (!profile.defaultResumeId) profile.defaultResumeId = id;
    }
    profile.started = true;
    profile.draft = { file: file.name, found: added, notes };
    await saveNow();
  }

  function startScreen() {
    steps('resume');
    $('gate').hidden = true;
    $('app').hidden = true;
    $('start').hidden = false;
    $('nav').replaceChildren();
  }

  $('start-file').addEventListener('change', async (ev) => {
    const f = ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    const msg = $('start-msg');
    msg.className = 'hint';
    msg.textContent = 'Reading your resume on this computer…';
    try {
      await importResume(f);
      msg.textContent = '';
      await app();
    } catch (e) {
      msg.className = 'error';
      msg.textContent = e.message || 'That file could not be read.';
    }
  });

  $('start-manual').addEventListener('click', async () => {
    profile.started = true;
    await saveNow();
    await app();
  });

  function draftNotice() {
    const d = profile.draft;
    if (!d) return null;
    return h('div', { class: 'notice', role: 'status' },
      h('h3', { text: d.imported ? `Imported from ${d.file}` : `Draft made from ${d.file}` }),
      h('p', { text: d.imported ? 'Some details did not look right, so they were left out. Add them again below if you need them.'
        : (d.found.length ? `Fillup read ${d.found.join(', ')}. ` : '') + 'It reads resumes with simple rules, so go through each section and correct anything it got wrong. Every field below can be edited.' }),
      d.notes.length ? h('ul', {}, d.notes.map((n) => h('li', { text: n }))) : null,
      h('div', { class: 'actions' }, h('button', { type: 'button', text: 'Done checking', onclick: () => { delete profile.draft; queueSave(); render(); } })));
  }

  // ---------- form pieces ----------

  // Validation: each field is checked with Fillup's Zod rules (lib/schema.js).
  // Nothing is required. A value that breaks a rule is not saved: the field is
  // marked, says what to fix, and the last good value stays in the profile.
  const bad = new Set();
  const hasRule = (rule) => !!(rule && globalThis.FillupSchema && FillupSchema.rules.includes(rule));

  function validated(ctl, rule, entry, assign) {
    if (!hasRule(rule)) {
      ctl.addEventListener('input', () => { assign(ctl.value.trim()); queueSave(); });
      return null;
    }
    const err = h('span', { class: 'field-error', role: 'alert', id: 'err-' + Math.random().toString(36).slice(2, 9) });
    let touched = false;
    const run = (final) => {
      const r = FillupSchema.check(rule, ctl.value, entry);
      if (r.ok) {
        bad.delete(ctl);
        err.textContent = '';
        ctl.removeAttribute('aria-invalid');
        assign(r.value);
        if (final && ctl.value !== r.value && r.value) ctl.value = r.value;   // tidy on leaving: https://, capitals, spacing
        return;
      }
      bad.add(ctl);
      if (final || touched) {
        err.textContent = r.message;
        ctl.setAttribute('aria-invalid', 'true');
        ctl.setAttribute('aria-describedby', err.id);
      }
    };
    ctl.addEventListener('input', () => { run(false); queueSave(); });
    ctl.addEventListener('blur', () => { touched = true; run(true); queueSave(); });
    if (ctl.value) setTimeout(() => { touched = true; run(true); }, 0);   // flag values saved before these rules existed
    return err;
  }

  function field(obj, key, label, o) {
    o = o || {};
    let ctl;
    if (o.options) {
      ctl = h('select', {}, h('option', { value: '', text: 'Not saved' }), o.options.map((x) => h('option', { value: x, text: x })));
    } else if (o.textarea) {
      ctl = h('textarea', {});
    } else {
      ctl = h('input', { type: o.type || 'text', list: o.list, autocomplete: 'off' });
    }
    ctl.value = obj[key] || '';
    const rule = o.rule || (o.area ? `${o.area}.${key}` : null);
    const err = validated(ctl, o.options ? null : rule, obj, (v) => { obj[key] = v; });
    return h('label', { class: o.wide ? 'wide' : null }, label, ctl, err);
  }

  function simpleSection(title, hint, obj, defs, extra, area) {
    return h('section', {}, h('h2', { text: title }), hint && h('p', { class: 'hint', text: hint }), extra,
      h('div', { class: 'grid' }, defs.map((d) => field(obj, d[0], d[1], Object.assign({ area }, d[2])))));
  }

  function listSection(title, hint, arr, defs, noun, area) {
    const body = h('div');
    function draw() {
      body.replaceChildren(...arr.map((item, i) => h('div', { class: 'entry' },
        h('div', { class: 'entry-head' }, `${noun} ${i + 1}`,
          h('button', { class: 'icon-btn', type: 'button', icon: 'trash', title: 'Remove', 'aria-label': 'Remove', onclick: () => { arr.splice(i, 1); draw(); queueSave(); } })),
        h('div', { class: 'grid' }, defs.map((d) => field(item, d[0], d[1], Object.assign({ area }, d[2])))))));
    }
    draw();
    return h('section', {}, h('h2', { text: title }), h('p', { class: 'hint', text: hint }), body,
      h('div', { class: 'actions' }, h('button', { type: 'button', text: 'Add ' + noun.toLowerCase(), onclick: () => { arr.push({}); draw(); } })));
  }

  function linksSection() {
    const body = h('div');
    function draw() {
      body.replaceChildren(...profile.extraLinks.map((l, i) => {
        const name = h('input', { type: 'text', 'aria-label': 'Link name', placeholder: 'Name, e.g. Project, Kaggle, Behance', list: 'dl-links' });
        const url = h('input', { type: 'url', 'aria-label': 'Link address', placeholder: 'https://' });
        name.value = l.label || '';
        url.value = l.url || '';
        const nameErr = validated(name, 'link.label', l, (v) => { l.label = v; });
        const urlErr = validated(url, 'link.url', l, (v) => { l.url = v; });
        return h('div', { class: 'row' }, h('div', { class: 'grow' }, name, nameErr), h('div', { class: 'grow' }, url, urlErr),
          h('button', { class: 'icon-btn', type: 'button', icon: 'trash', title: 'Remove', 'aria-label': 'Remove', onclick: () => { profile.extraLinks.splice(i, 1); draw(); queueSave(); } }));
      }));
    }
    draw();
    return h('section', {}, h('h2', { text: 'Links' }),
      h('div', { class: 'grid' }, LINKS.map((d) => field(profile.links, d[0], d[1], Object.assign({ area: 'links' }, d[2])))),
      h('p', { class: 'hint', text: 'More links: give each a name. Fillup uses it when a form asks for a link with that name, such as "Project link".' }),
      h('datalist', { id: 'dl-links' }, ['Project', 'Kaggle', 'Behance', 'Dribbble', 'Medium', 'YouTube', 'LeetCode', 'Stack Overflow', 'Google Scholar', 'Blog'].map((v) => h('option', { value: v }))),
      body,
      h('div', { class: 'actions' }, h('button', { type: 'button', text: 'Add another link', onclick: () => { profile.extraLinks.push({ label: '', url: '' }); draw(); } })));
  }

  // ---------- local AI model ----------

  let AI = null;        // messages to the hidden AI page (lib/ai-client.js)
  let aiState = null;   // last known { supported, downloaded, loaded, reason }
  let aiRefresh = () => {};

  async function ai() {
    if (!AI) {
      AI = globalThis.FillupAI;
      AI.onIdle(() => aiRefresh());
    }
    return AI;
  }

  function aiSection() {
    const stateLine = h('p', { role: 'status' });
    const bar = h('progress', { max: '1', value: '0', hidden: true, 'aria-label': 'Model download progress' });
    const detail = h('p', { class: 'hint' });
    const get = h('button', { class: 'primary', type: 'button', text: 'Download AI model' });
    const free = h('button', { type: 'button', text: 'Free memory now', hidden: true });
    const del = h('button', { class: 'icon-btn', type: 'button', icon: 'trash', title: 'Delete the downloaded model', 'aria-label': 'Delete the downloaded model', hidden: true });

    aiRefresh = async () => {
      try {
        aiState = await (await ai()).status();
      } catch (e) {
        aiState = { supported: false, downloaded: false, loaded: false, reason: 'The AI model could not be started: ' + e.message };
      }
      const st = aiState;
      stateLine.textContent = !st.supported ? st.reason
        : st.loaded ? 'The model is loaded and ready. It unloads by itself after 30 minutes without use.'
          : st.downloaded ? 'The model is downloaded. It loads when you use an AI feature and unloads after 30 minutes without use.'
            : 'The model is not downloaded yet.';
      get.hidden = !st.supported || st.downloaded;
      free.hidden = !st.loaded;
      $('ai-free').hidden = !st.loaded;
      del.hidden = !st.downloaded;
    };

    get.addEventListener('click', async () => {
      const allowed = FillupAI.allow().catch(() => false);
      get.disabled = true;
      bar.hidden = false;
      detail.textContent = 'Starting the download…';
      try {
        if (!(await allowed)) throw new Error('Chrome did not allow Fillup to start the AI page.');
        await (await ai()).load((p, text) => { bar.value = p || 0; detail.textContent = text || ''; });
        detail.textContent = 'Download finished.';
      } catch (e) {
        detail.textContent = 'The model could not be downloaded or started: ' + (e.message || e);
      }
      bar.hidden = true;
      get.disabled = false;
      aiRefresh();
    });
    free.addEventListener('click', async () => { await (await ai()).unload(); aiRefresh(); });
    del.addEventListener('click', async () => {
      if (!confirm('Delete the downloaded AI model from this computer? You can download it again later.')) return;
      await (await ai()).remove();
      detail.textContent = 'The model was deleted.';
      aiRefresh();
    });

    setTimeout(aiRefresh, 400);
    return h('section', {}, h('h2', { text: 'AI model' }),
      h('p', { class: 'hint', text: 'An optional small AI model (Qwen3 0.6B) that runs on this computer. It suggests skills from your experience, answers form questions Fillup does not recognise (always flagged for you to check), and drafts answers to open questions. Downloading it is the only time Fillup connects to the internet: it fetches the model’s data (about 500 MB) from Hugging Face and sends nothing about you. After that it works offline.' }),
      stateLine, bar, detail, h('div', { class: 'actions' }, get, free, del));
  }

  function skillsSection() {
    const ta = h('textarea', { 'aria-label': 'Skills' });
    ta.value = profile.skills.join(', ');
    const skillErr = h('span', { class: 'field-error', role: 'alert' });
    ta.addEventListener('input', () => {
      const all = ta.value.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
      const wrong = globalThis.FillupSchema ? all.filter((x) => !FillupSchema.check('skill', x).ok) : [];
      profile.skills = all.filter((x) => !wrong.includes(x));
      skillErr.textContent = wrong.length ? `Not saved: "${wrong[0].slice(0, 30)}…" is too long. Keep each skill under 40 characters and separate them with commas.` : '';
      if (wrong.length) { bad.add(ta); ta.setAttribute('aria-invalid', 'true'); } else { bad.delete(ta); ta.removeAttribute('aria-invalid'); }
      queueSave();
    });

    const msg = h('p', { class: 'hint', role: 'status' });
    const ideas = h('div');
    const ask = h('button', { type: 'button', text: 'Suggest skills from my experience' });
    const has = (s) => profile.skills.some((x) => x.toLowerCase() === s.toLowerCase());

    function chips(title, note, list) {
      if (!list.length) return null;
      const row = h('div', { class: 'chips' });
      for (const s of list) {
        const b = h('button', { type: 'button', class: 'chip', text: '+ ' + s, title: 'Add to your skills', onclick: () => {
          if (!has(s)) profile.skills.push(s);
          ta.value = profile.skills.join(', ');
          b.remove();
          queueSave();
        } });
        row.append(b);
      }
      return h('div', { class: 'idea-group' }, h('h3', { text: title }), h('p', { class: 'hint', text: note }), row);
    }

    ask.addEventListener('click', async () => {
      const source = profile.experience.map((e) => [e.title, e.company, e.description].filter(Boolean).join('\n'))
        .concat(profile.education.map((e) => [e.degree, e.field].filter(Boolean).join(' in '))).filter(Boolean).join('\n\n');
      if (source.length < 40) { msg.textContent = 'Add your experience first: the suggestions are drawn from it.'; return; }
      const allowed = FillupAI.allow().catch(() => false);
      if (!aiState) await aiRefresh();
      if (!aiState.supported) { msg.textContent = aiState.reason; return; }
      // First use: the model is fetched once. This is Fillup's only download, so it asks first.
      const firstTime = !aiState.downloaded;
      if (firstTime && !confirm('Fillup needs its AI model for this. It downloads once (about 500 MB) from Hugging Face, sends nothing about you, and then works offline. Download it now?')) return;
      ask.disabled = true;
      ideas.replaceChildren();
      msg.textContent = firstTime ? 'Downloading the AI model. This happens only once…'
        : 'Reading your experience on this computer. Loading the model can take a minute…';
      try {
        if (!(await allowed)) throw new Error('Chrome did not allow Fillup to start the AI page.');
        const AIm = await ai();
        await AIm.load((p, text) => {
          msg.textContent = (firstTime ? `Downloading the AI model: ${Math.round((p || 0) * 100)}%. ` : 'Loading the model… ') + (text || '');
        });
        msg.textContent = 'Thinking…';
        const seen = new Set();
        const fresh = (await AIm.suggestSkills(source)).filter((s) => {
          const k = s.toLowerCase();
          if (seen.has(k) || has(s)) return false;
          seen.add(k);
          return true;
        });
        // A skill named word for word in your experience is solid; anything else is the model's inference.
        const text = ' ' + source.toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ') + ' ';
        const named = fresh.filter((s) => text.includes(' ' + s.toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').trim() + ' '));
        const implied = fresh.filter((s) => !named.includes(s)).slice(0, 10);
        ideas.replaceChildren(...[
          chips('Named in your experience', 'These appear in your job descriptions but not in your skills list.', named),
          chips('Suggested by the model', 'The model inferred these. Add one only if you can speak to it in an interview.', implied),
        ].filter(Boolean));
        msg.textContent = fresh.length ? 'Click a skill to add it.' : 'The model found nothing new to suggest.';
      } catch (e) {
        msg.textContent = 'The model could not run: ' + (e.message || e);
      }
      ask.disabled = false;
      aiRefresh();
    });

    return h('section', {}, h('h2', { text: 'Skills' }), h('p', { class: 'hint', text: 'Separate skills with commas.' }), ta, skillErr,
      h('div', { class: 'actions' }, ask), msg, ideas);
  }

  function resumeSection() {
    const body = h('div');
    const size = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
    function draw() {
      body.replaceChildren(...profile.resumes.map((r) => {
        const radio = h('input', { type: 'radio', name: 'defres' });
        radio.checked = profile.defaultResumeId === r.id;
        radio.addEventListener('change', () => { profile.defaultResumeId = r.id; queueSave(); });
        return h('div', { class: 'row' },
          h('label', { class: 'radio', title: 'Attach this one when a form asks for a resume' }, radio, 'Use'),
          h('span', { class: 'grow', text: `${r.name} (${size(r.size)})` }),
          h('button', { class: 'icon-btn', type: 'button', icon: 'trash', title: 'Remove', 'aria-label': 'Remove', onclick: async () => {
            await Vault.deleteResume(r.id);
            profile.resumes = profile.resumes.filter((x) => x.id !== r.id);
            if (profile.defaultResumeId === r.id) profile.defaultResumeId = profile.resumes[0] ? profile.resumes[0].id : null;
            draw();
            await saveNow();
          } }));
      }));
      if (!profile.resumes.length) body.append(h('p', { class: 'hint', text: 'No resume saved yet.' }));
    }
    const readMsg = h('p', { class: 'hint', role: 'status' });
    const pick = h('input', { type: 'file', accept: '.pdf,.doc,.docx,.rtf,.txt', class: 'file' });
    pick.addEventListener('change', async () => {
      const f = pick.files[0];
      pick.value = '';
      if (!f) return;
      if (f.size > 10 * 1048576) { readMsg.textContent = 'That file is over 10 MB. Choose a smaller one.'; return; }
      readMsg.textContent = '';
      const id = await Vault.addResume(f.name, f.type, await f.arrayBuffer());
      profile.resumes.push({ id, name: f.name, size: f.size });
      if (!profile.defaultResumeId) profile.defaultResumeId = id;
      draw();
      await saveNow();
    });
    const read = h('input', { type: 'file', accept: '.pdf,.docx,.txt', class: 'file' });
    read.addEventListener('change', async () => {
      const f = read.files[0];
      read.value = '';
      if (!f) return;
      readMsg.textContent = 'Reading your resume on this computer…';
      try {
        await importResume(f);
        render();
        document.getElementById('sections').scrollIntoView();
      } catch (e) {
        readMsg.textContent = e.message || 'That file could not be read.';
      }
    });
    draw();
    return h('section', {}, h('h2', { text: 'Start with your resume' }),
      h('p', { class: 'hint', text: 'Fillup reads your resume on this computer and fills the blank parts of this page from it. Then add whatever it missed. Nothing on this page is required: fill in only what you want typed for you.' }),
      h('div', { class: 'actions' },
        h('label', { class: 'btn primary', title: 'Fills blank fields and empty sections; never overwrites what you typed' }, 'Fill my profile from a resume', read),
        h('label', { class: 'btn', title: 'Saves the file for resume uploads without reading it' }, 'Add a resume for uploads only', pick)),
      readMsg,
      h('p', { class: 'hint', text: 'Saved resumes. The one marked "Use" is attached when a form has a resume upload. Keep one per kind of job.' }),
      body);
  }

  function customSection() {
    const body = h('div');
    function draw() {
      body.replaceChildren(...profile.custom.map((c, i) => {
        const q = h('input', { type: 'text', 'aria-label': 'Question', placeholder: 'Question as the form words it' });
        const a = h('input', { type: 'text', 'aria-label': 'Answer', placeholder: 'Your answer' });
        q.value = c.q || '';
        a.value = c.a || '';
        const qErr = validated(q, 'answer.q', c, (v) => { c.q = v; });
        const aErr = validated(a, 'answer.a', c, (v) => { c.a = v; });
        return h('div', { class: 'row' }, h('div', { class: 'grow' }, q, qErr), h('div', { class: 'grow' }, a, aErr),
          h('button', { class: 'icon-btn', type: 'button', icon: 'trash', title: 'Remove', 'aria-label': 'Remove', onclick: () => { profile.custom.splice(i, 1); draw(); queueSave(); } }));
      }));
    }
    draw();
    return h('section', {}, h('h2', { text: 'Saved answers' }),
      h('p', { class: 'hint', text: 'Answers to questions Fillup did not know. It adds to this list when you answer a question in the report panel with "Remember" ticked.' }),
      body, h('div', { class: 'actions' }, h('button', { type: 'button', text: 'Add answer', onclick: () => { profile.custom.push({ q: '', a: '' }); draw(); } })));
  }

  function backupSection() {
    const msg = h('p', { class: 'hint', role: 'status' });
    const imp = h('input', { type: 'file', accept: '.json,application/json', class: 'file' });
    imp.addEventListener('change', () => {
      const f = imp.files[0];
      imp.value = '';
      if (f && confirm('Restoring replaces everything saved in Fillup on this browser. Continue?')) restore(f, imp.closest('.actions'));
    });
    // Plain (unencrypted) profile data, for loading details in bulk.
    const plain = h('input', { type: 'file', accept: '.json,application/json', class: 'file' });
    plain.addEventListener('change', async () => {
      const f = plain.files[0];
      plain.value = '';
      if (!f) return;
      try {
        const d = JSON.parse(await f.text());
        if (d.app === 'fillup') { msg.textContent = 'That is a backup file. Use "Restore backup" for it.'; return; }
        if (!confirm('This adds the details in the file to your profile, and replaces any education, experience, skills and saved answers the file contains. Continue?')) return;
        // Only details that pass Fillup's rules are imported; the rest are listed.
        const { profile: clean, dropped } = FillupSchema.cleanProfile(d);
        for (const k of ['personal', 'links', 'common']) Object.assign(profile[k], clean[k]);
        for (const k of ['education', 'experience', 'skills', 'custom', 'extraLinks']) if (clean[k].length) profile[k] = clean[k];
        if (dropped.length) profile.draft = { file: f.name, found: [], notes: dropped.map((x) => 'Left out ' + x), imported: true };
        profile.started = true;
        await saveNow();
        render();
        $('saved').textContent = 'Profile data imported and saved.';
      } catch (e) {
        msg.textContent = 'Could not read that file: ' + e.message;
      }
    });
    const oldP = h('input', { type: 'password', autocomplete: 'off' });
    const newP = h('input', { type: 'password', autocomplete: 'off', minlength: '8' });
    const stay = h('input', { type: 'checkbox' });
    Vault.stayUnlocked().then((on) => { stay.checked = on; });
    stay.addEventListener('change', async () => {
      await Vault.setStayUnlocked(stay.checked);
      msg.textContent = stay.checked
        ? 'Fillup will stay unlocked on this computer. Your profile is still encrypted on disk, but anyone who can use this browser can open it.'
        : 'Fillup will ask for your passphrase each time the browser starts.';
    });
    const autoLock = h('select', {}, [['0', 'Never'], ['15', '15 minutes unused'], ['30', '30 minutes unused'], ['60', '1 hour unused'], ['240', '4 hours unused'], ['1440', '1 day (24 hours) unused']]
      .map(([v, t]) => h('option', { value: v, text: t })));
    Vault.autoLockMinutes().then((m) => { autoLock.value = String(m || 0); });
    autoLock.addEventListener('change', async () => {
      await Vault.setAutoLock(autoLock.value);
      msg.textContent = autoLock.value === '0' ? 'Fillup will not lock by itself.'
        : `Fillup will lock after ${autoLock.selectedOptions[0].textContent}. Your passphrase unlocks it again.`;
    });
    const showP = h('input', { type: 'checkbox' });
    showP.addEventListener('change', () => { oldP.type = newP.type = showP.checked ? 'text' : 'password'; });
    const change = h('button', { type: 'button', text: 'Change passphrase', onclick: async () => {
      if (newP.value.length < 8) { msg.textContent = 'The new passphrase needs at least 8 characters.'; return; }
      change.disabled = true;
      await saveNow();
      const ok = await Vault.changePassphrase(oldP.value, newP.value);
      change.disabled = false;
      msg.textContent = ok ? 'Passphrase changed. Export a new backup: old backups still use the old passphrase.' : 'The current passphrase is not right.';
      if (ok) { oldP.value = ''; newP.value = ''; }
    } });
    return h('section', {}, h('h2', { text: 'Backup and security' }),
      h('p', { class: 'hint', text: 'Your data exists only in this browser. Clearing browser data or removing Fillup erases it, so keep a backup file. The backup is encrypted with your passphrase.' }),
      h('div', { class: 'actions' },
        h('button', { type: 'button', text: 'Export backup', onclick: async () => {
          await saveNow();
          const blob = new Blob([JSON.stringify(await Vault.exportBackup())], { type: 'application/json' });
          const a = h('a', { href: URL.createObjectURL(blob), download: `fillup-backup-${new Date().toISOString().slice(0, 10)}.json` });
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 5000);
          msg.textContent = 'Backup file downloaded.';
        } }),
        h('label', { class: 'btn' }, 'Restore backup', imp),
        h('label', { class: 'btn', title: 'Load details from a plain JSON file' }, 'Import profile data', plain)),
      h('div', { class: 'actions' }, h('label', { class: 'radio' }, stay, "Don't ask for my passphrase on this computer")),
      h('div', { class: 'grid' }, h('label', {}, 'Lock automatically after', autoLock)),
      h('div', { class: 'grid' }, h('label', {}, 'Current passphrase', oldP), h('label', {}, 'New passphrase', newP)),
      h('div', { class: 'actions' }, h('label', { class: 'radio' }, showP, 'Show passphrases')),
      h('div', { class: 'actions' }, change), msg);
  }

  // ---------- app ----------

  let navDefs = [];

  function drawNav() {
    $('nav').replaceChildren(...navDefs.map((d) => h('a', { href: '#s-' + d.id },
      h('span', { text: d.label }), h('i'), d.count ? h('b', { text: d.count() }) : null)));
  }

  const openPractice = () => chrome.tabs.create({ url: chrome.runtime.getURL('practice/index.html') });

  // Getting started: what is done and what is next, until the person hides it.
  async function guide() {
    const local = chrome.storage.local;
    const flags = await local.get(['fillupGuideHidden', 'fillupPracticed', 'fillupFilledReal']);
    if (flags.fillupGuideHidden) return null;
    let pinned = false;
    try { pinned = !!(chrome.action && (await chrome.action.getUserSettings()).isOnToolbar); } catch (e) { /* older Chrome */ }
    const p = profile.personal;
    const items = [
      { done: !!(p.firstName && p.email), title: 'Add your details', hint: 'Your name and email are enough to start. Everything else is optional.',
        go: ['Add details', () => document.getElementById('s-personal').scrollIntoView()] },
      { done: pinned, title: 'Pin Fillup to your toolbar', hint: 'Click the puzzle piece at the top right of Chrome, then the pin next to Fillup.' },
      { done: !!flags.fillupPracticed, title: 'Try the test application', hint: 'A realistic job form made for testing Fillup. Nothing you type there is sent anywhere.',
        go: ['Open it', openPractice] },
      { done: !!flags.fillupFilledReal, title: 'Fill a real application', hint: 'Open any job application, then click the Fillup icon or press Alt+Shift+F.' },
    ];
    const left = items.filter((i) => !i.done).length;
    const hide = h('button', { class: 'link-btn', type: 'button', text: 'Hide', onclick: async () => { await local.set({ fillupGuideHidden: true }); render(); } });
    return h('div', { class: 'guide' },
      h('div', { class: 'guide-head' }, h('h2', { text: left ? 'Get started' : 'You are all set' }), h('span', { class: 'hint', text: `${4 - left} of 4 done` }), hide),
      h('ol', {}, items.map((i) => h('li', { class: i.done ? 'done' : null },
        h('span', { class: 'tick', 'aria-hidden': 'true', text: i.done ? '✓' : '' }),
        h('b', { text: i.title }),
        i.go && !i.done ? h('button', { class: 'go', type: 'button', text: i.go[0], onclick: i.go[1] }) : null,
        h('p', { class: 'hint', text: (i.done ? 'Done. ' : '') + i.hint })))));
  }

  function render() {
    const lists = [h('datalist', { id: 'dl-gender' }, GENDERS.map((g) => h('option', { value: g }))),
      h('datalist', { id: 'dl-race' }, RACES.map((g) => h('option', { value: g }))),
      h('datalist', { id: 'dl-orientation' }, ORIENTATIONS.map((g) => h('option', { value: g })))];
    const of = (obj, defs) => () => `${defs.filter((d) => obj[d[0]]).length}/${defs.length}`;
    const n = (key) => () => String(profile[key].length);
    navDefs = [
      { id: 'resumes', label: 'Resume', el: resumeSection(), count: n('resumes') },
      { id: 'personal', label: 'Personal', el: simpleSection('Personal details', null, profile.personal, PERSONAL, null, 'personal'), count: of(profile.personal, PERSONAL) },
      { id: 'links', label: 'Links', el: linksSection(), count: () => `${LINKS.filter((d) => profile.links[d[0]]).length + profile.extraLinks.filter((l) => l.url).length}/${LINKS.length + profile.extraLinks.length}` },
      { id: 'common', label: 'Common questions', el: h('section', {}, ...simpleSection('Common questions', 'All optional. Anything left blank is left empty on forms and listed as not filled.', profile.common, COMMON, lists, 'common').childNodes, suggestHost = h('div')), count: of(profile.common, COMMON) },
      { id: 'education', label: 'Education', el: listSection('Education', 'Most recent first.', profile.education, EDUCATION, 'School', 'edu'), count: n('education') },
      { id: 'experience', label: 'Experience', el: listSection('Experience', 'Most recent first.', profile.experience, EXPERIENCE, 'Job', 'exp'), count: n('experience') },
      { id: 'skills', label: 'Skills', el: skillsSection(), count: n('skills') },
      { id: 'custom', label: 'Saved answers', el: customSection(), count: n('custom') },
      { id: 'ai', label: 'AI model', el: aiSection() },
      { id: 'backup', label: 'Backup and security', el: backupSection() },
    ];
    for (const d of navDefs) d.el.id = 's-' + d.id;
    $('sections').replaceChildren(...[draftNotice(), ...navDefs.map((d) => d.el)].filter(Boolean));
    drawNav();
    drawSuggest();
    guide().then((g) => { if (g) $('sections').prepend(g); }).catch(() => {});
  }

  async function app() {
    profile = await Vault.getProfile();
    knownAnswers = new Set(profile.custom.map((c) => c.q));
    const empty = !profile.started && !Object.values(profile.personal).some(Boolean) && !profile.education.length && !profile.experience.length;
    if (empty) { startScreen(); return; }
    steps(null);
    $('gate').hidden = true;
    $('start').hidden = true;
    $('app').hidden = false;
    render();
  }

  $('save').addEventListener('click', async () => {
    await saveNow();
  });

  $('ai-free').addEventListener('click', async () => {
    if (AI) await AI.unload();
    await aiRefresh();
    $('saved').textContent = 'AI memory freed.';
  });

  $('lock').addEventListener('click', async () => {
    if (saveTimer) await saveNow();
    await Vault.lock();
    location.reload();
  });

  // Answers saved from a form arrive while this page is open. Show them, unless
  // the person is mid-edit: reloading then would throw away what they typed.
  async function reloadIfIdle() {
    if (saveTimer || $('app').hidden) return;
    const a = document.activeElement;
    if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
    const y = scrollY;
    try { await app(); scrollTo(0, y); } catch (e) { location.reload(); }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reloadIfIdle(); });
  if (globalThis.chrome && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((m, sender) => {
      if (m && m.type === 'fillup-profile-changed' && sender.id === chrome.runtime.id) reloadIfIdle();
    });
  }

  FillupTheme.mount($('theme-slot'));
  if (globalThis.chrome && chrome.tabs) {
    $('theme-slot').parentElement.after(h('div', { class: 'appearance' }, h('p', { text: 'Test it' }),
      h('button', { type: 'button', text: 'Open the test application', onclick: openPractice })));
  }

  (async () => {
    const st = await Vault.status();
    if (!st.exists) gate('create');
    else if (!st.unlocked) gate('unlock');
    else await app();
  })();
})();
