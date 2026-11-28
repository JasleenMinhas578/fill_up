// Makes the Chrome Web Store images: five 1280 x 800 screenshots with headlines,
// the 440 x 280 small promo tile and the 1400 x 560 marquee tile.
// It drives the real extension, captures sharp (2x) shots of it, then lays them out.
// Run: node scripts/store-images.js   → docs/store/
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'docs', 'store');
const raw = fs.mkdtempSync(path.join(os.tmpdir(), 'fillup-raw-'));
fs.mkdirSync(out, { recursive: true });
const browser = () => (process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chromium' });

const SAMPLE = {
  personal: { firstName: 'Asha', lastName: 'Rao', email: 'asha.rao@example.com', phone: '+1 (709) 555-0100', address1: '12 Water Street',
    city: "St. John's", province: 'Newfoundland and Labrador', postalCode: 'A1C 1A1', country: 'Canada', dateOfBirth: '2001-04-09' },
  links: { linkedin: 'https://linkedin.com/in/asha-rao', github: 'https://github.com/asharao', portfolio: 'https://asharao.dev' },
  extraLinks: [{ label: 'Project', url: 'https://asharao.dev/dashboards' }],
  common: { workAuth: 'Yes', sponsorship: 'No', relocate: 'Yes', gender: 'Female', race: 'South Asian', veteran: 'No' },
  education: [{ school: 'Memorial University of Newfoundland', degree: 'Master of Science', field: 'Computer Science', start: '2025-01', end: '2026-12', gpa: '4.0' }],
  experience: [
    { title: 'Data Analyst (Co-op)', company: 'Harbour Insights', location: "St. John's, NL", start: '2026-01', end: '2026-08',
      description: 'Built dashboards that cut weekly reporting time by 40%.\nAutomated data checks in Python and SQL.' },
    { title: 'Teaching Assistant', company: 'Memorial University', start: '2025-09', end: '2025-12', description: 'Ran weekly labs on databases.' },
  ],
  skills: ['Python', 'SQL', 'Tableau', 'Power BI', 'Excel', 'Statistics'],
};
const shot = async (page, name, opts) => { await page.waitForTimeout(500); await page.screenshot(Object.assign({ path: path.join(raw, name + '.png') }, opts || {})); };
const img = (name) => 'data:image/png;base64,' + fs.readFileSync(path.join(raw, name + '.png')).toString('base64');
const icon = 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'icons', '128.png')).toString('base64');

