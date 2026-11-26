// Offline tests: node test/run.js   (needs Playwright and Chrome installed)
const { chromium } = require('playwright');
const path = require('path');
const assert = require('assert');
const R = require('../content/rules.js');
const root = path.resolve(__dirname, '..');
let pass = 0;
const ok = (c, m) => { assert.ok(c, m); pass++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); pass++; };

// ---- rules ----
const key = (label, extra) => { const r = R.matchKey(Object.assign({ label: R.norm(label), attr: '', ac: [] }, extra)); return r && (r.ambiguous ? 'AMBIGUOUS' : r.key); };
eq(key('First Name *'), 'firstName'); eq(key('Surname'), 'lastName'); eq(key('E-mail'), 'email');
eq(key('Email Address'), 'email'); eq(key('Mobile phone'), 'phone'); eq(key('Phone type'), null);
eq(key('State/Province'), 'province'); eq(key('Country/Region'), 'country'); eq(key('ZIP'), 'postalCode');
eq(key('Do you have the right to work in this country?'), 'workAuth');
eq(key('Are you legally entitled to work in Canada?'), 'workAuth');
eq(key('Will you require visa sponsorship?'), 'sponsorship');
eq(key('Are you authorized to work in Canada without sponsorship?'), 'AMBIGUOUS');
eq(key('Please select your race/ethnicity'), 'race'); eq(key('We embrace diversity. Tell us more'), null);
eq(key('Describe how you used your skills and what you learned from the experience overall'), null);
eq(key('', { attr: R.norm('candidate_firstName') }), 'firstName');
eq(key('Start date', { section: 'education' }), 'eduStart'); eq(key('From', { section: 'experience' }), 'expStart');
const opt = (v, o) => { const m = R.matchOption(v, o); return m && o[m.index] + (m.sure ? '' : '?'); };
eq(opt('Male', ['Select', 'Man', 'Woman']), 'Man'); eq(opt('Male', ['Female', 'Male']), 'Male');
eq(opt('Female', ['Male', 'Female']), 'Female');
eq(opt('No', ['I identify as a protected veteran', 'I am not a protected veteran', "I don't wish to answer"]), 'I am not a protected veteran?');
eq(opt('Yes', ['Yes, I am authorized', 'No, I am not']), 'Yes, I am authorized');
eq(opt('Prefer not to say', ['Man', 'Woman', 'Decline to self-identify']), 'Decline to self-identify');
eq(opt('Ontario', ['AB', 'ON', 'NL']), 'ON'); eq(opt('Canada', ['United States', 'Canada (+1)']), 'Canada (+1)');
eq(opt('Purple', ['Red', 'Blue']), null);
eq(R.phoneCandidates('+1 (709) 555-0100', true), ['(709) 555-0100', '7095550100', '709-555-0100']);
eq(R.phoneCandidates('709-555-0100', false)[0], '709-555-0100');
eq(opt('Master of Science', ['High School', "Bachelor's Degree", "Master's Degree"]), "Master's Degree");
eq(opt('Bachelor of Engineering', ['High School', 'Bachelors', 'Masters']), 'Bachelors');
eq(R.dateCandidates('2026-05', { type: 'text', label: 'end date', placeholder: 'MM/YYYY' })[0], '05/2026');
eq(R.dateCandidates('2026-05', { type: 'month' })[0], '2026-05');
eq(R.dateCandidates('2026-05', { type: 'select-one', label: 'graduation year' })[0], '2026');

