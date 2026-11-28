// Drives the real extension through setup and a fill of the test application,
// checks that flow end to end, and saves the README and store screenshots.
// Run: node test/screenshots.js   (needs Playwright and Chrome, like the other tests)
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');
const assert = require('assert');
const root = path.resolve(__dirname, '..');
// Official Google Chrome (137 and later) no longer loads unpacked extensions from
// the command line, so these tests use Playwright's own Chromium unless CHROME
// names another browser. Install it once with: npx playwright install chromium
const browser = () => (process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chromium' });
const out = path.join(root, 'docs', 'images');
fs.mkdirSync(out, { recursive: true });

const SAMPLE = {
  personal: { firstName: 'Asha', lastName: 'Rao', email: 'asha.rao@example.com', phone: '+1 (709) 555-0100', address1: '12 Water Street',
    city: "St. John's", province: 'Newfoundland and Labrador', postalCode: 'A1C 1A1', country: 'Canada', dateOfBirth: '2001-04-09' },
  links: { linkedin: 'https://linkedin.com/in/asha-rao', github: 'https://github.com/asharao' },
  extraLinks: [{ label: 'Project', url: 'https://asharao.dev/dashboards' }],
  common: { workAuth: 'Yes', sponsorship: 'No', relocate: 'Yes', gender: 'Female', race: 'South Asian', veteran: 'No' },
  education: [{ school: 'Memorial University of Newfoundland', degree: 'Master of Science', field: 'Computer Science', start: '2025-01', end: '2026-12', gpa: '4.0' }],
  experience: [
    { title: 'Data Analyst (Co-op)', company: 'Harbour Insights', location: "St. John's, NL", start: '2026-01', end: '2026-08',
      description: 'Built dashboards that cut weekly reporting time by 40%.\nAutomated data checks in Python and SQL.' },
    { title: 'Teaching Assistant', company: 'Memorial University', start: '2025-09', end: '2025-12', description: 'Ran weekly labs on databases.' },
  ],
  skills: ['Python', 'SQL', 'Tableau', 'Power BI', 'Excel'],
};

async function shot(page, name, opts) {
  await page.waitForTimeout(400);
  await page.screenshot(Object.assign({ path: path.join(out, name + '.png') }, opts || {}));
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fillup-shots-'));
  const ctx = await chromium.launchPersistentContext(dir, {
    ...browser(), headless: false, viewport: { width: 1280, height: 800 },
    args: ['--headless=new', '--no-sandbox', `--disable-extensions-except=${root}`, `--load-extension=${root}`],
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 10000 });
  const id = sw.url().split('/')[2];
  const errors = [];
  const watch = (p, tag) => p.on('pageerror', (e) => errors.push(tag + ': ' + e.message));

  // First run
  const o = await ctx.newPage();
  watch(o, 'profile');
  await o.goto(`chrome-extension://${id}/options.html`);
  await o.waitForSelector('#gate:not([hidden])');
  await o.evaluate(() => FillupTheme.set('light'));
  await o.fill('#pass1', 'lamp river orange cloud');
  await o.fill('#pass2', 'lamp river orange cloud');
  await shot(o, 'welcome');
  await o.click('#gate-go');
  await o.waitForSelector('#start:not([hidden])');
  await shot(o, 'start');
  await o.click('#start-manual');
  await o.waitForSelector('#app:not([hidden])');
  await o.evaluate(async (s) => { const p = await Vault.getProfile(); Object.assign(p, s); p.started = true; await Vault.saveProfile(p); }, SAMPLE);
  await o.reload();
  await o.waitForSelector('#app:not([hidden])');
  await o.waitForSelector('.guide');
  await shot(o, 'profile-light');
  await o.evaluate(() => FillupTheme.set('dark'));
  await shot(o, 'profile-dark');
  await o.evaluate(() => FillupTheme.set('light'));

  // The test application, filled through the extension
  const practiceUrl = `chrome-extension://${id}/practice/index.html`;
  const pr = await ctx.newPage();
  watch(pr, 'practice');
  await pr.goto(practiceUrl);
  await pr.waitForSelector('#practice-fill:not([hidden])');
  // Extension pages' addresses are hidden from the background without the "tabs" permission,
  // which is what the toolbar path has to cope with too.
  const tabId = await pr.evaluate(() => new Promise((r) => chrome.tabs.getCurrent((t) => r(t.id))));
  await sw.evaluate(async (t) => fill({ id: t }), tabId);   // as from the toolbar, without a known address
  await pr.waitForSelector('div[data-fillup-panel]');
  assert.strictEqual(await pr.inputValue('#fn'), 'Asha');
  assert.strictEqual(await pr.textContent('#pt'), 'Newfoundland and Labrador');
  assert.strictEqual(await pr.inputValue('#ph'), '7095550100', 'phone reformatted for the digits-only check');
  assert.strictEqual(await pr.evaluate(() => window.__submitted), undefined, 'never submitted');
  await shot(pr, 'practice-light');
  await pr.evaluate(() => FillupTheme.set('dark'));
  await pr.click('#practice-fill');                          // the page's own button fills again
  await pr.waitForTimeout(800);
  assert.strictEqual(await pr.inputValue('#fn'), 'Asha');
  await shot(pr, 'practice-dark');
  await pr.evaluate(() => FillupTheme.set('light'));

  // The panel's own buttons work on the practice page (they go through the background)
  await pr.click('#practice-fill');
  await pr.waitForTimeout(800);
  const answered = await pr.evaluate(async () => {
    const r = await new Promise((res) => chrome.runtime.sendMessage({ type: 'fillup', action: 'undo' }, res));
    return { undo: r && r.ok, first: document.getElementById('fn').value };
  });
  assert.deepStrictEqual(answered, { undo: true, first: '' }, 'undo through the background');
  assert.strictEqual(await o.evaluate(async () => (await chrome.storage.local.get('fillupPracticed')).fillupPracticed), true);

  // Store images at 1280 x 800
  await pr.click('#practice-fill');
  await pr.waitForTimeout(800);
  await shot(pr, 'store-1-fill');
  await o.bringToFront();
  await o.reload();
  await o.waitForSelector('#app:not([hidden])');
  await shot(o, 'store-2-profile');

  // Small promo tile for the store, 440 x 280
  const tile = await ctx.newPage();
  await tile.setViewportSize({ width: 440, height: 280 });
  const icon = 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'icons', '128.png')).toString('base64');
  await tile.setContent(`<body style="margin:0;width:440px;height:280px;display:flex;align-items:center;gap:22px;padding:0 34px;box-sizing:border-box;
    background:#1f37a6;color:#fff;font-family:'Avenir Next','Segoe UI',system-ui,sans-serif">
    <img src="${icon}" width="92" height="92" style="border-radius:20px;box-shadow:0 6px 18px rgba(0,0,0,.25)">
    <div><div style="font-size:42px;font-weight:700;letter-spacing:-0.02em;line-height:1">Fillup</div>
    <div style="width:70px;height:7px;margin:8px 0 14px;background:#ffe66d;transform:rotate(-1.2deg)"></div>
    <div style="font-size:17px;line-height:1.35;max-width:220px">Job applications in one click. Your data stays in your browser.</div></div></body>`);
  await tile.screenshot({ path: path.join(out, 'promo-440x280.png') });

  // "What happens when you click" diagram for the README, light and dark
  const diagram = await ctx.newPage();
  await diagram.setViewportSize({ width: 1000, height: 400 });
  for (const mode of ['light', 'dark']) {
    const c = mode === 'light'
      ? { bg: '#ffffff', card: '#f4f6fb', line: '#c9d0de', text: '#1d212b', muted: '#5d6577', ink: '#1f37a6', good: '#17744a', check: '#a87400' }
      : { bg: '#0d1117', card: '#161b22', line: '#30363d', text: '#e6edf3', muted: '#9198a1', ink: '#a9b9ff', good: '#52c98f', check: '#f2c200' };
    const card = (title, sub, dot) => `<div class="card">${dot ? `<i style="background:${dot}"></i>` : ''}<div><b>${title}</b>${sub ? `<span>${sub}</span>` : ''}</div></div>`;
    await diagram.setContent(`<style>
      body { margin: 0; background: ${c.bg}; font-family: 'Segoe UI', 'Helvetica Neue', system-ui, sans-serif; }
      .wrap { display: inline-flex; align-items: center; gap: 14px; padding: 28px 30px; background: ${c.bg}; }
      .card { display: flex; align-items: center; gap: 10px; padding: 13px 16px; border: 1.5px solid ${c.line}; border-radius: 12px; background: ${c.card}; color: ${c.text}; }
      .card b { display: block; font-size: 16px; font-weight: 650; white-space: nowrap; }
      .card span { display: block; margin-top: 2px; color: ${c.muted}; font-size: 13px; white-space: nowrap; }
      .card i { flex: none; width: 14px; height: 14px; border-radius: 50%; }
      .start, .end { border-color: ${c.ink}; }
      .arrow { color: ${c.ink}; font-size: 26px; font-weight: 700; }
      .col { display: grid; gap: 10px; }
      .tag { display: block; margin-bottom: 3px; color: ${c.ink}; font-size: 12px; font-weight: 700; }
    </style>
    <div class="wrap" id="d">
      <div class="card start"><div><b>You click Fillup</b><span>or press Alt+Shift+F</span></div></div>
      <div class="arrow">→</div>
      <div class="card"><div><b>Is the answer</b><b>in your profile?</b></div></div>
      <div class="arrow">→</div>
      <div class="col">
        <div><span class="tag">Yes</span>${card('Filled', 'outlined in green', c.good)}</div>
        <div><span class="tag">Probably</span>${card('Filled and flagged', 'for you to check', c.check)}</div>
        <div><span class="tag">No</span>${card('Left for you', 'with a box to answer', '#9aa1b3')}</div>
      </div>
      <div class="arrow">→</div>
      <div class="card end"><div><b>You review</b><span>and submit it yourself</span></div></div>
    </div>`);
    await diagram.locator('#d').screenshot({ path: path.join(out, `how-it-works-${mode}.png`) });
  }

  assert.deepStrictEqual(errors, []);
  await ctx.close();
  console.log('Test application flow passed. Screenshots saved in docs/images.');
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
