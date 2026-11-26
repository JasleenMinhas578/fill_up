// Fillup profile page: create or unlock the vault, then edit what gets filled.
(function () {
  const $ = (id) => document.getElementById(id);

  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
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
  ];
  const LINKS = [['linkedin', 'LinkedIn URL', { type: 'url' }], ['github', 'GitHub URL', { type: 'url' }], ['website', 'Portfolio / website', { type: 'url' }]];
  const COMMON = [
    ['workAuth', 'Legally authorized to work where you are applying?', { options: YN }],
    ['sponsorship', 'Need visa sponsorship now or in the future?', { options: YN }],
    ['over18', 'Are you 18 or older?', { options: YN }],
    ['relocate', 'Willing to relocate?', { options: YN }],
    ['previousEmployee', 'Worked for the employer before? (usual answer)', { options: YN }],
    ['gender', 'Gender', { list: 'dl-gender' }],
    ['pronouns', 'Pronouns'],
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
  const RACES = ['Asian', 'South Asian', 'East Asian', 'Black or African American', 'Hispanic or Latino', 'Indigenous',
    'Middle Eastern', 'White', 'Two or more races', 'Prefer not to say'];

  let profile = null;
  let saveTimer = null;

  // ---------- vault gate ----------

  let gateMode = 'create';

  function gate(mode) {
    gateMode = mode;
    $('app').hidden = true;
    $('gate').hidden = false;
    $('nav').replaceChildren();
    const create = mode === 'create';
    $('gate-title').textContent = create ? 'Create your vault' : 'Unlock Fillup';
    $('gate-text').textContent = create
      ? 'Choose a passphrase of at least 8 characters. It encrypts your profile on this computer. It cannot be recovered if you forget it, so write it down somewhere safe.'
      : 'Enter your passphrase. You are asked once each time the browser starts.';
    $('pass2-wrap').hidden = !create;
    $('pass2').required = create;
    $('gate-restore').hidden = !create;
    $('gate-go').textContent = create ? 'Create vault' : 'Unlock';
    $('pass1').focus();
  }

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
      err.textContent = 'Something went wrong: ' + e.message;
    } finally {
      $('gate-go').disabled = false;
    }
  });

  $('show-pass').addEventListener('change', (ev) => {
    $('pass1').type = $('pass2').type = ev.target.checked ? 'text' : 'password';
  });

  async function restore(file) {
    try {
      await Vault.importBackup(JSON.parse(await file.text()));
      location.reload();
    } catch (e) {
      alert('Could not restore: ' + e.message);
    }
  }
  $('gate-import').addEventListener('change', (ev) => ev.target.files[0] && restore(ev.target.files[0]));

  // ---------- saving ----------

  function queueSave() {
    clearTimeout(saveTimer);
    $('saved').textContent = 'Saving…';
    drawNav();
    saveTimer = setTimeout(saveNow, 500);
  }

  async function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    try {
      await Vault.saveProfile(profile);
      drawNav();
      $('saved').textContent = 'Saved ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      $('saved').textContent = 'Not saved: Fillup is locked. Reload this page and unlock.';
    }
  }

  // ---------- form pieces ----------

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
    ctl.addEventListener('input', () => { obj[key] = ctl.value.trim(); queueSave(); });
    return h('label', { class: o.wide ? 'wide' : null }, label, ctl);
  }

  function simpleSection(title, hint, obj, defs, extra) {
    return h('section', {}, h('h2', { text: title }), hint && h('p', { class: 'hint', text: hint }), extra,
      h('div', { class: 'grid' }, defs.map((d) => field(obj, d[0], d[1], d[2]))));
  }

  function listSection(title, hint, arr, defs, noun) {
    const body = h('div');
    function draw() {
      body.replaceChildren(...arr.map((item, i) => h('div', { class: 'entry' },
        h('div', { class: 'entry-head' }, `${noun} ${i + 1}`,
          h('button', { class: 'small danger', type: 'button', text: 'Remove', onclick: () => { arr.splice(i, 1); draw(); queueSave(); } })),
        h('div', { class: 'grid' }, defs.map((d) => field(item, d[0], d[1], d[2]))))));
    }
    draw();
    return h('section', {}, h('h2', { text: title }), h('p', { class: 'hint', text: hint }), body,
      h('div', { class: 'actions' }, h('button', { type: 'button', text: 'Add ' + noun.toLowerCase(), onclick: () => { arr.push({}); draw(); } })));
  }

  function skillsSection() {
    const ta = h('textarea', { 'aria-label': 'Skills' });
    ta.value = profile.skills.join(', ');
    ta.addEventListener('input', () => {
      profile.skills = ta.value.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
      queueSave();
    });
    return h('section', {}, h('h2', { text: 'Skills' }), h('p', { class: 'hint', text: 'Separate skills with commas.' }), ta);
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
          h('label', { class: 'radio', title: 'Attach this one when a form asks for a résumé' }, radio, 'Use'),
          h('span', { class: 'grow', text: `${r.name} (${size(r.size)})` }),
          h('button', { class: 'small danger', type: 'button', text: 'Remove', onclick: async () => {
            await Vault.deleteResume(r.id);
            profile.resumes = profile.resumes.filter((x) => x.id !== r.id);
            if (profile.defaultResumeId === r.id) profile.defaultResumeId = profile.resumes[0] ? profile.resumes[0].id : null;
            draw();
            await saveNow();
          } }));
      }));
      if (!profile.resumes.length) body.append(h('p', { class: 'hint', text: 'No résumé saved yet.' }));
    }
    const pick = h('input', { type: 'file', accept: '.pdf,.doc,.docx,.rtf,.txt', hidden: true });
    pick.addEventListener('change', async () => {
      const f = pick.files[0];
      pick.value = '';
      if (!f) return;
      if (f.size > 10 * 1048576) { alert('That file is over 10 MB. Please choose a smaller one.'); return; }
      const id = await Vault.addResume(f.name, f.type, await f.arrayBuffer());
      profile.resumes.push({ id, name: f.name, size: f.size });
      if (!profile.defaultResumeId) profile.defaultResumeId = id;
      draw();
      await saveNow();
    });
    draw();
    return h('section', {}, h('h2', { text: 'Résumés' }),
      h('p', { class: 'hint', text: 'Keep one per kind of job. The one marked "Use" is attached when a form has a résumé upload.' }),
      body, h('div', { class: 'actions' }, h('label', { class: 'btn' }, 'Add résumé', pick)));
  }

  function customSection() {
    const body = h('div');
    function draw() {
      body.replaceChildren(...profile.custom.map((c, i) => {
        const q = h('input', { type: 'text', 'aria-label': 'Question', placeholder: 'Question as the form words it' });
        const a = h('input', { type: 'text', 'aria-label': 'Answer', placeholder: 'Your answer' });
        q.value = c.q || '';
        a.value = c.a || '';
        q.addEventListener('input', () => { c.q = q.value.trim(); queueSave(); });
        a.addEventListener('input', () => { c.a = a.value.trim(); queueSave(); });
        return h('div', { class: 'row' }, h('div', { class: 'grow' }, q), h('div', { class: 'grow' }, a),
          h('button', { class: 'small danger', type: 'button', text: 'Remove', onclick: () => { profile.custom.splice(i, 1); draw(); queueSave(); } }));
      }));
    }
    draw();
    return h('section', {}, h('h2', { text: 'Saved answers' }),
      h('p', { class: 'hint', text: 'Answers to questions Fillup did not know. It adds to this list when you click "Save answers I typed" on a form.' }),
      body, h('div', { class: 'actions' }, h('button', { type: 'button', text: 'Add answer', onclick: () => { profile.custom.push({ q: '', a: '' }); draw(); } })));
  }

  function backupSection() {
    const msg = h('p', { class: 'hint', role: 'status' });
    const imp = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
    imp.addEventListener('change', () => {
      const f = imp.files[0];
      imp.value = '';
      if (f && confirm('Restoring replaces everything saved in Fillup on this browser. Continue?')) restore(f);
    });
    // Plain (unencrypted) profile data, for loading details in bulk.
    const plain = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
    plain.addEventListener('change', async () => {
      const f = plain.files[0];
      plain.value = '';
      if (!f) return;
      try {
        const d = JSON.parse(await f.text());
        if (d.app === 'fillup') { msg.textContent = 'That is a backup file. Use "Restore backup" for it.'; return; }
        if (!confirm('This adds the details in the file to your profile, and replaces any education, experience, skills and saved answers the file contains. Continue?')) return;
        for (const k of ['personal', 'links', 'common']) {
          if (!d[k] || typeof d[k] !== 'object') continue;
          for (const [a, b] of Object.entries(d[k])) if (typeof b === 'string' && b.trim()) profile[k][a] = b.trim();
        }
        for (const k of ['education', 'experience', 'skills', 'custom']) if (Array.isArray(d[k]) && d[k].length) profile[k] = d[k];
        await saveNow();
        render();
        $('saved').textContent = 'Profile data imported and saved.';
      } catch (e) {
        msg.textContent = 'Could not read that file: ' + e.message;
      }
    });
    const oldP = h('input', { type: 'password', autocomplete: 'off' });
    const newP = h('input', { type: 'password', autocomplete: 'off', minlength: '8' });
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

  function render() {
    const lists = [h('datalist', { id: 'dl-gender' }, GENDERS.map((g) => h('option', { value: g }))),
      h('datalist', { id: 'dl-race' }, RACES.map((g) => h('option', { value: g })))];
    const of = (obj, defs) => () => `${defs.filter((d) => obj[d[0]]).length}/${defs.length}`;
    const n = (key) => () => String(profile[key].length);
    navDefs = [
      { id: 'personal', label: 'Personal', el: simpleSection('Personal details', null, profile.personal, PERSONAL), count: of(profile.personal, PERSONAL) },
      { id: 'links', label: 'Links', el: simpleSection('Links', null, profile.links, LINKS), count: of(profile.links, LINKS) },
      { id: 'common', label: 'Common questions', el: simpleSection('Common questions', 'All optional. Anything left blank is left empty on forms and listed as not filled.', profile.common, COMMON, lists), count: of(profile.common, COMMON) },
      { id: 'education', label: 'Education', el: listSection('Education', 'Most recent first.', profile.education, EDUCATION, 'School'), count: n('education') },
      { id: 'experience', label: 'Experience', el: listSection('Experience', 'Most recent first.', profile.experience, EXPERIENCE, 'Job'), count: n('experience') },
      { id: 'skills', label: 'Skills', el: skillsSection(), count: n('skills') },
      { id: 'resumes', label: 'Résumés', el: resumeSection(), count: n('resumes') },
      { id: 'custom', label: 'Saved answers', el: customSection(), count: n('custom') },
      { id: 'backup', label: 'Backup and security', el: backupSection() },
    ];
    for (const d of navDefs) d.el.id = 's-' + d.id;
    $('sections').replaceChildren(...navDefs.map((d) => d.el));
    drawNav();
  }

  async function app() {
    profile = await Vault.getProfile();
    for (const k of ['personal', 'links', 'common']) profile[k] = profile[k] || {};
    for (const k of ['education', 'experience', 'skills', 'custom', 'resumes']) profile[k] = profile[k] || [];
    $('gate').hidden = true;
    $('app').hidden = false;
    render();
  }

  $('lock').addEventListener('click', async () => {
    if (saveTimer) await saveNow();
    await Vault.lock();
    location.reload();
  });

  // Answers saved from a form arrive while this page is in the background.
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || saveTimer || $('app').hidden) return;
    const a = document.activeElement;
    if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
    try { await app(); } catch (e) { location.reload(); }
  });

  (async () => {
    const st = await Vault.status();
    if (!st.exists) gate('create');
    else if (!st.unlocked) gate('unlock');
    else await app();
  })();
})();
