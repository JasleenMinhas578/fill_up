// End-to-end test in the real extension: node test/extension.js
// Loads this folder as an unpacked extension and builds a profile from the sample resumes.
const { chromium } = require('playwright');
const path = require('path');
const assert = require('assert');
const os = require('os');
const fs = require('fs');
const root = path.resolve(__dirname, '..');
// Official Google Chrome (137 and later) no longer loads unpacked extensions from
// the command line, so these tests use Playwright's own Chromium unless CHROME
// names another browser. Install it once with: npx playwright install chromium
const browser = () => (process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chromium' });

async function fresh(file, key) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fillup-'));
  const ctx = await chromium.launchPersistentContext(dir, {
    ...browser(), headless: false,
    args: ['--headless=new', '--no-sandbox', '--enable-unsafe-extension-debugging', `--disable-extensions-except=${root}`, `--load-extension=${root}`],
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 10000 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const outside = [];
  page.on('request', (r) => { if (!r.url().startsWith('chrome-extension://') && !r.url().startsWith('blob:')) outside.push(r.url()); });
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/options.html`);
  await page.waitForSelector('#gate:not([hidden])');
  await page.fill('#pass1', 'correct horse'); await page.fill('#pass2', 'correct horse'); await page.click('#gate-go');
  await page.waitForSelector('#start:not([hidden])');
  // The resume picker is reached with Tab, shows a focus ring, and opens with Enter or Space.
  for (let i = 0; i < 20 && !(await page.evaluate(() => document.activeElement.id === 'start-file')); i++) await page.keyboard.press('Tab');
  assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'start-file', 'Tab reaches "Choose resume"');
  assert.strictEqual(await page.evaluate(() => getComputedStyle(document.getElementById('start-file').parentElement).outlineStyle), 'solid', 'focus ring shown');
  await page.bringToFront();   // a file picker only opens in the active tab
  // Playwright turns on picker interception without waiting for a reply, so make one round trip before the key press.
  const picked = page.waitForEvent('filechooser');
  await page.evaluate(() => 0);
  await page.keyboard.press(key);
  const chooser = await picked;
  await chooser.setFiles(path.join(root, 'test', file));
  await page.waitForSelector('#app:not([hidden])', { timeout: 20000 });
  const profile = await page.evaluate(() => Vault.getProfile());
  return { ctx, page, profile, errors, outside };
}

(async () => {
  let t = await fresh('sample-resume.pdf', 'Enter');
  let p = t.profile;
  assert.deepStrictEqual([p.personal.firstName, p.personal.lastName, p.personal.email, p.personal.phone], ['Asha', 'Rao', 'asha.rao@example.com', '+1 (709) 555-0100']);
  assert.deepStrictEqual([p.personal.city, p.links.linkedin, p.links.github], ["St. John's", 'https://linkedin.com/in/asha-rao', 'https://github.com/asharao']);
  assert.deepStrictEqual(p.education.map((e) => [e.school, e.degree, e.field, e.start, e.end, e.gpa]), [
    ['Memorial University of Newfoundland', 'Master of Science', 'Computer Science', '2025-01', '2026-12', '4.0'],
    ['Chandigarh University', 'Bachelor of Engineering', 'Computer Science', '2020-09', '2024-06', '9.01/10']]);
  assert.deepStrictEqual(p.experience.map((e) => [e.title, e.company, e.location, e.start, e.end]), [
    ['Software Developer (Co-op)', 'Enaimco', "St. John's, NL", '2026-01', '2026-08'],
    ['Data Analyst', 'Sun Life Global Solutions', 'Gurgaon, India', '2024-07', '2024-11']]);
  assert.ok(/to under 5 minutes\.\n/.test(p.experience[0].description), 'wrapped bullet joined: ' + p.experience[0].description);
  assert.deepStrictEqual(p.skills, ['Java', 'TypeScript', 'Python', 'SQL', 'React', 'Next.js']);
  assert.deepStrictEqual([p.resumes.length, p.resumes[0].name, p.defaultResumeId === p.resumes[0].id], [1, 'sample-resume.pdf', true]);
  assert.ok((await t.page.textContent('.notice')).includes('Draft made from sample-resume.pdf'));
  // the draft is editable like any other profile data
  const first = t.page.locator('#s-personal input').first();
  assert.strictEqual(await first.inputValue(), 'Asha');
  await first.fill('Aasha');
  await t.page.waitForFunction(() => document.getElementById('saved').textContent.startsWith('Saved'));
  assert.strictEqual((await t.page.evaluate(() => Vault.getProfile())).personal.firstName, 'Aasha');
  await t.page.screenshot({ path: path.join(root, 'test', 'shot-draft.png') });
  await t.page.click('.notice button');
  assert.strictEqual(await t.page.locator('.notice').count(), 0);

  // A LinkedIn link that shows only a word is read from the address stored behind it, in PDF and Word files.
  const text = 'Asha Rao | LinkedIn | a resume with enough text to be read';
  const linkPdf = (() => {
    const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 100] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> /Annots [6 0 R] >>',
      null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      '<< /Type /Annot /Subtype /Link /Rect [20 45 300 65] /A << /S /URI /URI (https://www.linkedin.com/in/asha-rao07) >> >>'];
    const stream = `BT /F1 12 Tf 20 50 Td (${text}) Tj ET`;
    objs[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
    let out = '%PDF-1.4\n'; const at = [];
    objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + at.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('');
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return [...Buffer.from(out, 'latin1')];
  })();
  const linkDocx = (() => {
    const files = [['word/document.xml', `<w:document xmlns:w="w"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`],
      ['word/_rels/document.xml.rels', '<Relationships><Relationship Id="r1" Target="https://www.linkedin.com/in/asha-rao07" TargetMode="External"/><Relationship Id="r2" Target="styles.xml"/></Relationships>']];
    const locals = [], centrals = []; let off = 0;
    for (const [n, body] of files) {   // stored, not compressed
      const name = Buffer.from(n), data = Buffer.from(body);
      const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(name.length, 26);
      const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0);
      central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(name.length, 28); central.writeUInt32LE(off, 42);
      locals.push(local, name, data); centrals.push(central, name); off += 30 + name.length + data.length;
    }
    const cd = Buffer.concat(centrals);
    const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
    end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
    return [...Buffer.concat([...locals, cd, end])];
  })();
  assert.deepStrictEqual(await t.page.evaluate(async ([pdf, docx]) => {
    const li = async (bytes, name) => { const r = await FillupResume.readFile(new File([new Uint8Array(bytes)], name)); return [r.links, FillupResume.parse(r.lines, r.links).draft.links.linkedin]; };
    return [await li(pdf, 'r.pdf'), await li(docx, 'r.docx')];
  }, [linkPdf, linkDocx]), [[['https://www.linkedin.com/in/asha-rao07'], 'https://www.linkedin.com/in/asha-rao07'], [['https://www.linkedin.com/in/asha-rao07'], 'https://www.linkedin.com/in/asha-rao07']]);
  // The hidden AI page needs the optional "offscreen" permission, asked for only on download.
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.deepStrictEqual([manifest.permissions.includes('offscreen'), manifest.optional_permissions], [false, ['offscreen']]);
  const sw = t.ctx.serviceWorkers()[0];
  const offscreenPages = () => sw.evaluate(async () => (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length);
  assert.strictEqual(await sw.evaluate(() => chrome.permissions.contains({ permissions: ['offscreen'] })), false);
  const ai = await t.page.evaluate(() => FillupAI.status());
  assert.deepStrictEqual([ai.ok, ai.downloaded, ai.loaded], [true, false, false]);
  await t.page.waitForTimeout(500);
  assert.ok(/not downloaded/i.test(await t.page.textContent('#s-ai p[role=status]')), 'AI status shown');
  assert.ok(!(await t.page.locator('#s-ai button.primary').isHidden()), 'the download button is offered');
  assert.deepStrictEqual([t.errors, t.outside], [[], []], 'no page errors and no outside requests');

  // "Remember my answers" saves only question and answer pairs that pass the profile's checks.
  const pr = await t.ctx.newPage();
  await pr.goto(t.page.url().replace('options.html', 'practice/index.html'));
  await pr.waitForSelector('#practice-fill:not([hidden])');
  const learned = await pr.evaluate(async () => {
    window.__fillup = { collectTyped: () => [
      { q: 'Favourite tool', a: 'Vim' }, { q: 'Q'.repeat(301), a: 'too long a question' }, { q: 'Essay', a: 'x'.repeat(2001) },
      { q: 'Select One Required', a: 'Yes' }] };   // a prompt, not a question: never saved
    return new Promise((res) => chrome.runtime.sendMessage({ type: 'fillup', action: 'learn' }, res));
  });
  assert.deepStrictEqual(learned, { ok: true, saved: 1 });
  assert.deepStrictEqual((await t.page.evaluate(() => Vault.getProfile())).custom, [{ q: 'Favourite tool', a: 'Vim' }]);
  // Two answers saved at once both persist, and the open profile page shows them.
  const learn = (qs) => pr.evaluate(async (qs) => {
    let n = 0;
    window.__fillup = { collectTyped: () => [{ q: qs[n++], a: 'Yes' }] };
    const send = () => new Promise((res) => chrome.runtime.sendMessage({ type: 'fillup', action: 'learn' }, res));
    return Promise.all(qs.map(send));
  }, qs);
  assert.deepStrictEqual(await learn(['Tool 1', 'Tool 2']), [{ ok: true, saved: 1 }, { ok: true, saved: 1 }]);
  assert.deepStrictEqual((await t.page.evaluate(() => Vault.getProfile())).custom.map((c) => c.q).sort(), ['Favourite tool', 'Tool 1', 'Tool 2']);
  await t.page.waitForFunction(() => [...document.querySelectorAll('#s-custom input')].filter((i) => /^Tool [12]$/.test(i.value)).length === 2);
  // an edit the person is typing is never thrown away by that reload
  await first.fill('Asha2');
  await t.page.evaluate(() => { window.__changed = new Promise((res) => chrome.runtime.onMessage.addListener((m) => m.type === 'fillup-profile-changed' && res())); });
  await learn(['Tool 3']);
  await t.page.evaluate(() => window.__changed);   // the page has heard about the change
  assert.strictEqual(await first.inputValue(), 'Asha2');
  // and saving that edit keeps the answer saved from the form meanwhile, while a removal made on the page still counts
  await t.page.evaluate(() => [...document.querySelectorAll('#s-custom .row')].find((r) => r.querySelector('input').value === 'Tool 1').querySelector('button').click());
  await first.fill('Ashley');
  await t.page.waitForFunction(() => document.getElementById('saved').textContent.startsWith('Saved'));
  const kept = await t.page.evaluate(() => Vault.getProfile());
  assert.deepStrictEqual([kept.personal.firstName, kept.custom.map((c) => c.q).sort()], ['Ashley', ['Favourite tool', 'Tool 2', 'Tool 3']]);
  // a fill works without the AI permission, skips the AI quietly and never opens the AI page
  await pr.reload();
  await pr.waitForSelector('#practice-fill:not([hidden])');
  // the same message as the page's button, but this one answers once the fill and its AI pass are done
  const fillNow = () => pr.evaluate(() => new Promise((res) => chrome.runtime.sendMessage({ type: 'fillup', action: 'fill' }, res)));
  // an answer saved under a prompt by an older version is dropped at the next fill
  await t.page.evaluate(async () => { const p = await Vault.getProfile(); p.custom.push({ q: 'Select One Required', a: 'Yes' }); await Vault.saveProfile(p); });
  await fillNow();
  await pr.waitForSelector('div[data-fillup-panel]');
  assert.ok((await pr.inputValue('#fn')).length > 0, 'the practice form was filled');
  await t.page.waitForFunction(async () => !(await Vault.getProfile()).custom.some((c) => c.q === 'Select One Required'));
  assert.strictEqual(await offscreenPages(), 0, 'no AI page without the permission');
  assert.deepStrictEqual(await pr.evaluate(() => new Promise((res) => chrome.runtime.sendMessage({ type: 'fillup', action: 'draft', question: 'Why us?' }, res))),
    { ok: false, why: 'Download the AI model first: open your profile page, then the AI model section.' }, 'drafting says the model is needed');
  // with the permission but no model downloaded yet, a fill still never opens the AI page
  await pr.evaluate(() => document.body.append(Object.assign(document.createElement('button'), {
    id: 'grant', textContent: 'grant', onclick: () => chrome.permissions.request({ permissions: ['offscreen'] }) })));
  await pr.click('#grant');
  await pr.waitForFunction(() => chrome.permissions.contains({ permissions: ['offscreen'] }));
  assert.strictEqual(await sw.evaluate(async () => (await chrome.storage.local.get('fillupAiDownloaded')).fillupAiDownloaded), undefined);
  await fillNow();
  assert.strictEqual(await offscreenPages(), 0, 'no AI page before the model is downloaded');
  // the background asks the AI page through the same retry helper as the profile page
  const st = await sw.evaluate(() => askAI('status'));
  assert.deepStrictEqual([st.ok, st.downloaded], [true, false]);
  await sw.evaluate(() => chrome.offscreen.closeDocument());
  await sw.evaluate(() => chrome.permissions.remove({ permissions: ['offscreen'] }));

  // On a real site, started as a toolbar click is (which grants activeTab). The pages are served by the test.
  const pages = {
    '/shadow': `<div id="host"></div><script>
      window.__closed = host.attachShadow({ mode: 'closed' });
      window.__closed.innerHTML = '<label>Email <input id="e"></label>';</script>`,
    '/frame': '<h1>Apply</h1><iframe src="/form" style="width:600px;height:300px"></iframe>',
    '/form': '<label>Email <input id="e"></label>',
  };
  await t.ctx.route('https://jobs.test/**', (r) => r.fulfill({ contentType: 'text/html', body: pages[new URL(r.request().url()).pathname] }));
  const cdp = await t.ctx.browser().newBrowserCDPSession();
  const fillSite = async (url) => {
    const sp = await t.ctx.newPage();
    await sp.goto(url);
    const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
    await cdp.send('Extensions.triggerAction', { id: sw.url().split('/')[2], targetId: targetInfos.find((x) => x.url === url).targetId });
    await sp.waitForSelector('div[data-fillup-panel]');
    return sp;
  };
  // a field inside a closed shadow root is reached through chrome.dom
  const sp = await fillSite('https://jobs.test/shadow');
  assert.strictEqual(await sp.evaluate(() => window.__closed.getElementById('e').value), 'asha.rao@example.com');
  // a form inside a frame from the same site is filled too
  const fp = await fillSite('https://jobs.test/frame');
  assert.strictEqual(await fp.frames().find((f) => f.url().endsWith('/form')).inputValue('#e'), 'asha.rao@example.com');
  // on a page Chrome protects, the icon opens the profile instead
  await t.page.close();   // Chrome would only switch to an open profile tab
  const bp = await t.ctx.newPage();
  await bp.goto('chrome://version');
  const { targetInfos: tabs } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
  const opened = t.ctx.waitForEvent('page', (pg) => pg.url().endsWith('/options.html'));
  await cdp.send('Extensions.triggerAction', { id: sw.url().split('/')[2], targetId: tabs.find((x) => x.url.startsWith('chrome://version')).targetId });
  await opened;
  await t.ctx.close();

  t = await fresh('sample-resume.docx', 'Space');
  p = t.profile;
  assert.deepStrictEqual([p.personal.firstName, p.personal.lastName, p.personal.email, p.personal.phone], ['Jordan', 'Lee', 'jordan.lee@example.com', '(705) 555-0199']);
  assert.deepStrictEqual([p.personal.address1, p.personal.city, p.personal.province, p.personal.postalCode], ['104 Yorkshire Dr', 'Barrie', 'Ontario', 'L9J 1B4']);
  assert.deepStrictEqual(p.experience.map((e) => [e.title, e.company, e.start, e.end || '', e.description]), [['Junior Developer', 'Acme Corp', '2023-05', '', 'Wrote APIs for the billing system.\nFixed bugs.']]);
  assert.deepStrictEqual(p.education.map((e) => [e.school, e.degree, e.field]), [['University of Toronto', 'B.Sc.', 'Computer Science']]);
  assert.deepStrictEqual(p.skills, ['Python', 'JavaScript', 'Git', 'Docker']);
  assert.deepStrictEqual([t.errors, t.outside], [[], []]);
  await t.ctx.close();
  console.log('Extension resume tests passed.');
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