async function capture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fillup-store-'));
  const ctx = await chromium.launchPersistentContext(dir, {
    ...browser(), headless: false, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2,
    args: ['--headless=new', '--no-sandbox', `--disable-extensions-except=${root}`, `--load-extension=${root}`],
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 10000 });
  const id = sw.url().split('/')[2];

  const o = await ctx.newPage();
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
  await o.evaluate(() => chrome.storage.local.set({ fillupGuideHidden: true, fillupPracticed: true, fillupFilledReal: true }));
  await o.reload();
  await o.waitForSelector('#app:not([hidden])');
  await o.evaluate(() => { const g = document.querySelector('.guide'); if (g) g.remove(); });
  await shot(o, 'profile-light');
  await o.evaluate(() => FillupTheme.set('dark'));
  await shot(o, 'profile-dark');
  await o.evaluate(() => FillupTheme.set('light'));

  const pr = await ctx.newPage();
  await pr.goto(`chrome-extension://${id}/practice/index.html`);
  await pr.waitForSelector('#practice-fill:not([hidden])');
  await pr.click('#practice-fill');
  await pr.waitForSelector('div[data-fillup-panel]');
  await pr.waitForTimeout(1200);
  await shot(pr, 'fill-light');
  // The panel's "not filled" tab: the panel sits in a closed shadow root, so click by position.
  const box = await pr.evaluate(() => {
    const h = document.querySelector('div[data-fillup-panel]');
    const r = h.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  fs.writeFileSync(path.join(raw, 'panel.json'), JSON.stringify(box));
  await pr.mouse.click(1078, 228);
  await shot(pr, 'fill-notfilled');
  await pr.mouse.click(968, 228);
  await pr.evaluate(() => FillupTheme.set('dark'));
  await pr.click('#practice-fill');
  await pr.waitForTimeout(1200);
  await shot(pr, 'fill-dark');
  await ctx.close();
}

const FONTS = `
  :root { --blue:#1f37a6; --night:#0f1640; --paper:#eef1f8; --hi:#ffe66d; --green:#1e8e5a; --text:#141a33; --muted:#4b5472; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Inter', system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
  h1 { font-family: 'DM Sans', 'Inter', sans-serif; font-weight: 700; letter-spacing: -0.03em; margin: 0; }
`;

// A plain browser window holding a capture. crop = [x, y, w, h] in page pixels (1280 x 800 page).
function frame(src, crop, w, opts = {}) {
  const [cx, cy, cw, ch] = crop;
  const scale = w / cw;
  const h = Math.round(ch * scale);
  const dark = opts.dark;
  return `<div class="win" style="width:${w}px;${opts.style || ''}">
    <div class="bar" style="background:${dark ? '#1b2030' : '#ffffff'};border-bottom:1px solid ${dark ? '#2b3145' : '#dfe3ee'}">
      <i></i><i></i><i></i>
      <span style="background:${dark ? '#262c3e' : '#eef1f6'};color:${dark ? '#9aa3bd' : '#6b7390'}">${opts.url || 'careers.sample.co/apply'}</span>
    </div>
    <div style="width:${w}px;height:${h}px;background:url(${src}) no-repeat;background-size:${1280 * scale}px ${800 * scale}px;background-position:${-cx * scale}px ${-cy * scale}px"></div>
  </div>`;
}
const FRAME_CSS = `
  .win { border-radius: 14px; overflow: hidden; box-shadow: 0 30px 70px rgba(8, 14, 50, .35), 0 4px 14px rgba(8, 14, 50, .18); }
  .bar { height: 38px; display: flex; align-items: center; gap: 7px; padding: 0 14px; }
  .bar i { width: 11px; height: 11px; border-radius: 50%; background: #c9cfdc; }
  .bar span { margin-left: 14px; flex: 1; max-width: 420px; height: 24px; border-radius: 12px; font-size: 12.5px; display: flex; align-items: center; padding: 0 12px; }
`;
const brand = (color) => `<div class="brand" style="color:${color}"><img src="${icon}">Fillup</div>`;
const BRAND_CSS = `.brand { position: absolute; left: 72px; top: 56px; display: flex; align-items: center; gap: 10px; font: 700 22px 'DM Sans', sans-serif; letter-spacing: -0.02em; }
  .brand img { width: 30px; height: 30px; border-radius: 7px; box-shadow: 0 0 0 1.5px rgba(255,255,255,.35); }
  .mark { width: 64px; height: 8px; background: var(--hi); transform: rotate(-1.5deg); margin: 0 0 22px; border-radius: 2px; }`;

function slide({ bg, fg, sub, title, body, picture, extra = '' }) {
  return `<style>${FONTS}${FRAME_CSS}${BRAND_CSS}
    .s { position: relative; width: 1280px; height: 800px; overflow: hidden; background: ${bg}; color: ${fg}; }
    .copy { position: absolute; left: 72px; top: 200px; width: 372px; }
    .copy h1 { font-size: 50px; line-height: 1.04; }
    .copy p { margin: 22px 0 0; font-size: 19px; line-height: 1.5; color: ${sub}; }
    ${extra}
  </style><div class="s">${brand(fg)}<div class="copy"><div class="mark"></div><h1>${title}</h1><p>${body}</p></div>${picture}</div>`;
}

async function compose() {
  const PZ = 0.95;
  const panel = JSON.parse(fs.readFileSync(path.join(raw, 'panel.json'), 'utf8'));
  const slides = {
    '1-fill-in-one-click': slide({
      bg: 'var(--blue)', fg: '#fff', sub: '#d6ddff',
      title: 'Fill a job application in one click',
      body: 'Name, contact, education, experience and common questions, typed in for you. You look it over and press Submit yourself.',
      picture: frame(img('fill-light'), [96, 0, 1172, 730], 770, { style: 'position:absolute;left:470px;top:120px' }),
    }),
    '2-start-from-resume': slide({
      bg: 'var(--paper)', fg: 'var(--text)', sub: 'var(--muted)',
      title: 'Start from your resume',
      body: 'Choose a PDF or Word file. Fillup reads it on your computer and drafts your profile in seconds. Nothing is uploaded.',
      picture: frame(img('start'), [96, 24, 880, 400], 720, { url: 'Fillup', style: 'position:absolute;left:520px;top:200px' }),
    }),
    '3-see-what-is-left': slide({
      bg: 'var(--paper)', fg: 'var(--text)', sub: 'var(--muted)',
      title: 'Know what’s filled and what’s left',
      body: 'Green is done, yellow needs a quick look. A question Fillup doesn’t know gets a box you can answer right there, and it remembers next time.',
      picture: `<div class="panels">${['fill-light', 'fill-notfilled'].map((n) => `<div class="pz" style="background-image:url(${img(n)})"></div>`).join('')}</div>`,
      extra: `.panels { position: absolute; left: 524px; top: 64px; display: flex; gap: 30px; }
        .pz { width: ${Math.round(panel.w * PZ)}px; height: ${Math.round(panel.h * PZ)}px; background-size: ${1280 * PZ}px ${800 * PZ}px; background-repeat: no-repeat;
          background-position: ${-panel.x * PZ}px ${-panel.y * PZ}px; border-radius: ${12 * PZ}px;
          box-shadow: 0 26px 60px rgba(8,14,50,.22), 0 3px 10px rgba(8,14,50,.12); }
        .pz:last-child { margin-top: 60px; }`,
    }),
    '4-private': slide({
      bg: 'var(--night)', fg: '#fff', sub: '#c3c9e8',
      title: 'Your details stay in your browser',
      body: 'Locked with a passphrase only you know. No account, no server, no tracking.',
      picture: `<ul class="facts">
          <li><b>0 bytes</b><span>of your data sent anywhere</span></li>
          <li><b>Encrypted</b><span>on this computer, AES-256</span></li>
          <li><b>Never submits</b><span>you always press Submit</span></li></ul>`
        + frame(img('welcome'), [384, 30, 600, 660], 560, { url: 'Fillup', style: 'position:absolute;left:620px;top:92px' }),
      extra: `.facts { position: absolute; left: 72px; top: 580px; margin: 0; padding: 0; list-style: none; display: grid; gap: 14px; }
        .facts li { display: flex; align-items: baseline; gap: 12px; font-size: 16px; color: #c3c9e8; }
        .facts b { min-width: 128px; color: var(--hi); font: 700 19px 'DM Sans', sans-serif; }`,
    }),
    '5-any-site-light-dark': slide({
      bg: '#e4e9f6', fg: 'var(--text)', sub: 'var(--muted)',
      title: 'Built for any careers site',
      body: 'Workday, Greenhouse, Lever or a company’s own form. Click the icon or press Alt+Shift+F. Light or dark, it follows your system.',
      picture: frame(img('profile-dark'), [80, 20, 1120, 700], 660, { dark: true, url: 'Fillup', style: 'position:absolute;left:600px;top:70px' })
        + frame(img('fill-dark'), [0, 0, 1280, 800], 600, { dark: true, style: 'position:absolute;left:510px;top:390px' }),
    }),
  };

  const b = await chromium.launch({ ...browser(), args: ['--no-sandbox'] });
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
  for (const [name, html] of Object.entries(slides)) {
    await page.setContent(html);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(out, `screenshot-${name}.png`) });
  }

  // Small promo tile, 440 x 280
  await page.setViewportSize({ width: 440, height: 280 });
  await page.setContent(`<style>${FONTS}
    .t { width: 440px; height: 280px; background: var(--blue); color: #fff; padding: 0 38px; position: relative; overflow: hidden; display: flex; flex-direction: column; justify-content: center; }
    .t .row { display: flex; align-items: center; gap: 14px; }
    .t img { width: 56px; height: 56px; border-radius: 13px; box-shadow: 0 0 0 2px rgba(255,255,255,.35), 0 6px 16px rgba(0,0,0,.25); }
    .t h1 { font-size: 44px; line-height: 1; }
    .t .mark { width: 74px; height: 8px; background: var(--hi); transform: rotate(-1.5deg); margin: 22px 0 16px; border-radius: 2px; }
    .t p { margin: 0; font-size: 19px; line-height: 1.35; font-weight: 600; }
    .t small { display: block; margin-top: 8px; font-size: 14px; color: #d6ddff; }
  </style><div class="t"><div class="row"><img src="${icon}"><h1>Fillup</h1></div><div class="mark"></div>
    <p>Job applications in one click.</p><small>Private. Free. Your data stays in your browser.</small></div>`);
  await page.screenshot({ path: path.join(out, 'promo-small-440x280.png') });

  // Marquee tile, 1400 x 560
  await page.setViewportSize({ width: 1400, height: 560 });
  await page.setContent(`<style>${FONTS}${FRAME_CSS}
    .m { position: relative; width: 1400px; height: 560px; overflow: hidden; background: var(--blue); color: #fff; }
    .m .copy { position: absolute; left: 84px; top: 120px; width: 480px; }
    .m .row { display: flex; align-items: center; gap: 16px; }
    .m img.i { width: 64px; height: 64px; border-radius: 14px; box-shadow: 0 0 0 2px rgba(255,255,255,.35); }
    .m h1 { font-size: 60px; line-height: 1; }
    .m .mark { width: 84px; height: 9px; background: var(--hi); transform: rotate(-1.5deg); margin: 26px 0 22px; border-radius: 2px; }
    .m p { margin: 0; font-size: 26px; line-height: 1.3; font-weight: 600; }
    .m small { display: block; margin-top: 12px; font-size: 18px; color: #d6ddff; }
  </style><div class="m"><div class="copy"><div class="row"><img class="i" src="${icon}"><h1>Fillup</h1></div><div class="mark"></div>
    <p>Fill once. Apply anywhere.</p><small>Job applications in one click, from a profile that never leaves your browser.</small></div>
    ${frame(img('fill-light'), [0, 0, 1280, 800], 760, { style: 'position:absolute;left:600px;top:70px' })}</div>`);
  await page.screenshot({ path: path.join(out, 'promo-marquee-1400x560.png') });
  await b.close();
}

(async () => {
  await capture();
  await compose();
  console.log('Store images saved in docs/store.');
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
