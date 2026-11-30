// Offline tests: node test/run.js   (needs Playwright and Chrome installed)
const { chromium } = require('playwright');
const path = require('path');
const assert = require('assert');
const R = require('../content/rules.js');
const root = path.resolve(__dirname, '..');
let pass = 0;
const ok = (c, m) => { assert.ok(c, m); pass++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); pass++; };
// WCAG contrast ratio of two computed colours, "rgb(r, g, b)".
const contrast = (a, b) => {
  const lum = (c) => c.match(/[\d.]+/g).slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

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
const eth = (v, o) => { const m = R.matchAnswer(v, o, 'race'); return m && o[m.index] + (m.sure ? '' : '?'); };
eq(eth('Indian', ['White', 'Asian', 'Black or African American', 'American Indian or Alaska Native']), 'Asian?');
eq(eth('South Asian', ['White', 'Asian (Not Hispanic or Latino)', 'Two or More Races']), 'Asian (Not Hispanic or Latino)?');
eq(eth('South Asian', ['East Asian', 'South Asian', 'Southeast Asian']), 'South Asian');
eq(eth('Indian', ['American Indian or Alaska Native', 'White']), null);
eq(key('Country of citizenship'), 'citizenship');
eq([key('Where were you born?'), key('When were you born?')], [null, 'dateOfBirth']);
eq([key('Phone (include country code)'), key('Mobile number (with country code)'), key('Phone (including the country code)')], ['phone', 'phone', 'phone']);
eq([key('Phone country code'), key('Zip code'), key('Postal code (include country code)'), key('Phone code')], [null, 'postalCode', 'postalCode', null]);
const ch = R.aiChoices({ personal: { firstName: 'A', dateOfBirth: '2001-01-01' }, links: {}, common: { workAuth: 'Yes', gender: 'Woman' }, education: [{ school: 'MUN', start: '2020-01' }], experience: [], skills: ['SQL'], custom: [{ q: 'Do you drive?', a: 'Yes' }], extraLinks: [] });
eq(ch.map((c) => c.id), ['firstName', 'gender', 'eduSchool', 'skills', 'saved1']);
ok(/Skills: SQL/.test(R.profileText({ experience: [], education: [], skills: ['SQL'] })));
eq(R.phoneCandidates('+1 (709) 555-0100', true), ['(709) 555-0100', '7095550100', '709-555-0100']);
eq(R.phoneCandidates('709-555-0100', false)[0], '709-555-0100');
eq(opt('Master of Science', ['High School', "Bachelor's Degree", "Master's Degree"]), "Master's Degree");
eq(opt('Bachelor of Engineering', ['High School', 'Bachelors', 'Masters']), 'Bachelors');
eq(R.dateCandidates('2026-05', { type: 'text', label: 'end date', placeholder: 'MM/YYYY' })[0], '05/2026');
eq(R.dateCandidates('2026-05', { type: 'month' })[0], '2026-05');
eq(R.dateCandidates('2026-05', { type: 'select-one', label: 'graduation year' })[0], '2026');

// ---- resume reader ----
const RS = require('../lib/resume.js');
const rs = RS.parse(`ASHA RAO
St. John's, NL | +1 (709) 555-0100 | asha.rao@example.com | linkedin.com/in/asha-rao | github.com/asharao | asharao.dev
EDUCATION
Memorial University of Newfoundland | Jan 2025 – Dec 2026
Master of Science in Computer Science | GPA: 4.0
EXPERIENCE
Software Developer (Co-op) | Jan 2026 – Aug 2026
Enaimco | St. John's, NL, Canada
• Streamlined manual scripts into a one-click pipeline, cutting a long process to
under 5 minutes.
Data Analyst, Sun Life Global Solutions | Jul 2024 – Nov 2024
• Built Tableau dashboards.
TECHNICAL SKILLS
Languages: Java, Python, SQL`.split('\n')).draft;
eq([rs.personal.firstName, rs.personal.lastName, rs.personal.email, rs.personal.phone], ['Asha', 'Rao', 'asha.rao@example.com', '+1 (709) 555-0100']);
eq([rs.personal.city, rs.personal.province, rs.links.linkedin, rs.links.website], ["St. John's", 'Newfoundland and Labrador', 'https://linkedin.com/in/asha-rao', 'https://asharao.dev']);
eq(rs.education, [{ school: 'Memorial University of Newfoundland', degree: 'Master of Science', field: 'Computer Science', start: '2025-01', end: '2026-12', gpa: '4.0' }]);
eq(rs.experience.map((e) => [e.title, e.company, e.start, e.end]), [['Software Developer (Co-op)', 'Enaimco', '2026-01', '2026-08'], ['Data Analyst', 'Sun Life Global Solutions', '2024-07', '2024-11']]);
ok(rs.experience[0].description.endsWith('under 5 minutes.'), 'wrapped bullet joined'); eq(rs.skills, ['Java', 'Python', 'SQL']);

// Degree line then "School | place | GPA"; a company line over 70 characters; LinkedIn shown as "in/name".
const rs2 = RS.parse(`ASHA RAO
Ontario, Canada | asha.rao@example.com | in/asha-rao07 | github.com/asharao
WORK EXPERIENCE
Technical Team Lead (Part-Time Internship) | Sep 2026 - Dec 2026
Northwind Ethical Intelligence (early-stage startup) | St. John's, NL, Canada
• Architected a secure platform.
EDUCATION
Master's in Computer Science | Jan 2025 - Dec 2026
Memorial University of Newfoundland | St. John's, NL, Canada | GPA: 4.0 | Academic Excellence Award
Bachelor of Engineering (Honours) in Computer Science and Engineering (AI & ML) | Sep 2020 - Jun 2024
Chandigarh University | Punjab, India | CGPA: 9.01/10 | University Gold Medalist`.split('\n')).draft;
eq(rs2.links.linkedin, 'https://linkedin.com/in/asha-rao07');
const site = (l) => RS.parse(['ASHA RAO', l, 'EDUCATION']).draft.links.website;
eq([site('www.linkedin.com/in/x | github.com/y | x.com/z | yahoo.co.uk | me.example.io'), site('mylinkedin.company.ca')], ['https://me.example.io', 'https://mylinkedin.company.ca'], 'only real profile and mail sites are skipped as a website');
eq(rs2.experience.map((e) => [e.title, e.company, e.description]), [['Technical Team Lead (Part-Time Internship)', 'Northwind Ethical Intelligence (early-stage startup)', 'Architected a secure platform.']]);
eq(rs2.education.map((e) => [e.school, e.degree, e.field, e.start, e.gpa]), [
  ['Memorial University of Newfoundland', "Master's", 'Computer Science', '2025-01', '4.0'],
  ['Chandigarh University', 'Bachelor of Engineering', 'Computer Science and Engineering (AI & ML)', '2020-09', '9.01/10']]);

// ---- validation rules (Zod) ----
require('../lib/zod.js');
const S = require('../lib/schema.js');
const okv = (r, v, e) => { const x = S.check(r, v, e); return x.ok ? x.value : 'NO'; };
eq([okv('personal.firstName', 'Zoë'), okv('personal.firstName', 'R2D2'), okv('personal.firstName', '')], ['Zoë', 'NO', '']);
eq([okv('personal.email', 'A@Example.com'), okv('personal.email', 'asha@')], ['a@example.com', 'NO']);
eq([okv('personal.phone', '+1 (709) 555-0100'), okv('personal.phone', '(705) 555-0199'), okv('personal.phone', '12')], ['+1 (709) 555-0100', '(705) 555-0199', 'NO']);
eq([okv('personal.postalCode', 'a1c1a1', { country: 'Canada' }), okv('personal.postalCode', '123', { country: 'Canada' })], ['A1C 1A1', 'NO']);
eq([okv('links.linkedin', 'linkedin.com/in/asha'), okv('links.linkedin', 'https://github.com/asha'), okv('links.website', 'not a link')], ['https://linkedin.com/in/asha', 'NO', 'NO']);
eq([okv('exp.end', '2024-01', { start: '2025-01' }), okv('edu.gpa', '3.7/4.0'), okv('edu.gpa', 'good')], ['NO', '3.7/4.0', 'NO']);
const cl = S.cleanProfile({ personal: { firstName: 'A1', email: 'a@b.co' }, skills: ['SQL', 'sql'] });
eq([cl.profile.personal, cl.profile.skills, cl.dropped.length], [{ email: 'a@b.co' }, ['SQL'], 1]);

const profile = {
  personal: { firstName: 'Asha', lastName: 'Rao', email: 'asha@example.com', phone: '+1 (709) 555-0100', address1: '1 Water St', city: "St. John's", province: 'Newfoundland and Labrador', postalCode: 'A1A 1A1', country: 'Canada', dateOfBirth: '2001-04-09' },
  links: { linkedin: 'https://linkedin.com/in/asha', twitter: 'https://x.com/asha' },
  extraLinks: [{ label: 'Project', url: 'https://example.com/project' }],
  common: { workAuth: 'Yes', sponsorship: 'No', relocate: 'Yes', gender: 'Female', race: 'South Asian', veteran: 'No' },
  education: [{ school: 'Memorial University', degree: "Bachelor's", field: 'Computer Science', start: '2022-09', end: '2026-05' }],
  experience: [{ title: 'Co-op Analyst', company: 'Acme', start: '2025-01', description: 'Built reports.' }, { title: 'Tutor', company: 'Memorial University', start: '2024-01' }],
  skills: ['Python', 'SQL'], custom: [], resumes: [],
};
const resume = { name: 'asha.pdf', type: 'application/pdf', data: Buffer.from('%PDF-1.4 test').toString('base64') };

let dbg = null;
(async () => {
  const browser = await chromium.launch(Object.assign(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chromium' }, { args: ['--no-sandbox'] }));
  const requests = [];

  // ---- fill a sample form ----
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  page.on('request', (r) => { if (!r.url().startsWith('file:')) requests.push(r.url()); });
  await page.goto('file://' + path.join(root, 'practice/index.html'));
  await page.evaluate(() => { window.__msgs = []; window.chrome = { runtime: { id: 'x', sendMessage: (m, cb) => { window.__msgs.push(m); cb && cb({ ok: true, saved: 1 }); } } }; });
  for (const f of ['content/rules.js', 'content/filler.js', 'content/panel.js']) await page.addScriptTag({ path: path.join(root, f) });
  const rep = await page.evaluate(async (d) => { const r = await window.__fillup.run(d); window.__fillupPanel.show(r); return r; }, { profile, resume });
  const val = (id) => page.$eval('#' + id, (e) => (e.tagName === 'SELECT' ? e.options[e.selectedIndex].text : e.value));
  const item = (re) => rep.items.find((i) => re.test(i.label));
  eq(rep.items.filter((i) => /^Hidden behind/.test(i.detail)).map((i) => i.label), [], 'nothing on the practice form counts as hidden');
  eq(await val('fn'), 'Asha'); eq(await page.$eval('[name=lastName]', (e) => e.value), 'Rao');
  eq(await val('em'), 'asha@example.com'); eq(await val('ph'), '7095550100', 'phone reformatted after the form rejected it'); ok(/reformatted/.test(item(/Phone number/).detail));
  eq(await page.textContent('#pt'), 'Newfoundland and Labrador'); eq(await page.$eval('#pt-list', (e) => e.hidden), true);
  ok(!item(/Language|English/), 'header dropdown ignored');
  eq(await page.textContent('#eth-shown'), 'South Asian', 'widget-library dropdown picked'); eq(item(/^Ethnicity/).status, 'filled');
  eq(await page.$eval('#gen2', (e) => e.value), 'Woman', 'hidden list set'); eq(item(/Gender identity/).status, 'check');
  ok(/Ethnicity.*k-dropdown/.test(await page.evaluate(() => window.__fillup.describePage())), 'problem report lists the widget');
  ok(!/Asha|Rao|709/.test(await page.evaluate(() => window.__fillup.describePage())), 'problem report holds no typed values'); eq(await val('ci'), "St. John's");
  eq(await val('pr'), 'NL'); eq(await val('co'), 'Canada'); eq(await val('li'), 'https://linkedin.com/in/asha');
  eq(await val('pre'), 'FRIEND-2026'); eq(await val('pw'), '');
  eq(await val('tw'), 'https://x.com/asha'); eq(await val('proj'), 'https://example.com/project'); eq(await val('projd'), '', 'a question about a project is not a link field');
  eq(await val('yob'), '2001'); eq(await val('dob'), '2001-04-09');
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
  // one more job saved than the form shows: Fillup pressed the section's own "Add another job" and filled it
  eq([rep.addedEntries, await val('jt-2'), await val('jc-2')], [1, 'Tutor', 'Memorial University'], 'second job added and filled');
  ok(!rep.items.some((i) => i.kind === 'hint' && /more job/.test(i.detail)), 'no add-another hint needed');
  ok(/reformatted/.test(item(/Phone number/).detail), 'the first pass report is kept');
  eq(item(/Role Description/).long, true);
  // questions the rules did not recognise carry a flag for the AI pass, and nothing else does
  const unknownQs = rep.items.filter((i) => i.unknown).map((i) => i.label);
  eq([unknownQs.includes('Favourite programming language'), item(/without sponsorship/).unknown], [true, undefined]);
  eq(unknownQs, rep.items.filter((i) => i.detail === 'Fillup does not know this question yet').map((i) => i.label));
  eq([item(/^First Name/).cat, item(/^Phone number/).cat, item(/School or University/).cat, item(/^Job Title/).cat, item(/legally entitled/).cat, item(/^Gender$/).cat, item(/Project link/).cat, item(/Resume\/CV/).cat],
    ['About you', 'Contact and address', 'Education', 'Work experience', 'Application questions', 'Voluntary disclosures', 'Links', 'Documents']);
  await page.screenshot({ path: path.join(root, 'test/shot-form.png') });
  // a second click reports Fillup's own work again, not "already had a value"
  const rep2 = await page.evaluate((d) => window.__fillup.run(d), { profile, resume });
  eq([rep2.items.filter((i) => i.status !== 'none').length >= rep.items.filter((i) => i.status !== 'none').length - 3, rep2.already < 6], [true, true]);
  eq(rep2.items.find((i) => /^First Name/.test(i.label)).status, 'filled');
  // learn, then undo
  await page.fill('#fav', 'Python');
  eq(await page.evaluate(() => window.__fillup.collectTyped()), [{ q: 'Favourite programming language', a: 'Python' }]);
  await page.evaluate(() => window.__fillup.undo());
  eq(await val('fn'), ''); eq(await val('ge'), 'Select'); eq(await val('pre'), 'FRIEND-2026');
  eq(await page.$eval('#cv', (e) => e.files.length), 0);
  eq(await page.evaluate(() => window.__submitted), undefined);
  // an AI suggestion is filled but always marked to check
  await page.fill('#fav', '');
  const vetId = (await page.evaluate((d) => window.__fillup.run(d), { profile, resume })).items.find((i) => /Favourite/.test(i.label)).fid;
  eq(await page.evaluate((fid) => window.__fillup.fillOne(fid, 'Python', { status: 'check' }), vetId), { ok: true, shown: 'Python' });
  eq(await page.$eval('#fav', (e) => e.getAttribute('data-fillup')), 'check');
  await page.evaluate(() => window.__fillup.undo());
  // answering an empty field from the panel
  const favId = (await page.evaluate((d) => window.__fillup.run(d), { profile, resume })).items.find((i) => /Favourite/.test(i.label)).fid;
  eq(await page.evaluate((fid) => window.__fillup.fillOne(fid, 'Rust'), favId), { ok: true, shown: 'Rust' });
  eq(await val('fav'), 'Rust');
  await page.fill('#fav', '');
  // saved answer is used on the next run
  profile.custom.push({ q: 'Favourite programming language', a: 'Python' });
  await page.fill('#fav', '');
  await page.evaluate((d) => window.__fillup.run(d), { profile, resume });
  eq(await val('fav'), 'Python');
  // a job entry that already has a value still uses up job 1, so entry 2 gets job 2
  await page.setContent('<section id="experience"><h2>Work experience</h2><label>Job title <input id="t1" value="Co-op Analyst"></label><label>Company <input id="c1"></label><label>Job title <input id="t2"></label><label>Company <input id="c2"></label></section>');
  await page.evaluate((d) => window.__fillup.run(d), { profile, resume });
  eq([await val('c1'), await val('t2'), await val('c2')], ['Acme', 'Tutor', 'Memorial University']);
  // "include country code" in the phone label keeps the +1; only a separate code field drops it
  await page.setContent('<label>Phone (include country code) <input id="p1" type="tel"></label>');
  await page.evaluate((d) => window.__fillup.run(d), { profile, resume });
  eq(await val('p1'), '+1 (709) 555-0100');
  await page.setContent('<label>Country code <select id="cc"><option></option><option>+1</option></select></label><label>Phone <input id="p2"></label>');
  await page.evaluate((d) => window.__fillup.run(d), { profile, resume });
  eq(await val('p2'), '(709) 555-0100');
  // a dropdown that opens on mousedown, as react-select and MUI do
  await page.setContent(`<span id="gl">Gender</span><div id="g" role="combobox" aria-haspopup="listbox" aria-labelledby="gl" tabindex="0">Select...</div>
    <ul role="listbox" id="gx" hidden><li role="option">Male</li><li role="option">Female</li></ul>
    <script>const g = document.getElementById('g'), x = document.getElementById('gx');
      g.addEventListener('mousedown', () => { x.hidden = false; });
      x.addEventListener('click', (e) => { g.textContent = e.target.textContent; x.hidden = true; });</script>`);
  await page.evaluate((d) => window.__fillup.run(d), { profile, resume });
  eq(await page.textContent('#g'), 'Female');
  // with no link between a dropdown and its list, only a list that opened counts, not one already on screen
  await page.setContent(`<ul role="listbox"><li role="option" onclick="window.__wrong = 1">Female</li></ul>
    <span id="gl">Gender</span><div id="gd" role="combobox" aria-labelledby="gl" tabindex="0" onclick="gdx.hidden = false">Select...</div>
    <ul role="listbox" id="gdx" hidden onclick="gd.textContent = event.target.textContent; gdx.hidden = true"><li role="option">Male</li><li role="option">Female</li></ul>`);
  await page.evaluate((d) => window.__fillup.run(d), { profile, resume });
  eq([await page.textContent('#gd'), await page.evaluate(() => window.__wrong)], ['Female', undefined]);
  // a search box that lists matches as you type: the matching item is picked, not just typed
  await page.setContent(`<label for="cy">City</label><input id="cy" role="combobox" aria-controls="cyl" aria-autocomplete="list">
    <ul role="listbox" id="cyl" hidden></ul>
    <script>const c = document.getElementById('cy'), l = document.getElementById('cyl');
      c.addEventListener('input', () => {
        l.replaceChildren(...["St. John's, NL", 'Toronto, ON'].filter((t) => t.toLowerCase().startsWith(c.value.toLowerCase().slice(0, 3)))
          .map((t) => Object.assign(document.createElement('li'), { textContent: t })));
        l.querySelectorAll('li').forEach((li) => li.setAttribute('role', 'option'));
        l.hidden = !c.value;
      });
      l.addEventListener('click', (e) => { c.value = e.target.textContent; l.hidden = true; });</script>`);
  const cyRep = await page.evaluate((d) => window.__fillup.run(d), { profile, resume });
  eq([await val('cy'), cyRep.items[0].detail], ["St. John's, NL", "St. John's, NL"]);
  // a search box whose list never opens keeps what was typed: Escape would clear it, as react-select does
  await page.setContent(`<label for="cy">City</label><input id="cy" role="combobox" aria-autocomplete="list" onkeydown="if (event.key === 'Escape') this.value = ''">`);
  await page.evaluate((d) => window.__fillup.run(d), { profile, resume });
  eq(await val('cy'), "St. John's");
  // ---- Workday ----
  // Its dropdowns are buttons named "Select One Required", with the question in a
  // label nobody links to them; its search-and-pick boxes are "Search" inputs that
  // turn choices into chips. A header search bar must still be left alone.
  const wd = JSON.parse(JSON.stringify(profile));
  Object.assign(wd.common, { workAuth: 'Yes', race: 'South Asian', disability: 'No', orientation: 'Heterosexual / straight', gender: 'Female' });
  await page.setContent(`<style>.hid{position:absolute;opacity:0;width:1px;height:1px}[hidden]{display:none}</style>
    <header><input id="site" placeholder="Search" aria-label="Search jobs"></header>
    <div data-automation-id="formField-q1"><label><div data-automation-id="richText"><p>Are you legally entitled to work in Canada?</p></div><abbr>*</abbr></label>
      <div><button type="button" id="q1" aria-haspopup="listbox" aria-label="Select One Required" onclick="q1x.hidden = false">Select One</button><input class="hid" tabindex="-1" aria-hidden="true"></div></div>
    <ul role="listbox" id="q1x" hidden onclick="q1.textContent = event.target.textContent; q1.setAttribute('aria-label', event.target.textContent + ' Required'); q1x.hidden = true"><li role="option">Yes</li><li role="option">No</li></ul>
    <div data-automation-id="formField-q2"><label><p>Do you currently or have you previously held an insurance license?</p></label>
      <div><button type="button" id="q2" aria-haspopup="listbox" aria-label="Select One Required" onclick="q2x.hidden = false">Select One</button><input class="hid" tabindex="-1" aria-hidden="true"></div></div>
    <ul role="listbox" id="q2x" hidden><li role="option">Yes</li><li role="option">No</li></ul>
    ${[['eth', 'Ethnicity', ['Black', 'East Asian', 'White', 'South Asian including origins or ancestry from India, Bangladesh, Pakistan, Sri Lanka or another country/region (Canada)'], ''],
      ['dis', 'Disability', ['Yes (Canada)', 'No (Canada)'], 'No (Canada)'],
      ['ori', 'Sexual Orientation &amp; Gender Identity', ['Asexual', 'Bisexual', 'Gay', 'Heterosexual', 'Lesbian', 'I prefer not to answer'], ''],
      ['skl', 'Type to Add Skills', ['Java', 'JavaScript', 'Python (Programming Language)', 'PySpark', 'SQL', 'MySQL'], '']].map(([id, lab, opts, chip]) => `
    <div data-automation-id="formField-${id}"><label for="${id}">${lab}</label>
      <div data-automation-id="multiSelectContainer"><div data-automation-id="multiselectInputContainer">
        <ul id="${id}c" role="listbox" data-automation-id="selectedItemList">${chip ? `<li><div role="option" data-automation-id="selectedItem" aria-label="${chip}"><p data-automation-id="promptOption">${chip}</p><span>×</span></div></li>` : ''}</ul>
        <input id="${id}" type="text" data-uxi-widget-type="selectinput" data-automation-id="searchBox" placeholder="Search" autocomplete="off" data-opts='${JSON.stringify(opts)}'>
        <span data-automation-id="promptIcon">☰</span></div></div></div>`).join('')}
    <div id="pop" role="listbox" data-automation-id="activeListContainer" hidden></div>
    <script>
      // Like Workday: options are role="option" rows with the text in a promptOption inside
      // (chips are role="option" too); the list first shows a few choices; Enter asks the
      // "server", which answers after a moment or says "No Items."; Escape doesn't close the
      // list, a click elsewhere does; a click on the text picks it.
      let cur = null;
      const show = (list) => { pop.replaceChildren(...(list.length ? list.map((t) => { const o = document.createElement('div'); o.setAttribute('role', 'option');
        o.innerHTML = '<div data-automation-id="promptLeafNode" tabindex="-1"><input type="radio" tabindex="-1"><div data-automation-id="promptOption"></div></div>';
        o.querySelector('[data-automation-id=promptOption]').textContent = t; return o; }) : [Object.assign(document.createElement('p'), { textContent: 'No Items.' })])); pop.hidden = false; };
      document.querySelectorAll('[data-uxi-widget-type]').forEach((inp) => {
        inp.addEventListener('click', () => { cur = inp; show(JSON.parse(inp.dataset.opts).slice(0, 3)); });
        // Like Workday, the search uses what was typed key by key, not a value set all at once.
        inp.addEventListener('input', () => { if (!inp.value) inp.dataset.typed = ''; });
        inp.addEventListener('keydown', (e) => { if (e.key.length === 1) inp.dataset.typed = (inp.dataset.typed || '') + e.key; });
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { cur = inp; pop.replaceChildren(); const q = (inp.dataset.typed || '').toLowerCase(); inp.dataset.typed = '';
          setTimeout(() => show(JSON.parse(inp.dataset.opts).filter((t) => t.toLowerCase().includes(q))), 600); } });
      });
      document.addEventListener('mousedown', (e) => { if (!pop.contains(e.target) && !e.target.closest('[data-uxi-widget-type]')) pop.hidden = true; });
      pop.addEventListener('click', (e) => { const p = e.target.closest('[data-automation-id=promptOption]'); if (!p) return; const t = p.textContent;
        document.getElementById(cur.id + 'c').insertAdjacentHTML('beforeend', '<li><div role="option" data-automation-id="selectedItem"></div></li>');
        const chip = document.getElementById(cur.id + 'c').lastElementChild.firstElementChild; chip.setAttribute('aria-label', t); chip.textContent = t; });
    </script>`);
  const wdRep = await page.evaluate(async (d) => { const r = await window.__fillup.run(d); window.__fillupPanel.show(r); return r; }, { profile: wd, resume });
  const wdItem = (re) => wdRep.items.find((i) => re.test(i.label));
  const chipsIn = (id) => page.$$eval('#' + id + 'c [data-automation-id=selectedItem]', (cs) => cs.map((c) => c.getAttribute('aria-label')));
  eq(wdRep.items.filter((i) => /Select One|Search/i.test(i.label)).map((i) => i.label), [], 'no field is named after its prompt');
  eq(await page.textContent('#q1'), 'Yes', 'work authorization filled from the profile');
  eq([wdItem(/insurance license/).status, !!wdItem(/insurance license/).noRemember], ['none', false], 'unknown question listed with its real wording');
  ok(/South Asian including/.test((await chipsIn('eth')).join()), 'ethnicity picked after searching');
  eq(wdItem(/^Ethnicity/).status, 'check', 'a near match on ethnicity is marked to check');
  eq(await chipsIn('dis'), ['No (Canada)'], 'an existing chip is left alone');
  ok(!wdItem(/^Disability/), 'an existing chip counts as already filled');
  eq(await chipsIn('ori'), ['Heterosexual'], 'orientation picked');
  eq(wdItem(/Orientation/).status, 'check', 'orientation is always to check');
  eq((await chipsIn('skl')).sort(), ['Python (Programming Language)', 'SQL'], 'one chip per saved skill');
  eq(wdItem(/Skills/).detail, 'Added 2 of 2 skills: Python (Programming Language), SQL');
  eq(R.norm('Bachelor’s Degree'), "bachelor's degree", 'curly apostrophes count as straight ones');
  eq(opt('Bachelor of Engineering', ['High School', 'Bachelor’s Degree', 'Master’s Degree']), 'Bachelor’s Degree');
  eq(await page.isHidden('#pop'), true, 'the list is closed afterwards');
  eq(await page.inputValue('#site'), '', 'the header search bar is left alone');
  ok(!wdRep.items.some((i) => /Search jobs/.test(i.label)), 'and not listed');
  // Workday's sections start empty behind an "Add" button: Fillup presses it for each saved job,
  // fills the new fields, and never presses a button that would send a form or follow a link
  await page.setContent(`<div><h3 id="wxh">Work Experience</h3></div><div role="group" aria-labelledby="wxh" id="wx"><div><button type="button" id="wxadd">Add</button></div></div>
    <div><h3>Education</h3><form onsubmit="window.__sent = 1; return false"><button id="edadd">Add</button></form></div>
    <div><h3>Experience abroad</h3><a href="#nowhere" id="lgadd" onclick="window.__followed = 1">Add</a></div>
    <script>let n = 0; wxadd.addEventListener('click', () => { n++;
      wxadd.insertAdjacentHTML('beforebegin', '<label for="jt' + n + '">Job Title</label><input id="jt' + n + '"><label for="co' + n + '">Company</label><input id="co' + n + '">');
      wxadd.textContent = 'Add Another'; });</script>`);
  const secRep = await page.evaluate(async (d) => window.__fillup.run(d), { profile: wd, resume });
  eq([secRep.addedEntries, await page.inputValue('#jt1'), await page.inputValue('#jt2'), await page.inputValue('#co2')], [2, 'Co-op Analyst', 'Tutor', 'Memorial University'], 'both jobs added and filled');
  eq([await page.evaluate(() => window.__sent), await page.evaluate(() => window.__followed)], [undefined, undefined], 'no form sent, no link followed');
  // Workday's job entry: month and year boxes that only take typed keys, a saved answer
  // that must not beat the job's own description, and two fills at once adding entries once
  const wd2 = JSON.parse(JSON.stringify(wd));
  wd2.custom = [{ q: 'Role Description', a: 'Yes' }];
  await page.setContent(`<div><h3 id="wxh">Work Experience</h3></div><div role="group" aria-labelledby="wxh"><div><button type="button" id="wxadd">Add</button></div></div>
    <script>var wn = 0; wxadd.addEventListener('click', () => { wn++;
      const seg = (id, lab) => '<input id="' + id + '" role="spinbutton" aria-label="' + lab + '" data-automation-id="dateSection' + lab + '-input">';
      wxadd.insertAdjacentHTML('beforebegin', '<div role="group" aria-labelledby="wxh"><label for="jt' + wn + '">Job Title</label><input id="jt' + wn + '">'
        + '<label for="rd' + wn + '">Role Description</label><textarea id="rd' + wn + '"></textarea>'
        + '<div id="from' + wn + '">' + seg('workExperience-' + wn + '--startDate-dateSectionMonth-input', 'Month') + seg('workExperience-' + wn + '--startDate-dateSectionYear-input', 'Year') + '</div></div>');
      wxadd.textContent = 'Add Another'; });
      // like Workday, the date boxes ignore a value set all at once: only typed digits count
      document.addEventListener('keydown', (e) => { const t = e.target; if (t.getAttribute && t.getAttribute('role') === 'spinbutton' && /^[0-9]$/.test(e.key)) t.dataset.typed = (t.dataset.typed || '') + e.key; }, true);
    </script>`);
  const [twoA, twoB] = await page.evaluate((d) => Promise.all([window.__fillup.run(d), window.__fillup.run(d)]), { profile: wd2, resume });
  eq([twoA.addedEntries, twoB.addedEntries, await page.$$eval('[id^=jt]', (e) => e.length)], [2, 2, 2], 'two fills at once add the entries once');
  eq(await page.inputValue('#rd1'), 'Built reports.', "the job's own description, not a saved answer");
  eq(await page.$eval('[id="workExperience-1--startDate-dateSectionMonth-input"]', (e) => e.dataset.typed), '01', 'month typed key by key');
  eq(await page.$eval('[id="workExperience-1--startDate-dateSectionYear-input"]', (e) => e.dataset.typed), '2025', 'year typed key by key, from the same job');
  eq(await page.$eval('[id="workExperience-2--startDate-dateSectionYear-input"]', (e) => e.dataset.typed), '2024', "job 2's year");
  // What TD's live Workday page does, checked there: a search with exactly one match is picked
  // on Enter (the list closes and a chip appears); an empty list shows a "No Items." row; the
  // month and year boxes are near-zero inputs inside the drawn "MM" / "YYYY" pieces; the real
  // "I currently work here" checkbox is invisible (opacity 0); a long list scrolls, so "Masters"
  // is out of its view
  await page.setContent(`<div><h3 id="wh">Work Experience</h3></div><div role="group" aria-labelledby="wh">
      <label for="cw">I currently work here</label><div style="position:relative;width:24px;height:24px;border:1px solid #333"><input type="checkbox" id="cw" style="position:absolute;inset:0;opacity:0;margin:0"></div>
      <div id="sd"><div id="workExperience-1--startDate-dateSectionMonth" tabindex="-1" style="display:inline-block;padding:4px">MM<input id="workExperience-1--startDate-dateSectionMonth-input" role="spinbutton" aria-label="Month" style="width:0.1px;height:0.2px;border:0;padding:0"></div>
        <div id="workExperience-1--startDate-dateSectionYear" tabindex="-1" style="display:inline-block;padding:4px">YYYY<input id="workExperience-1--startDate-dateSectionYear-input" role="spinbutton" aria-label="Year" style="width:0.1px;height:0.2px;border:0;padding:0"></div></div>
      <div id="ed"><div id="workExperience-1--endDate-dateSectionMonth" tabindex="-1" style="display:inline-block;padding:4px">MM<input id="workExperience-1--endDate-dateSectionMonth-input" role="spinbutton" aria-label="Month" style="width:0.1px;height:0.2px;border:0;padding:0"></div></div></div>
    <div><h3 id="eh">Education</h3></div><div role="group" aria-labelledby="eh">
      <label for="sc">School or University</label><div data-automation-id="multiselectInputContainer"><ul data-automation-id="selectedItemList" role="listbox" id="scc"></ul>
        <input id="sc" data-uxi-widget-type="selectinput" placeholder="Search"><span data-automation-id="promptIcon">☰</span></div>
      <div><label id="dgl">Degree</label><button type="button" id="dg" aria-haspopup="listbox" aria-label="Degree Select One Required">Select One</button></div></div>
    <div id="dgx" role="listbox" hidden style="height:64px;overflow:auto"></div>
    <div id="scpop" data-automation-id="activeListContainer" role="listbox" hidden></div>
    <script>
      sc.addEventListener('click', () => { scpop.innerHTML = '<div role="option">No Items.</div>'; scpop.hidden = false; });
      let typed = ''; sc.addEventListener('keydown', (e) => { if (e.key.length === 1) typed += e.key;
        if (e.key === 'Enter') { const q = typed.toLowerCase(); typed = ''; setTimeout(() => {
          if (q === 'chandigarh university') { scc.innerHTML = '<li><div role="option" data-automation-id="selectedItem" aria-label="Chandigarh University">Chandigarh University</div></li>'; scpop.hidden = true; sc.value = ''; }
        }, 400); } });
      dg.addEventListener('click', () => { dg.setAttribute('aria-controls', 'dgx'); dgx.innerHTML = ['Select One', 'Bachelors', 'Masters', 'Doctorate'].map((t) => '<div role="option" style="height:32px">' + t + '</div>').join(''); dgx.hidden = false; });
      dgx.addEventListener('click', (e) => { const o = e.target.closest('[role=option]'); if (o) { dg.textContent = o.textContent; dgx.hidden = true; } });
      document.addEventListener('keydown', (e) => { const t = e.target; if (t.getAttribute && t.getAttribute('role') === 'spinbutton' && /^[0-9]$/.test(e.key)) t.dataset.typed = (t.dataset.typed || '') + e.key; }, true);
    </script>`);
  const live = JSON.parse(JSON.stringify(wd));
  live.experience = [{ title: 'Lead', company: 'GNOSIS', start: '2026-09', end: '' }];
  live.education = [{ school: 'Chandigarh University', degree: 'Bachelor of Engineering' }];
  const liveRep = await page.evaluate(async (d) => window.__fillup.run(d), { profile: live, resume });
  eq(await page.$eval('#cw', (e) => e.checked), true, 'I currently work here ticked for a job with no end date');
  eq(await page.$eval('[id="workExperience-1--startDate-dateSectionMonth-input"]', (e) => e.dataset.typed), '09', 'tiny month box typed');
  eq(await page.$eval('[id="workExperience-1--startDate-dateSectionYear-input"]', (e) => e.dataset.typed), '2026', 'tiny year box typed');
  ok(!liveRep.items.some((i) => /end date/.test(i.detail)), 'a current job has no end date to report');
  eq(await page.$$eval('#scc [data-automation-id=selectedItem]', (c) => c.map((x) => x.getAttribute('aria-label'))), ['Chandigarh University'], 'a school Workday picked on Enter');
  eq(liveRep.items.find((i) => /School/.test(i.label)).status, 'filled');
  eq(await page.textContent('#dg'), 'Bachelors', 'a choice scrolled out of the list view');
  // schools: "Memorial University of Newfoundland" is never "Florida Memorial University"
  const org = (v, o) => { const m = R.matchAnswer(v, o, 'eduSchool'); return m && o[m.index]; };
  eq([org('Memorial University of Newfoundland', ['Florida Memorial University', 'Memorial University of Newfoundland']),
    org('Memorial University of Newfoundland', ['Florida Memorial University'])], ['Memorial University of Newfoundland', null]);
  // a field with no readable question can't be remembered; one with real wording can
  await page.setContent(`<div><button type="button" id="nq" aria-haspopup="listbox" aria-label="Select One Required" onclick="nqx.hidden = false">Select One</button></div>
    <ul role="listbox" id="nqx" hidden><li role="option">Yes</li></ul>`);
  const nqRep = await page.evaluate(async (d) => { const r = await window.__fillup.run(d); window.__fillupPanel.show(r); return r; }, { profile: wd, resume });
  ok(nqRep.items.every((i) => i.noRemember), 'a wordless field has no Remember');
  eq(['Select One Required', 'select one', '-- Select --', 'Choose…', 'Search', '(unlabelled field)', 'Are you legally entitled to work in Canada?', 'Ethnicity'].map(R.isPlaceholderLabel),
    [true, true, true, true, true, true, false, false]);
  // fields inside an open shadow root are filled; a page without chrome.dom cannot reach closed ones
  await page.setContent(`<div id="sho"></div><div id="shc"></div>
    <script>sho.attachShadow({ mode: 'open' }).innerHTML = '<label>Email <input id="se"></label>';
      window.__closed = shc.attachShadow({ mode: 'closed' }); window.__closed.innerHTML = '<label>Email <input id="ce"></label>';</script>`);
  await page.evaluate((d) => window.__fillup.run(d), { profile, resume });
  eq(await page.evaluate(() => [sho.shadowRoot.getElementById('se').value, window.__closed.getElementById('ce').value]), ['asha@example.com', '']);
  // a long form of unlabelled radio groups still fills quickly (this took about 7 s before)
  await page.setContent('<form>' + Array.from({ length: 1000 }, (_, i) => `<div><div><label><input type="radio" name="q${i}" value="Yes">Yes</label><label><input type="radio" name="q${i}" value="No">No</label></div></div>`).join('') + '</form>');
  // count the work, not the time, so a busy machine cannot fail it: each label candidate checked is one call
  const checks = await page.evaluate(async (d) => {
    const cdp = Node.prototype.compareDocumentPosition;
    let n = 0;
    Node.prototype.compareDocumentPosition = function (o) { n++; return cdp.call(this, o); };
    try { await window.__fillup.run(d); } finally { Node.prototype.compareDocumentPosition = cdp; }
    return n;
  }, { profile, resume });
  ok(checks < 100000, `1000 radio groups checked ${checks} label candidates`);

  // the test application's "Add another" buttons add an empty entry, and a fill puts the next saved one in it
  const ap = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  await ap.goto('file://' + path.join(root, 'practice/index.html'));
  await ap.click('#addjob'); await ap.click('#addschool');
  for (const f of ['content/rules.js', 'content/filler.js']) await ap.addScriptTag({ path: path.join(root, f) });
  const two = Object.assign({}, profile, { education: profile.education.concat({ school: 'Ryerson University', degree: "Master's", field: 'Data Science', start: '2026-09' }) });
  await ap.evaluate(async (d) => window.__fillup.run(d), { profile: two, resume });
  const av = (id) => ap.$eval('#' + id, (e) => (e.tagName === 'SELECT' ? e.options[e.selectedIndex].text : e.value));
  eq([await av('jt-2'), await av('jc-2'), await av('s1-2'), await av('d1-2')], ['Tutor', 'Memorial University', 'Ryerson University', "Master's Degree"], 'second job and school filled');
  await ap.close();

  // a form in a frame from another site: the panel links to it
  const fp = await browser.newPage();
  await fp.route('https://jobs.example.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<label>Email <input></label>' }));
  await fp.setContent('<h1>Apply</h1><iframe src="https://jobs.example.com/apply?id=7" style="width:700px;height:500px"></iframe>');
  for (const f of ['content/rules.js', 'content/filler.js', 'content/panel.js']) await fp.addScriptTag({ path: path.join(root, f) });
  const inFrame = await fp.evaluate(async (d) => {
    const r = await window.__fillup.run(d);
    const a0 = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function (o) { return (window.__shadow = a0.call(this, o)); };   // to read the closed panel
    window.__fillupPanel.show(r);
    const a = window.__shadow.querySelector('.next a');
    const sh = window.__shadow;
    return [r.frame, sh.querySelector('.lead').textContent, a.textContent, a.href, a.target, a.rel,
      sh.querySelector('.tabs').getClientRects().length, sh.querySelector('.act').disabled];
  }, { profile, resume });
  eq(inFrame, ['https://jobs.example.com/apply?id=7', 'The form is in a frame from https://jobs.example.com', 'Open the form directly',
    'https://jobs.example.com/apply?id=7', '_blank', 'noopener noreferrer', 0, true], 'with nothing filled, no empty tabs and no Undo');
  await fp.close();

  // the panel works from the keyboard: it takes focus, tabs move with the arrows, focus survives a redraw, Escape closes it
  const kp = await browser.newPage();
  await kp.setContent('<button id="before">Apply</button>');
  await kp.addScriptTag({ path: path.join(root, 'content/panel.js') });
  await kp.evaluate(() => {
    window.chrome = { runtime: { id: 'x', sendMessage: (m, cb) => cb && cb({ ok: true }) } };
    document.getElementById('before').focus();
    const a0 = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function (o) { return (window.__shadow = a0.call(this, o)); };
    const it = (fid, status, label) => ({ fid, frameId: 0, status, label, detail: 'x', cat: 'About you' });
    window.__fillupPanel.show({ items: [it(1, 'check', 'Email'), it(2, 'check', 'Phone'), it(3, 'none', 'Salary'), it(4, 'filled', 'Name')], already: 0 });
  });
  const focused = () => kp.evaluate(() => { const a = window.__shadow.activeElement; return a ? a.className + (a.id ? '#' + a.id : '') : null; });
  eq(await focused(), 'lead', 'the panel takes focus when it opens');
  await kp.evaluate(() => window.__shadow.getElementById('tab-check').focus());
  await kp.keyboard.press('ArrowRight');
  eq(await focused(), 'tab#tab-none');
  eq(await kp.evaluate(() => [...window.__shadow.querySelectorAll('[role=tab]')].map((t) => [t.getAttribute('aria-selected'), t.tabIndex, t.getAttribute('aria-controls')])),
    [['false', -1, 'pane'], ['true', 0, 'pane'], ['false', -1, 'pane']]);
  await kp.keyboard.press('ArrowLeft');
  await kp.keyboard.press('Tab');
  await kp.keyboard.press('Tab');
  eq(await focused(), 'ok', 'Tab goes from the tabs into the list');
  eq(await kp.evaluate(() => { const c = getComputedStyle(window.__shadow.activeElement); return [c.outlineStyle, c.outlineWidth, c.outlineColor]; }),
    ['solid', '2px', 'rgb(31, 55, 166)'], 'a clear focus ring in ink');
  await kp.keyboard.press('Enter');
  eq(await kp.evaluate(() => window.__shadow.activeElement.dataset.k), 'ok:0:2', 'after "Right", focus moves to the next row\'s "Right", not off the panel');
  eq(await kp.evaluate(() => window.__shadow.getElementById('tab-check').textContent), '1to check');
  await kp.keyboard.press('Escape');
  eq(await kp.evaluate(() => [!!document.querySelector('div[data-fillup-panel]'), document.activeElement.id]), [false, 'before'], 'Escape closes it and focus goes back');
  // the meter, swatches and "Right" meet AA contrast in both themes
  for (const theme of ['light', 'dark']) {
    const c = await kp.evaluate((theme) => {
      const it = (fid, status) => ({ fid, frameId: 0, status, label: 'Q', detail: 'x' });
      window.__fillupPanel.show({ items: [it(1, 'check'), it(2, 'none'), it(3, 'filled')], already: 0, theme });
      const sh = window.__shadow, bg = (e) => getComputedStyle(e).backgroundColor;
      return { box: bg(sh.querySelector('.box')), track: bg(sh.querySelector('.meter')), tint: bg(sh.querySelector('.tabs')),
        parts: [...sh.querySelectorAll('.meter i, .sw')].map(bg).filter((x) => x !== 'rgba(0, 0, 0, 0)'), ok: getComputedStyle(sh.querySelector('.ok')).color };
    }, theme);
    for (const p of c.parts) ok(Math.min(contrast(p, c.box), contrast(p, c.track), contrast(p, c.tint)) >= 3, `${theme}: ${p} has 3:1 against the panel`);
    ok(contrast(c.ok, c.box) >= 4.5, `${theme}: "Right" text has 4.5:1`);
  }
  // a footer button's tip is its tooltip, and the buttons fit on one line
  eq(await kp.evaluate(() => new Set([...window.__shadow.querySelectorAll('footer .act')].map((b) => b.getBoundingClientRect().top)).size), 1, 'the footer buttons fit on one line');
  // even with a much wider font (Linux and Windows fall back to wider ones), nothing wraps or spills out
  eq(await kp.evaluate(() => {
    const f = window.__shadow.querySelector('footer'); f.style.fontFamily = 'monospace'; f.style.letterSpacing = '1px';
    const r = [new Set([...f.querySelectorAll('.act')].map((b) => b.getBoundingClientRect().top)).size, f.scrollWidth <= f.clientWidth];
    f.style.fontFamily = f.style.letterSpacing = ''; return r;
  }), [1, true], 'the footer holds with a wide font');
  ok(await kp.evaluate(() => window.__shadow.querySelector('.act').title.length > 10), 'the tip is the button\'s title');
  await kp.close();

  // ---- vault and profile page ----
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 } });
  const mockChrome = () => {
    const area = (store) => {
      const get = () => JSON.parse(store.getItem('s') || '{}');
      return {
        get: async (k) => ({ [k]: get()[k] }),
        set: async (o) => store.setItem('s', JSON.stringify(Object.assign(get(), o))),
        remove: async (k) => { const s = get(); [].concat(k).forEach((x) => delete s[x]); store.setItem('s', JSON.stringify(s)); },
      };
    };
    const keyed = (name) => ({ getItem: () => localStorage.getItem(name), setItem: (k, v) => localStorage.setItem(name, v), clear: () => localStorage.removeItem(name) });
    window.chrome = { storage: { session: area(keyed('mock-session')), local: area(keyed('mock-local')) } };
  };
  await ctx.addInitScript(mockChrome);
  const op = await ctx.newPage();
  dbg = op;
  op.on('request', (r) => { if (!r.url().startsWith('file:')) requests.push(r.url()); });
  op.on('pageerror', (e) => { throw e; });
  await op.goto('file://' + path.join(root, 'options.html'));
  await op.waitForSelector('#gate:not([hidden])');
  eq(await op.textContent('#gate-title'), 'Welcome to Fillup');
  await op.fill('#pass1', 'correct horse'); await op.fill('#pass2', 'different one'); await op.click('#gate-go');
  ok((await op.textContent('#gate-error')).includes('do not match'));
  await op.fill('#pass2', 'correct horse'); await op.click('#gate-go');
  await op.waitForSelector('#start:not([hidden])');   // a new, empty profile offers the resume start
  eq(await op.evaluate(() => document.getElementById(document.getElementById('stay').getAttribute('aria-describedby')).textContent.includes('Anyone who can use this computer')), true, 'the risk of staying unlocked is shown and tied to the box');
  eq(await op.getAttribute('#start-msg', 'class'), 'hint');
  await op.setInputFiles('#start-file', { name: 'cv.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('not a docx') });
  await op.waitForFunction(() => document.getElementById('start-msg').className === 'error');
  ok((await op.textContent('#start-msg')).length > 5, 'a resume that cannot be read shows an error');
  await op.click('#start-manual');
  await op.waitForSelector('#app:not([hidden])');
  // a field's underline stands out from the sheet (3:1) in both themes
  const still = await op.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });   // colours settle at once
  for (const theme of ['light', 'dark']) {
    const [line, sheet] = await op.evaluate(async (t) => {
      await FillupTheme.set(t);
      const i = document.querySelector('#sections input[type=text]');
      return [getComputedStyle(i).borderBottomColor, getComputedStyle(i.closest('section')).backgroundColor];
    }, theme);
    ok(contrast(line, sheet) >= 3, `${theme}: field underline ${line} on ${sheet}`);
  }
  await op.evaluate(() => FillupTheme.set('system'));
  await still.evaluate((e) => e.remove());
  const first = op.locator('section', { hasText: 'Personal details' }).locator('input').first();
  await first.fill('Asha');
  await op.locator('section', { hasText: 'Common questions' }).locator('select').first().selectOption('Yes');
  await op.locator('#s-resumes input[type=file]').nth(1).setInputFiles({ name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF test') });
  await op.waitForFunction(() => document.getElementById('saved').textContent.startsWith('Saved'));
  ok((await op.textContent('#sections')).includes('cv.pdf'));
  await op.locator('#s-resumes input[type=file]').nth(1).setInputFiles({ name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(10 * 1048576 + 1) });
  ok((await op.textContent('#s-resumes p[role=status]')).includes('over 10 MB'), 'a file too big is refused in the page, not with alert()');
  ok(!(await op.getAttribute('#save', 'class')), 'Save is a secondary button: the page saves by itself');
  const raw = await op.evaluate(() => new Promise((res) => { const r = indexedDB.open('fillup'); r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').getAll(); g.onsuccess = () => res(JSON.stringify(g.result)); }; }));
  ok(!raw.includes('Asha') && !raw.includes('cv.pdf'), 'stored data must be encrypted');
  await op.reload(); await op.waitForSelector('#app:not([hidden])');
  eq(await first.inputValue(), 'Asha');
  // a wrong-looking value is flagged and not saved; the last good value stays
  await first.fill('R2D2');
  await first.blur();
  ok((await op.locator('#s-personal .field-error').first().textContent()).includes('letters only'), 'name error shown');
  await op.waitForFunction(() => document.getElementById('saved').textContent.includes('marked in red'));
  eq((await op.evaluate(() => Vault.getProfile())).personal.firstName, 'Asha');
  // a stored profile missing whole sections still opens: getProfile fills in the blanks
  const full = await op.evaluate(async () => { const p = await Vault.getProfile(); await Vault.saveProfile({ started: true, personal: p.personal }); return p; });
  await op.reload(); await op.waitForSelector('#app:not([hidden])');
  eq(await first.inputValue(), 'Asha');
  await op.evaluate((p) => Vault.saveProfile(p), full);
  await op.reload(); await op.waitForSelector('#app:not([hidden])');
  await first.fill('Asha');
  await first.blur();
  await op.waitForFunction(() => /^Saved \d/.test(document.getElementById('saved').textContent));
  await op.screenshot({ path: path.join(root, 'test/shot-options.png') });
  await op.click('#lock'); await op.waitForSelector('#gate:not([hidden])');
  eq(await op.textContent('#gate-title'), 'Unlock Fillup');
  eq(await op.isHidden('#pass-hint'), true, 'no empty strength-hint gap when unlocking');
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
    // a wrong passphrase or a changed record leaves the current vault as it is
    const wrong = await Vault.importBackup(backup, 'not the one').catch((e) => e.message);
    const tampered = JSON.parse(JSON.stringify(backup));
    const ct = tampered.records.profile.ct;
    tampered.records.profile.ct = (ct[0] === 'A' ? 'B' : 'A') + ct.slice(1);
    const bad = await Vault.importBackup(tampered, 'correct horse').catch((e) => e.message);
    const untouched = (await Vault.status()).unlocked && (await Vault.getProfile()).personal.firstName;
    await Vault.importBackup(backup, 'correct horse');
    const oldWorks = await Vault.unlock('correct horse');
    const p = await Vault.getProfile();
    return { changed, after, resName: res.name, wrong, bad, untouched, oldWorks, restored: p.personal.firstName, resume: (await Vault.getResume(p.defaultResumeId)).name };
  });
  eq(round, { changed: true, after: 'Asha', resName: 'cv.pdf', wrong: 'That passphrase does not open this backup.',
    bad: 'This backup is damaged or has been changed.', untouched: 'Asha', oldWorks: true, restored: 'Asha', resume: 'cv.pdf' });
  // a restored profile keeps only the details Fillup knows: unknown keys and malformed resume entries are dropped
  eq(await op.evaluate(async () => {
    const p = await Vault.getProfile();
    await Vault.saveProfile(Object.assign({}, p, { evil: 1, resumes: [...p.resumes, { id: 5, name: 'bad' }, 'x'] }));
    const b = await Vault.exportBackup();
    await Vault.importBackup(b, 'correct horse');
    await Vault.unlock('correct horse');
    const q = await Vault.getProfile();
    return ['evil' in q, q.resumes, q.defaultResumeId === p.defaultResumeId, q.started];
  }), [false, [{ id: (await op.evaluate(async () => (await Vault.getProfile()).defaultResumeId)), name: 'cv.pdf', size: 9 }], true, true]);
  // "don't ask again": the vault stays open after the session key is gone, until it is locked
  // The kept key is a non-extractable CryptoKey in IndexedDB, never raw bytes in local storage.
  const stay = await op.evaluate(async () => {
    const stayKey = () => new Promise((res) => { const r = indexedDB.open('fillup'); r.onsuccess = () => { const g = r.result.transaction('keys').objectStore('keys').get('stay'); g.onsuccess = () => { r.result.close(); res(g.result); }; }; });
    const rawLocal = () => 'fillupKey' in JSON.parse(localStorage.getItem('mock-local') || '{}');
    await Vault.setStayUnlocked(true);
    const local = rawLocal();
    const extractable = (await stayKey()).extractable;
    localStorage.removeItem('mock-session');
    const kept = (await Vault.status()).unlocked;
    const name = (await Vault.getProfile()).personal.firstName;
    // an older version's raw key in local storage moves into IndexedDB and keeps working
    await Vault.unlock('correct horse');
    const { fillupKey } = await chrome.storage.session.get('fillupKey');
    await Vault.lock();
    await chrome.storage.local.set({ fillupKey });
    const migrated = (await Vault.status()).unlocked && (await Vault.getProfile()).personal.firstName;
    const movedOut = !rawLocal() && (await stayKey()).extractable === false;
    await Vault.lock();
    const lockedGone = !(await stayKey()) && !(await Vault.status()).unlocked;
    await Vault.unlock('correct horse');
    await Vault.setStayUnlocked(false);
    localStorage.removeItem('mock-session');
    const asks = !(await Vault.status()).unlocked && !(await stayKey());
    return { local, extractable, kept, name, migrated, movedOut, lockedGone, asks };
  });
  eq(stay, { local: false, extractable: false, kept: true, name: 'Asha', migrated: 'Asha', movedOut: true, lockedGone: true, asks: true });
  const auto = await op.evaluate(async () => {
    await Vault.unlock('correct horse');
    await Vault.setAutoLock(15);
    const fresh = (await Vault.status()).unlocked;
    await chrome.storage.local.set({ fillupLastUse: Date.now() - 16 * 60000 });
    const after = (await Vault.status()).unlocked;
    // with "stay unlocked", idle time still counts across a browser restart (session storage cleared)
    await Vault.unlock('correct horse');
    await Vault.setStayUnlocked(true);
    localStorage.removeItem('mock-session');
    const restarted = (await Vault.status()).unlocked;
    await chrome.storage.local.set({ fillupLastUse: Date.now() - 16 * 60000 });
    localStorage.removeItem('mock-session');
    const idleRestart = (await Vault.status()).unlocked;
    await Vault.setStayUnlocked(false);
    await Vault.setAutoLock(0);
    return { fresh, after, restarted, idleRestart };
  });
  eq(auto, { fresh: true, after: false, restarted: true, idleRestart: false });

  // restoring from the profile page asks for the backup's passphrase on the page itself
  await op.reload(); await op.waitForSelector('#gate:not([hidden])');
  await op.fill('#pass1', 'correct horse'); await op.click('#gate-go');
  await op.waitForSelector('#app:not([hidden])');
  const backupFile = await op.evaluate(async () => JSON.stringify(await Vault.exportBackup()));
  op.once('dialog', (d) => d.accept());
  await op.locator('#s-backup input[type=file]').first().setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(backupFile) });
  await op.fill('form.restore input[type=password]', 'wrong pass');
  await op.click('form.restore button[type=submit]');
  await op.waitForFunction(() => document.querySelector('form.restore .error').textContent.includes('does not open'));
  ok(!(await op.locator('#app').isHidden()), 'a wrong backup passphrase changes nothing');
  await op.fill('form.restore input[type=password]', 'correct horse');
  await op.click('form.restore button[type=submit]');
  await op.waitForSelector('#gate:not([hidden])');
  await op.fill('#pass1', 'correct horse'); await op.click('#gate-go');
  await op.waitForSelector('#app:not([hidden])');
  eq(await first.inputValue(), 'Asha');

  // Resumes: over 10 MB is refused, and a .docx that unpacks to far more than it weighs stops early.
  const zlib = require('zlib');
  const bomb = (() => {
    const name = Buffer.from('word/document.xml'), data = zlib.deflateRawSync(Buffer.alloc(50 * 1048576, 'a'));
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10);
    central.writeUInt32LE(data.length, 20); central.writeUInt32LE(50 * 1048576, 24); central.writeUInt16LE(name.length, 28);
    const cdStart = 30 + name.length + data.length;
    const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10);
    end.writeUInt32LE(46 + name.length, 12); end.writeUInt32LE(cdStart, 16);
    return [...Buffer.concat([local, name, data, central, name, end])];
  })();
  eq(await op.evaluate(async (bytes) => {
    const read = (f) => FillupResume.readFile(f).then(() => 'read', (e) => e.message);
    return [await read(new File([new Uint8Array(bytes)], 'bomb.docx')), await read(new File([new Uint8Array(10 * 1048576 + 1)], 'big.docx'))];
  }, bomb), ['This .docx holds too much text to read. Save it as PDF and try again.', 'That file is over 10 MB. Please choose a smaller one.']);

  // A vault saved by an older version (database version 1, key in local storage) still opens.
  const oldCtx = await browser.newContext();
  await oldCtx.addInitScript(mockChrome);
  const old = await oldCtx.newPage();
  await old.goto('file://' + path.join(root, 'practice/index.html'));
  await old.addScriptTag({ path: path.join(root, 'lib/vault.js') });
  const upgraded = await old.evaluate(async ({ records, fillupKey }) => {
    await new Promise((res) => {
      const r = indexedDB.open('fillup', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => { const t = r.result.transaction('kv', 'readwrite'); for (const [k, v] of Object.entries(records)) t.objectStore('kv').put(v, k); t.oncomplete = () => { r.result.close(); res(); }; };
    });
    await chrome.storage.local.set({ fillupStay: true, fillupKey });
    return (await Vault.status()).unlocked && (await Vault.getProfile()).personal.firstName;
  }, await op.evaluate(async () => ({ records: (await Vault.exportBackup()).records, fillupKey: (await chrome.storage.session.get('fillupKey')).fillupKey })));
  eq(upgraded, 'Asha');

  // "Delete everything" from the unlock screen (a forgotten passphrase) starts setup again
  const tipFor = async (value) => {
    const box = op.locator('#s-links input[type=url]').first();
    await box.fill(value); await box.scrollIntoViewIfNeeded(); await op.evaluate(() => new Promise(requestAnimationFrame));
    await box.hover();
    return op.evaluate(() => { const t = document.querySelector('.tip'); return t.hidden ? null : t.textContent; });
  };
  eq(await tipFor('https://linkedin.com/in/someone-with-a-very-long-profile-address-that-cannot-fit'), 'https://linkedin.com/in/someone-with-a-very-long-profile-address-that-cannot-fit', 'a cut-off value shows in full on hover');
  await op.mouse.move(0, 0);
  eq(await tipFor('https://linkedin.com/in/a'), null, 'no tooltip when the value fits');
  await op.locator('#s-links input[type=url]').first().fill('');
  ok(await op.locator('#erase').isHidden(), 'Delete everything waits in the settings menu');
  await op.click('#settings');
  eq([await op.getAttribute('#settings', 'aria-expanded'), await op.evaluate(() => document.activeElement.id)], ['true', 'erase'], 'menu opens with focus on its item');
  await op.keyboard.press('Escape');
  eq([await op.locator('#erase').isHidden(), await op.evaluate(() => document.activeElement.id)], [true, 'settings'], 'Escape closes the menu');
  eq(await op.evaluate(() => { const r = document.querySelector('.rail'); return getComputedStyle(r).overflowY; }), 'auto', 'the left column scrolls on short windows');
  await op.evaluate(() => Vault.lock()); await op.reload(); await op.waitForSelector('#gate:not([hidden])');
  ok(await op.locator('#settings').isHidden(), 'no settings menu while locked');
  ok(!(await op.locator('#gate-forgot').isHidden()), 'forgot-passphrase link on the unlock screen');
  op.once('dialog', (d) => d.dismiss()); await op.click('#gate-erase');
  eq((await op.evaluate(() => Vault.status())).exists, true, 'cancelling keeps everything');
  op.once('dialog', (d) => d.accept()); await op.click('#gate-erase');
  await op.waitForFunction(() => document.getElementById('gate-title').textContent === 'Welcome to Fillup');
  eq(await op.evaluate(async () => [(await Vault.status()).exists, !!(await chrome.storage.local.get('fillupStay')).fillupStay]), [false, false], 'vault erased');
  ok(await op.locator('#gate-forgot').isHidden(), 'no erase link while creating');
  await op.fill('#pass1', 'correct horse'); await op.fill('#pass2', 'correct horse'); await op.click('#gate-go');
  await op.waitForSelector('#start:not([hidden])');
  ok(!(await op.locator('#start-manual').isHidden()), 'setup can skip the resume');
  await op.click('#start-manual'); await op.waitForSelector('#app:not([hidden])');
  eq(await first.inputValue(), '', 'the new profile starts empty');
  await op.click('#settings'); op.once('dialog', (d) => d.accept()); await op.click('#erase');
  await op.waitForFunction(() => document.getElementById('gate-title').textContent === 'Welcome to Fillup');
  eq((await op.evaluate(() => Vault.status())).exists, false, 'the settings menu erases too');
  await oldCtx.close();

  eq(requests, [], 'no network requests');
  await browser.close();
  console.log(`All ${pass} checks passed.`);
})().catch(async (e) => {
  console.error('FAILED:', e.message, (e.stack || '').split('\n').filter((l) => l.includes('run.js')).slice(1, 2).join(''));
  if (dbg) {
    try {
      console.error('page state:', JSON.stringify(await dbg.evaluate(() => ({
        gate: !document.getElementById('gate').hidden, start: !document.getElementById('start').hidden, app: !document.getElementById('app').hidden,
        gateTitle: document.getElementById('gate-title').textContent, gateError: document.getElementById('gate-error').textContent,
        startMsg: document.getElementById('start-msg').textContent, saved: document.getElementById('saved').textContent, goDisabled: document.getElementById('gate-go').disabled,
      }))));
    } catch (err) { /* page gone */ }
  }
  process.exit(1);
});