const profile = {
  personal: { firstName: 'Asha', lastName: 'Rao', email: 'asha@example.com', phone: '+1 (709) 555-0100', address1: '1 Water St', city: "St. John's", province: 'Newfoundland and Labrador', postalCode: 'A1A 1A1', country: 'Canada' },
  links: { linkedin: 'https://linkedin.com/in/asha' },
  common: { workAuth: 'Yes', sponsorship: 'No', relocate: 'Yes', gender: 'Female', race: 'South Asian', veteran: 'No' },
  education: [{ school: 'Memorial University', degree: "Bachelor's", field: 'Computer Science', start: '2022-09', end: '2026-05' }],
  experience: [{ title: 'Co-op Analyst', company: 'Acme', start: '2025-01', description: 'Built reports.' }],
  skills: ['Python', 'SQL'], custom: [], resumes: [],
};
const resume = { name: 'asha.pdf', type: 'application/pdf', data: Buffer.from('%PDF-1.4 test').toString('base64') };

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const requests = [];

  // ---- fill a sample form ----
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  page.on('request', (r) => { if (!r.url().startsWith('file:')) requests.push(r.url()); });
  await page.goto('file://' + path.join(root, 'test/form.html'));
  await page.evaluate(() => { window.__msgs = []; window.chrome = { runtime: { id: 'x', sendMessage: (m, cb) => { window.__msgs.push(m); cb && cb({ ok: true, saved: 1 }); } } }; });
  for (const f of ['content/rules.js', 'content/filler.js', 'content/panel.js']) await page.addScriptTag({ path: path.join(root, f) });
  const rep = await page.evaluate(async (d) => { const r = await window.__fillup.run(d); window.__fillupPanel.show(r); return r; }, { profile, resume });
  const val = (id) => page.$eval('#' + id, (e) => (e.tagName === 'SELECT' ? e.options[e.selectedIndex].text : e.value));
  const item = (re) => rep.items.find((i) => re.test(i.label));
  eq(await val('fn'), 'Asha'); eq(await page.$eval('[name=lastName]', (e) => e.value), 'Rao');
  eq(await val('em'), 'asha@example.com'); eq(await val('ph'), '7095550100', 'phone reformatted after the form rejected it'); ok(/reformatted/.test(item(/Phone number/).detail));
  eq(await page.textContent('#pt'), 'Newfoundland and Labrador'); eq(await page.$eval('#pt-list', (e) => e.hidden), true);
  ok(!item(/Language|English/), 'header dropdown ignored'); eq(await val('ci'), "St. John's");
  eq(await val('pr'), 'NL'); eq(await val('co'), 'Canada'); eq(await val('li'), 'https://linkedin.com/in/asha');
  eq(await val('pre'), 'keep me'); eq(await val('pw'), '');
  eq(await page.$eval('[name=auth][value="1"]', (e) => e.checked), true);
  eq(item(/legally entitled/).status, 'check');
  eq(await val('sp'), 'No');
  eq(await page.$$eval('[name=combo]', (r) => r.some((e) => e.checked)), false);
  eq(item(/without sponsorship/).status, 'none');
  eq(await page.$eval('#r1', (e) => e.checked), true); ok(item(/willing to relocate/), 'relocate label found');
  eq(await val('fav'), ''); eq(item(/Favourite/).status, 'none');
  eq(await val('essay'), ''); eq(await val('sk'), 'Python, SQL');
  eq(item(/Preferred location/).status, 'none');
  eq(await val('ge'), 'Woman'); eq(await val('ra'), 'South Asian'); eq(await val('ve'), 'I am not a protected veteran');
  eq(await val('s1'), 'Memorial University'); eq(await val('d1'), "Bachelor's Degree"); eq(await val('f1'), 'Computer Science');
  eq(await val('es'), '2022-09'); eq(await val('ee'), '05/2026');
  eq(await val('jt'), 'Co-op Analyst'); eq(await val('jc'), 'Acme'); eq(await val('js'), '01/2025'); eq(await val('jd'), 'Built reports.');
  eq(await page.$eval('#cv', (e) => e.files[0] && e.files[0].name), 'asha.pdf');
  eq(await page.$eval('#cl', (e) => e.files.length), 0);
  eq(await page.evaluate(() => window.__submitted), undefined, 'form must not be submitted');
  eq(rep.already, 2);
  await page.screenshot({ path: path.join(root, 'test/shot-form.png') });
  // learn, then undo
  await page.fill('#fav', 'Python');
  eq(await page.evaluate(() => window.__fillup.collectTyped()), [{ q: 'Favourite programming language', a: 'Python' }]);
  await page.evaluate(() => window.__fillup.undo());
  eq(await val('fn'), ''); eq(await val('ge'), 'Select'); eq(await val('pre'), 'keep me');
  eq(await page.$eval('#cv', (e) => e.files.length), 0);
  eq(await page.evaluate(() => window.__submitted), undefined);
  // saved answer is used on the next run
  profile.custom.push({ q: 'Favourite programming language', a: 'Python' });
  await page.fill('#fav', '');
  await page.evaluate((d) => window.__fillup.run(d), { profile, resume });
  eq(await val('fav'), 'Python');

  // ---- vault and profile page ----
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 } });
  await ctx.addInitScript(() => {
    const get = () => JSON.parse(sessionStorage.getItem('s') || '{}');
    window.chrome = { storage: { session: {
      get: async (k) => ({ [k]: get()[k] }),
      set: async (o) => sessionStorage.setItem('s', JSON.stringify(Object.assign(get(), o))),
      remove: async (k) => { const s = get(); delete s[k]; sessionStorage.setItem('s', JSON.stringify(s)); },
    } } };
  });
  const op = await ctx.newPage();
  op.on('request', (r) => { if (!r.url().startsWith('file:')) requests.push(r.url()); });
  op.on('pageerror', (e) => { throw e; });
  await op.goto('file://' + path.join(root, 'options.html'));
  await op.waitForSelector('#gate:not([hidden])');
  eq(await op.textContent('#gate-title'), 'Create your vault');
  await op.fill('#pass1', 'correct horse'); await op.fill('#pass2', 'different one'); await op.click('#gate-go');
  ok((await op.textContent('#gate-error')).includes('do not match'));
  await op.fill('#pass2', 'correct horse'); await op.click('#gate-go');
  await op.waitForSelector('#app:not([hidden])');
  const first = op.locator('section', { hasText: 'Personal details' }).locator('input').first();
  await first.fill('Asha');
  await op.locator('section', { hasText: 'Common questions' }).locator('select').first().selectOption('Yes');
  await op.locator('section', { hasText: 'Résumés' }).locator('input[type=file]').setInputFiles({ name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF test') });
  await op.waitForFunction(() => document.getElementById('saved').textContent.startsWith('Saved'));
  ok((await op.textContent('#sections')).includes('cv.pdf'));
  const raw = await op.evaluate(() => new Promise((res) => { const r = indexedDB.open('fillup'); r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').getAll(); g.onsuccess = () => res(JSON.stringify(g.result)); }; }));
  ok(!raw.includes('Asha') && !raw.includes('cv.pdf'), 'stored data must be encrypted');
  await op.reload(); await op.waitForSelector('#app:not([hidden])');
  eq(await first.inputValue(), 'Asha');
  await op.screenshot({ path: path.join(root, 'test/shot-options.png') });
  await op.click('#lock'); await op.waitForSelector('#gate:not([hidden])');
  eq(await op.textContent('#gate-title'), 'Unlock Fillup');
  await op.fill('#pass1', 'wrong pass'); await op.click('#gate-go');
  await op.waitForFunction(() => document.getElementById('gate-error').textContent.includes('not right'));
  await op.fill('#pass1', 'correct horse'); await op.click('#gate-go');
  await op.waitForSelector('#app:not([hidden])');
  eq(await first.inputValue(), 'Asha');
  // backup round trip and passphrase change, through the vault API
  const round = await op.evaluate(async () => {
    const backup = await Vault.exportBackup();
    const changed = await Vault.changePassphrase('correct horse', 'new passphrase 1');
    const after = (await Vault.getProfile()).personal.firstName;
    const res = await Vault.getResume((await Vault.getProfile()).defaultResumeId);
    await Vault.importBackup(backup);
    const oldWorks = await Vault.unlock('correct horse');
    return { changed, after, resName: res.name, oldWorks, restored: (await Vault.getProfile()).personal.firstName };
  });
  eq(round, { changed: true, after: 'Asha', resName: 'cv.pdf', oldWorks: true, restored: 'Asha' });

  eq(requests, [], 'no network requests');
  await browser.close();
  console.log(`All ${pass} checks passed.`);
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
