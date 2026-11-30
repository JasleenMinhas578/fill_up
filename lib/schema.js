// Fillup's validation rules, written with Zod (lib/zod.js). Nothing is required:
// an empty field is always fine. A field with something in it must look like
// what it claims to be, so that wrong details are never typed into a form.
// Used by the profile page, by imports, and by "Remember" in the report panel.
(function () {
  if (globalThis.FillupSchema) return;
  const { z } = globalThis.FillupZod;

  const tidy = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const max = (n, what) => z.string().max(n, `Keep ${what} under ${n} characters.`);

  // Letters from any language, with spaces, hyphens, apostrophes and periods.
  const NAME = /^[\p{L}\p{M}][\p{L}\p{M}' .\-]*$/u;
  const name = (what) => max(50, what).regex(NAME, `Use letters only for ${what} (spaces, hyphens and apostrophes are fine).`);
  const place = (what) => max(80, what).regex(NAME, `Use letters only for ${what}.`);
  const text = (n, what) => max(n, what);

  const PHONE = z.string().regex(/^[+(\d][\d\s().\-]*$/, 'Use digits for the phone number, with optional +, spaces, brackets or dashes.')
    .refine((v) => { const d = v.replace(/\D/g, '').length; return d >= 7 && d <= 15; }, 'A phone number has 7 to 15 digits.');

  const EMAIL = z.string().email('Enter an email like name@example.com.').max(254, 'That email is too long.');

  // Links: "https://" is added when missing; known sites must point at a profile.
  const withScheme = (v) => (/^https?:\/\//i.test(v) ? v : 'https://' + v);
  const url = (host, example) => z.string().transform(withScheme).pipe(z.string().url(`Enter a full link, like ${example}.`)
    .refine((v) => { try { const u = new URL(v); return !host || host.test(u.hostname.replace(/^www\./, '')) && u.pathname.replace(/\//g, '').length > 0; } catch (e) { return false; } },
      `That does not look like a ${example.split('/')[2].replace('www.', '')} link. Use one like ${example}.`));

  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  const MONTH = /^\d{4}-\d{2}$/;
  const realDate = (v) => { const d = new Date(v.length === 7 ? v + '-01' : v); return !Number.isNaN(d.getTime()) && d.getFullYear() > 1900 && d.getFullYear() < 2100; };
  const month = z.string().regex(MONTH, 'Choose a month and year.').refine(realDate, 'Choose a real month.');
  const dob = z.string().regex(DAY, 'Choose a date.').refine(realDate, 'Choose a real date.')
    .refine((v) => { const age = (Date.now() - new Date(v).getTime()) / 31557600000; return age >= 14 && age <= 100; }, 'Check the year: that would make you younger than 14 or older than 100.');
  const startDate = z.string().regex(DAY, 'Choose a date.').refine(realDate, 'Choose a real date.');

  const GPA = z.string().regex(/^\d{1,2}(\.\d{1,3})?(\s*\/\s*\d{1,3}(\.\d{1,2})?)?%?$/, 'Write the GPA as a number, like 3.7 or 3.7/4.0 or 9.01/10.');
  const MONEY = z.string().max(60, 'Keep the salary under 60 characters.').regex(/\d/, 'Include an amount, like 65,000 or 60k to 70k.');

  // Rules per field. Keys are the profile's own: "personal.firstName", "edu.start" and so on.
  const RULES = {
    'personal.firstName': name('the first name'), 'personal.middleName': name('the middle name'),
    'personal.lastName': name('the last name'), 'personal.preferredName': name('the preferred name'),
    'personal.email': EMAIL, 'personal.phone': PHONE,
    'personal.address1': text(100, 'the address'), 'personal.address2': text(100, 'the address'),
    'personal.city': place('the city'), 'personal.province': place('the province or state'),
    'personal.postalCode': z.string().regex(/^[A-Za-z0-9][A-Za-z0-9 \-]{1,9}$/, 'Use letters, digits, spaces or dashes for the postal code.'),
    'personal.country': place('the country'), 'personal.dateOfBirth': dob,
    'links.linkedin': url(/^([a-z]{2}\.)?linkedin\.com$/, 'https://linkedin.com/in/your-name'),
    'links.github': url(/^github\.com$/, 'https://github.com/your-name'),
    'links.twitter': url(/^(x|twitter)\.com$/, 'https://x.com/your-name'),
    'links.instagram': url(/^instagram\.com$/, 'https://instagram.com/your-name'),
    'links.website': url(null, 'https://your-site.com'),
    'common.citizenship': place('the country of citizenship'), 'common.gender': text(60, 'the gender'),
    'common.pronouns': text(40, 'the pronouns'), 'common.orientation': text(60, 'the sexual orientation'), 'common.race': text(80, 'the race or ethnicity'),
    'common.startDate': startDate, 'common.salary': MONEY, 'common.noticePeriod': text(60, 'the notice period'),
    'common.hearAbout': text(120, 'this answer'),
    'edu.school': text(150, 'the school'), 'edu.degree': text(100, 'the degree'), 'edu.field': text(100, 'the field of study'),
    'edu.start': month, 'edu.end': month, 'edu.gpa': GPA,
    'exp.title': text(120, 'the job title'), 'exp.company': text(120, 'the company'), 'exp.location': text(100, 'the location'),
    'exp.start': month, 'exp.end': month, 'exp.description': text(5000, 'the description'),
    'link.label': text(40, 'the link name'), 'link.url': url(null, 'https://example.com/your-project'),
    'skill': z.string().max(40, 'Keep each skill under 40 characters.'),
    'answer.q': text(300, 'the question'), 'answer.a': text(2000, 'the answer'),
  };

  // Profile keys as the rest of Fillup names them (for "Remember" in the panel).
  const AREA = {};
  for (const k of Object.keys(RULES)) { const [a, f] = k.split('.'); if (f && ['personal', 'links', 'common'].includes(a)) AREA[f] = k; }

  // Checks that depend on another field of the same entry.
  function crossCheck(rule, value, entry) {
    if ((rule === 'edu.end' || rule === 'exp.end') && entry && entry.start && value && value < entry.start) return 'The end date is before the start date.';
    if ((rule === 'edu.start' || rule === 'exp.start') && entry && entry.end && value && entry.end < value) return 'The start date is after the end date.';
    if (rule === 'personal.postalCode' && value && entry) {
      const c = tidy(entry.country).toLowerCase();
      if (/^(canada|ca)$/.test(c) && !/^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/.test(value)) return 'A Canadian postal code looks like A1A 1A1.';
      if (/^(united states|united states of america|usa|us)$/.test(c) && !/^\d{5}(-\d{4})?$/.test(value)) return 'A US ZIP code looks like 12345 or 12345-6789.';
    }
    return '';
  }

  // Returns { ok, value, message }. value is the tidied version to save.
  function check(rule, raw, entry) {
    const multiline = rule === 'exp.description' || rule === 'answer.a';
    const input = multiline ? String(raw == null ? '' : raw).trim() : tidy(raw);
    if (!input) return { ok: true, value: '' };
    const schema = RULES[rule];
    if (!schema) return { ok: true, value: input };
    const r = schema.safeParse(input);
    if (!r.success) return { ok: false, value: input, message: r.error.issues[0].message };
    let value = r.data;
    if (rule === 'personal.email') value = value.toLowerCase();
    if (rule === 'personal.postalCode' && /^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/.test(value)) value = (value.slice(0, 3) + ' ' + value.slice(-3)).toUpperCase();
    const cross = crossCheck(rule, value, entry);
    if (cross) return { ok: false, value, message: cross };
    return { ok: true, value };
  }

  // Cleans a whole profile (from a resume or an imported file): keeps what is
  // valid, drops what is not, and says what was dropped.
  function cleanProfile(p) {
    const out = { personal: {}, links: {}, common: {}, education: [], experience: [], skills: [], extraLinks: [], custom: [] };
    const dropped = [];
    const keep = (rule, v, entry, label) => {
      const r = check(rule, v, entry);
      if (!r.ok) { if (tidy(v)) dropped.push(`${label}: "${tidy(v).slice(0, 60)}" (${r.message})`); return ''; }
      return r.value;
    };
    for (const area of ['personal', 'links', 'common']) {
      for (const [k, v] of Object.entries((p && p[area]) || {})) {
        if (typeof v !== 'string') continue;
        const rule = `${area}.${k}`;
        const val = RULES[rule] ? keep(rule, v, p[area], k) : tidy(v).slice(0, 200);
        if (val) out[area][k] = val;
      }
    }
    for (const [list, prefix, keys] of [['education', 'edu', ['school', 'degree', 'field', 'start', 'end', 'gpa']], ['experience', 'exp', ['title', 'company', 'location', 'start', 'end', 'description']]]) {
      for (const e of (p && Array.isArray(p[list]) ? p[list] : [])) {
        const item = {};
        for (const k of keys) {
          // The start is judged on its own; a clash with the end drops the end.
          const ctx = k === 'start' ? Object.assign({}, e, { end: '' }) : e;
          const v = keep(`${prefix}.${k}`, e[k], ctx, `${list === 'education' ? 'School' : 'Job'} ${k}`);
          if (v) item[k] = v;
        }
        if (Object.keys(item).length) out[list].push(item);
      }
    }
    const seen = new Set();
    for (const s of (p && Array.isArray(p.skills) ? p.skills : [])) {
      const v = keep('skill', s, null, 'Skill');
      if (v && !seen.has(v.toLowerCase())) { seen.add(v.toLowerCase()); out.skills.push(v); }
    }
    for (const l of (p && Array.isArray(p.extraLinks) ? p.extraLinks : [])) {
      const label = keep('link.label', l.label, l, 'Link name'), u = keep('link.url', l.url, l, 'Link');
      if (label && u) out.extraLinks.push({ label, url: u });
    }
    for (const c of (p && Array.isArray(p.custom) ? p.custom : [])) {
      const q = keep('answer.q', c.q, c, 'Saved question'), a = keep('answer.a', c.a, c, 'Saved answer');
      if (q && a) out.custom.push({ q, a });
    }
    return { profile: out, dropped };
  }

  const api = { check, cleanProfile, ruleFor: (key) => AREA[key] || null, rules: Object.keys(RULES) };
  globalThis.FillupSchema = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
