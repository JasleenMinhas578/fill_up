// Fillup rules: pure logic, no DOM and no network.
// Decides which saved detail a form field is asking for, and which option of a
// dropdown or radio group matches a saved answer.
(function () {
  if (globalThis.FillupRules) return;

  function norm(s) {
    return String(s == null ? '' : s)
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[\u2018\u2019\u02bc`\u00b4]/g, "'")   // curly apostrophes: "Bachelor’s" is "Bachelor's"
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .replace(/[_\-\/]+/g, ' ')
      .replace(/[^a-z0-9+#.' ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Browser-standard autocomplete tokens.
  const AC = {
    'given-name': 'firstName', 'additional-name': 'middleName', 'family-name': 'lastName',
    'name': 'fullName', 'email': 'email', 'tel': 'phone', 'tel-national': 'phone',
    'address-line1': 'address1', 'street-address': 'address1', 'address-line2': 'address2',
    'address-level2': 'city', 'address-level1': 'province', 'postal-code': 'postalCode',
    'country': 'country', 'country-name': 'country', 'url': 'website',
  };

  const WORKAUTH = /(authori[sz]ed|entitled|eligible|permitted|allowed|right|permission|able) to (legally )?work|work authori[sz]ation|work permit|legally work|eligib\w* to work|legal right to work/;

  // long: the rule is a question, so long labels are fine. Other rules only
  // accept short labels, so an essay question mentioning "skills" is not mistaken
  // for the skills field.
  const GLOBAL = [
    // Questions come first, so "right to work in this country" is not read as the country field.
    { key: 'sponsorship', re: /sponsor/, long: true },
    { key: 'workAuth', re: WORKAUTH, long: true },
    { key: 'dateOfBirth', re: /date of birth|birth ?date|year of birth|birth ?year|\bdob\b|birthday|\bborn\b/, not: /where|place|country|city/, long: true },
    { key: 'citizenship', re: /citizenship|nationality|country of citizen|citizen of which/, long: true },
    { key: 'pronouns', re: /pronoun/, long: true },
    // Before gender: "Sexual Orientation & Gender Identity" (Workday) asks about orientation.
    { key: 'orientation', re: /orientation|sexual identity|2slgbtq|lgbtq/, long: true },
    { key: 'gender', re: /gender|\bsex\b/, not: /transgender|orientation/, long: true },
    { key: 'race', re: /\brace\b|ethnic|visible minorit|racial/, long: true },
    { key: 'veteran', re: /veteran|military/, long: true },
    { key: 'disability', re: /disab/, long: true },
    { key: 'over18', re: /18 years|over 18|at least 18|age of majority|legal age|18 or older|18 or over|18\+/, long: true },
    { key: 'relocate', re: /relocat/, long: true },
    { key: 'startDate', re: /(available|earliest|when can you|when could you|able) .*start|start date|availability date|date available/, long: true },
    { key: 'salary', re: /salary|compensation|expected pay|desired pay|pay expectation/, long: true },
    { key: 'noticePeriod', re: /notice period/, long: true },
    { key: 'hearAbout', re: /how did you (hear|find|learn)|where did you (hear|find|learn)|referral source|source of application/, long: true },
    { key: 'previousEmployee', re: /(previously|formerly|ever) (been )?(worked|employed|work)|former employee|current or former|worked (for|at|with) .* before/, long: true },
    { key: 'firstName', re: /first name|given name|\bfname\b|forename/, not: /last/ },
    { key: 'middleName', re: /middle (name|initial)/ },
    { key: 'lastName', re: /last name|family name|surname|\blname\b/ },
    { key: 'preferredName', re: /preferred (first )?name|nickname|known as/ },
    { key: 'fullName', re: /^(full |legal |your |candidate |applicant )?name$|full name|legal name|your name/, not: /company|employer|school|user|file|emergency|reference|manager|recruit|referr/ },
    { key: 'email', re: /e ?mail/ },
    // "Phone (include country code)" is still the phone number; "Phone country code" is its own field.
    { key: 'phone', re: /phone|mobile|telephone|\bcell\b/, not: /extension|\bext\b|(?<!\b(includ(e|ing)|with) (the |your )?country )code|type|device/ },
    { key: 'address2', re: /address (line )?2|apartment|\bapt\b|suite|\bunit\b/ },
    { key: 'address1', re: /address( line)?( 1)?$|street address|^address|mailing address|home address/, not: /e ?mail|web|\bip\b/ },
    { key: 'city', re: /\bcity\b|\btown\b|municipality/ },
    { key: 'postalCode', re: /postal|\bzip\b|post ?code/ },
    { key: 'province', re: /province|\bstate\b|territory|\bregion\b/, not: /country|united states/ },
    { key: 'country', re: /country/, not: /code|phone/ },
    { key: 'linkedin', re: /linked ?in/ },
    { key: 'github', re: /git ?hub/ },
    { key: 'twitter', re: /twitter|\bx (profile|handle|url|link|account)|x\.com/ },
    { key: 'instagram', re: /instagram|\binsta\b/ },
    { key: 'website', re: /portfolio|web ?site|personal site|personal url|\burl\b/ },
    { key: 'eduSchool', re: /school|university|college|institution/, list: true },
    { key: 'eduDegree', re: /degree|qualification|level of education/, list: true },
    { key: 'eduField', re: /field of study|\bmajor\b|discipline|area of study/, list: true },
    { key: 'eduGpa', re: /\bgpa\b|grade point/, list: true },
    { key: 'eduEnd', re: /graduation date|date of graduation|expected graduation/, list: true },
    { key: 'expCompany', re: /(current|most recent|present) (company|employer)/, first: true },
    { key: 'expTitle', re: /(current|most recent|present) (job )?(title|position|role)/, first: true },
    { key: 'skills', re: /\bskills?\b/ },
  ];

  // Rules that apply only inside an "Education" or "Experience" block of a form.
  const SECTION = {
    education: [
      { key: 'eduSchool', re: /school|university|college|institution/ },
      { key: 'eduDegree', re: /degree|qualification|level of education/ },
      { key: 'eduField', re: /field of study|\bmajor\b|discipline|area of study|program|speciali[sz]ation/ },
      { key: 'eduGpa', re: /\bgpa\b|grade point|overall result|\bgrade\b/ },
      { key: 'eduStart', re: /\bstart\b|^from$|from date|began/ },
      { key: 'eduEnd', re: /\bend\b|^to$|to date|graduat|complet/ },
    ],
    experience: [
      { key: 'expCurrent', re: /currently work|current(ly)? (employed|job|position|role)|i work here|still work|present job/ },
      { key: 'expDescription', re: /description|responsibilit|duties|summary|achievement/ },
      { key: 'expTitle', re: /title|position|\brole\b/ },
      { key: 'expCompany', re: /company|employer|organi[sz]ation/ },
      { key: 'expLocation', re: /location|\bcity\b/ },
      { key: 'expStart', re: /\bstart\b|^from$|from date/ },
      { key: 'expEnd', re: /\bend\b|^to$|to date/ },
    ],
  };

  const LIST_KEYS = new Set(['eduSchool', 'eduDegree', 'eduField', 'eduGpa', 'eduStart', 'eduEnd',
    'expCompany', 'expTitle', 'expLocation', 'expStart', 'expEnd', 'expDescription', 'expCurrent']);
  const DATE_KEYS = new Set(['eduStart', 'eduEnd', 'expStart', 'expEnd', 'startDate', 'dateOfBirth']);
  // Answers with legal weight, and joined lists, are always put in the "Check" list.
  const CHECK_KEYS = new Set(['workAuth', 'sponsorship', 'over18', 'relocate', 'previousEmployee',
    'veteran', 'disability', 'orientation', 'skills', 'salary']);

  const FRIENDLY = {
    firstName: 'first name', middleName: 'middle name', lastName: 'last name', fullName: 'name',
    preferredName: 'preferred name', email: 'email', phone: 'phone', address1: 'address',
    address2: 'address line 2', city: 'city', province: 'province / state', postalCode: 'postal code',
    country: 'country', linkedin: 'LinkedIn', github: 'GitHub', website: 'website', twitter: 'X / Twitter', instagram: 'Instagram', dateOfBirth: 'date of birth', citizenship: 'citizenship',
    workAuth: 'work authorization', sponsorship: 'sponsorship', gender: 'gender', pronouns: 'pronouns',
    race: 'race / ethnicity', orientation: 'sexual orientation', veteran: 'veteran status', disability: 'disability', over18: '18 or older',
    relocate: 'relocation', startDate: 'start date', salary: 'salary expectation',
    noticePeriod: 'notice period', hearAbout: 'how you heard about the job',
    previousEmployee: 'previous employee', skills: 'skills',
    eduSchool: 'school', eduDegree: 'degree', eduField: 'field of study', eduGpa: 'GPA',
    eduStart: 'education start date', eduEnd: 'education end date',
    expCompany: 'company', expTitle: 'job title', expLocation: 'job location',
    expStart: 'job start date', expEnd: 'job end date', expDescription: 'job description', expCurrent: 'current job',
  };

  function fits(rule, text, isLabel) {
    if (!rule.re.test(text)) return false;
    if (rule.not && rule.not.test(text)) return false;
    if (isLabel && !rule.long && text.length > 60) return false;
    return true;
  }

  // d = { label, attr, ac: [tokens], type, section }, label and attr already normalised.
  function matchKey(d) {
    for (const t of d.ac || []) if (AC[t]) return { key: AC[t] };
    for (const [text, isLabel] of [[d.label, true], [d.attr, false]]) {
      if (!text) continue;
      // "Are you authorized to work without sponsorship?" needs a human: a
      // keyword rule cannot tell which way round the answer goes.
      if (WORKAUTH.test(text) && /sponsor/.test(text)) return { ambiguous: true };
      for (const r of (d.section && SECTION[d.section]) || []) if (fits(r, text, isLabel)) return { key: r.key };
      for (const r of GLOBAL) if (fits(r, text, isLabel)) return { key: r.key, first: !!r.first };
    }
    if (d.type === 'email') return { key: 'email' };
    if (d.type === 'tel') return { key: 'phone' };
    return null;
  }

  const EDU = { eduSchool: 'school', eduDegree: 'degree', eduField: 'field', eduGpa: 'gpa', eduStart: 'start', eduEnd: 'end' };
  const EXP = { expCompany: 'company', expTitle: 'title', expLocation: 'location', expStart: 'start', expEnd: 'end', expDescription: 'description' };

  function valueFor(P, key, idx) {
    const p = P.personal || {};
    if (key === 'fullName') return [p.firstName, p.lastName].filter(Boolean).join(' ');
    if (key in EDU) return ((P.education || [])[idx || 0] || {})[EDU[key]] || '';
    if (key in EXP) return ((P.experience || [])[idx || 0] || {})[EXP[key]] || '';
    // "I currently work here": yes for a saved job with no end date.
    if (key === 'expCurrent') { const j = (P.experience || [])[idx || 0]; return j && j.title && !j.end ? 'Yes' : ''; }
    if (key === 'skills') return (P.skills || []).join(', ');
    if (key in p) return p[key] || '';
    if (P.links && key in P.links) return P.links[key] || '';
    if (P.common && key in P.common) return P.common[key] || '';
    return '';
  }

  const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
    'september', 'october', 'november', 'december'];

  // Saved dates are YYYY-MM or YYYY-MM-DD. Returns the strings to try, best first.
  function dateCandidates(v, f) {
    const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(String(v));
    if (!m) return [String(v)];
    const [, y, mo, d] = m;
    const day = d || '01';
    if (f.type === 'date') return [`${y}-${mo}-${day}`];
    if (f.type === 'month') return [`${y}-${mo}`];
    const lab = (f.label || '') + ' ' + (f.attr || '');
    const wantsYear = /\byear\b|\byyyy\b/.test(lab), wantsMonth = /\bmonth\b|\bmm\b/.test(lab);
    if (wantsYear && !wantsMonth) return [y];
    if (wantsMonth && !wantsYear) {
      const name = MONTHS[+mo - 1];
      return [mo, String(+mo), name, name.slice(0, 3)];
    }
    const ph = String(f.placeholder || '').toLowerCase().replace(/\s/g, '');
    if (ph === 'yyyy-mm-dd') return [`${y}-${mo}-${day}`];
    if (ph === 'mm/dd/yyyy') return [`${mo}/${day}/${y}`];
    if (ph === 'dd/mm/yyyy') return [`${day}/${mo}/${y}`];
    if (ph === 'yyyy/mm/dd') return [`${y}/${mo}/${day}`];
    if (ph === 'mm/yyyy') return [`${mo}/${y}`];
    if (ph === 'yyyy-mm') return [`${y}-${mo}`];
    if (ph === 'yyyy') return [y];
    // Default first, then other common layouts to fall back on if the form rejects it.
    const first = d ? `${y}-${mo}-${d}` : `${mo}/${y}`;
    return [...new Set([first, `${mo}/${y}`, `${y}-${mo}`, `${mo}/${day}/${y}`, `${y}-${mo}-${day}`])];
  }

  // Phone layouts to try, best first. With a separate country-code field the
  // number goes in without its +code.
  function phoneCandidates(value, separateCode) {
    const raw = String(value).trim();
    const digits = raw.replace(/\D/g, '');
    let nat = digits;
    if (digits.length === 11 && digits[0] === '1') nat = digits.slice(1);
    else if (digits.length > 10) nat = digits.slice(-10);
    const ten = nat.length === 10;
    const pretty = ten ? `(${nat.slice(0, 3)}) ${nat.slice(3, 6)}-${nat.slice(6)}` : nat;
    const dashed = ten ? `${nat.slice(0, 3)}-${nat.slice(3, 6)}-${nat.slice(6)}` : nat;
    const list = separateCode ? [pretty, nat, dashed] : [raw, pretty, nat, dashed];
    return [...new Set(list.filter(Boolean))];
  }

  const DECLINE = /prefer not|decline|do not wish|don't wish|don t wish|choose not|not to (say|disclose|answer|identify|specify|self identify)|rather not|no answer/;
  const NEG = /\b(not|no|never|don't|don t|do not|none)\b/;
  const SYN = [
    ['male', 'man', 'm'], ['female', 'woman', 'f'],
    ['heterosexual', 'straight', 'heterosexual or straight', 'heterosexual straight'], ['gay or lesbian', 'gay', 'lesbian', 'gay lesbian'], ['non binary', 'nonbinary', 'non conforming', 'gender non conforming'],
    ['canada', 'ca', 'can'], ['united states', 'usa', 'us', 'u.s.', 'u.s.a.', 'united states of america'],
    ['united kingdom', 'uk', 'gb', 'great britain'], ['india', 'in', 'ind'],
    ['alberta', 'ab'], ['british columbia', 'bc'], ['manitoba', 'mb'], ['new brunswick', 'nb'],
    ['newfoundland and labrador', 'nl', 'newfoundland'], ['nova scotia', 'ns'], ['ontario', 'on'],
    ['prince edward island', 'pe', 'pei'], ['quebec', 'qc'], ['saskatchewan', 'sk'],
    ['northwest territories', 'nt'], ['nunavut', 'nu'], ['yukon', 'yt'],
    ['bachelor', "bachelor's", 'bachelors', "bachelor's degree", 'bachelors degree', 'bachelor degree', 'undergraduate', 'undergraduate degree',
      'bachelor of engineering', 'bachelor of science', 'bachelor of arts', 'bachelor of technology', 'bachelor of commerce',
      'b.eng', 'b.e.', 'b.sc', 'bsc', 'b.tech', 'btech', 'b.a.', 'ba', 'bs', 'be'],
    ['master', "master's", 'masters', "master's degree", 'masters degree', 'master degree', 'graduate degree',
      'master of science', 'master of engineering', 'master of arts', 'master of applied science', 'master of technology',
      'm.sc', 'msc', 'm.s.', 'ms', 'm.eng', 'meng', 'm.a.', 'ma', 'm.tech', 'mtech'],
  ];
  const STOP = new Set(['i', 'a', 'an', 'am', 'the', 'of', 'or', 'to', 'and', 'in', 'my']);

  const tokens = (s) => s.split(' ').filter((t) => t && !STOP.has(t));
  function jaccard(a, b) {
    const A = new Set(tokens(a)), B = new Set(tokens(b));
    if (!A.size || !B.size) return 0;
    let inter = 0;
    for (const t of A) if (B.has(t)) inter++;
    return inter / (A.size + B.size - inter);
  }
  function hasPhrase(a, b) {
    if (b.length < 2) return false;
    return (' ' + a + ' ').includes(' ' + b + ' ');
  }

  // Returns { index, sure } for the option matching a saved answer, or null.
  function matchOption(value, options) {
    const v = norm(value);
    if (!v) return null;
    const opts = options.map(norm);
    const idxs = (fn) => opts.map((o, i) => (o && fn(o) ? i : -1)).filter((i) => i >= 0);

    const exact = opts.indexOf(v);
    if (exact >= 0) return { index: exact, sure: true };

    const isYes = /^(yes|y|true)$/.test(v), isNo = /^(no|n|false)$/.test(v);
    if (isYes || isNo) {
      const w = isYes ? 'yes' : 'no';
      const lead = idxs((o) => o === w || o.startsWith(w + ' '));
      if (lead.length === 1) return { index: lead[0], sure: true };
      if (lead.length > 1) return null;
      const cand = idxs((o) => !DECLINE.test(o) && (isNo ? NEG.test(o) : !NEG.test(o)));
      return cand.length === 1 ? { index: cand[0], sure: false } : null;
    }

    if (DECLINE.test(v)) {
      const c = idxs((o) => DECLINE.test(o));
      return c.length ? { index: c[0], sure: c.length === 1 } : null;
    }

    for (const g of SYN) {
      if (!g.includes(v)) continue;
      const c = idxs((o) => g.includes(o));
      if (c.length === 1) return { index: c[0], sure: true };
    }

    const c = idxs((o) => hasPhrase(o, v) || hasPhrase(v, o));
    if (c.length === 1) return { index: c[0], sure: true };

    let best = -1, score = 0;
    opts.forEach((o, i) => {
      const s = o ? jaccard(o, v) : 0;
      if (s > score) { score = s; best = i; }
    });
    return score >= 0.5 ? { index: best, sure: false } : null;
  }

  // Answers the person saved from earlier forms. Exact label match, or nearly the same wording.
  function matchCustom(label, custom) {
    const l = norm(label);
    if (l.length < 3 || !custom || !custom.length) return null;
    let near = null;
    for (const c of custom) {
      const q = norm(c.q);
      if (!q || !c.a) continue;
      if (q === l) return { a: c.a, exact: true };
      if (!near && jaccard(q, l) >= 0.8) near = { a: c.a, exact: false };
    }
    return near;
  }

  // Forms slice ethnicity differently: one lists "South Asian", another only
  // "Asian". Each row runs from the specific wording to broader ones a form may use.
  const ETHNIC = [
    { terms: ['south asian', 'indian', 'asian indian', 'pakistani', 'bangladeshi', 'sri lankan', 'nepali', 'punjabi', 'desi'],
      rungs: ['south asian', 'asian indian', 'indian subcontinent', 'asian'] },
    { terms: ['east asian', 'chinese', 'japanese', 'korean', 'taiwanese'], rungs: ['east asian', 'asian'] },
    { terms: ['southeast asian', 'south east asian', 'filipino', 'vietnamese', 'thai', 'indonesian', 'malaysian'],
      rungs: ['southeast asian', 'south east asian', 'asian'] },
    { terms: ['asian'], rungs: ['asian'] },
    { terms: ['black', 'african', 'african american', 'caribbean', 'black or african american'],
      rungs: ['black or african american', 'black', 'african american', 'african'] },
    { terms: ['hispanic', 'latino', 'latina', 'latinx', 'hispanic or latino'], rungs: ['hispanic or latino', 'hispanic', 'latino', 'latinx', 'latin american'] },
    { terms: ['middle eastern', 'arab', 'west asian', 'persian', 'north african'], rungs: ['middle eastern', 'arab', 'west asian', 'north african'] },
    { terms: ['white', 'caucasian', 'european'], rungs: ['white', 'caucasian', 'european'] },
    { terms: ['indigenous', 'first nations', 'metis', 'inuit', 'aboriginal', 'native american'],
      rungs: ['indigenous', 'first nations', 'aboriginal', 'native american', 'american indian'] },
  ];

  function matchEthnicity(value, options) {
    const v = norm(value);
    const row = ETHNIC.find((r) => r.terms.includes(v));
    if (!row) return null;
    const opts = options.map(norm);
    for (let n = 0; n < row.rungs.length; n++) {
      const rung = row.rungs[n];
      const hits = opts.map((o, i) => (o && (o === rung || hasPhrase(o, rung)) ? i : -1)).filter((i) => i >= 0)
        // A broader rung ("asian") never lands on a different specific group ("East Asian" for South Asian).
        .filter((i) => n === 0 || !ETHNIC.some((r) => r !== row && r.rungs[0] !== rung && hasPhrase(r.rungs[0], rung) && hasPhrase(opts[i], r.rungs[0])))
        // "Asian" must not land on "American Indian"-style or two-group options meant for someone else.
        .filter((i) => !(rung === 'asian' && /pacific|american indian/.test(opts[i]) && opts.some((o, j) => j !== i && hasPhrase(o, 'asian'))));
      if (hits.length === 1) return { index: hits[0], sure: n === 0 && opts[hits[0]] === rung };
      if (hits.length > 1) return null;
    }
    return null;
  }

  // For ethnicity, loose word matching is unsafe ("Indian" would land on
  // "American Indian"), so a known group is matched only through its own ladder.
  // Skill lists (Workday's) name skills like "Python (Programming Language)" and
  // "Structured Query Language (SQL)", next to look-alikes ("Python IDLE", "U-SQL").
  function matchSkill(value, options) {
    const v = norm(value);
    if (!v) return null;
    const opts = options.map(norm);
    const exact = opts.indexOf(v);
    if (exact >= 0) return { index: exact, sure: true };
    // The name outside or inside the brackets is the skill itself (read from the raw text: norm drops brackets).
    const parts = options.map((o) => { const m = /^(.*?)\s*\((.*)\)\s*$/.exec(String(o)); return m ? [norm(m[1]), norm(m[2])] : [norm(o), '']; });
    const named = parts.map((p, i) => (p.includes(v) ? i : -1)).filter((i) => i >= 0);
    if (named.length) return { index: named.sort((x, y) => opts[x].length - opts[y].length)[0], sure: true };
    // Otherwise the option holding the whole skill with the fewest extra words, a maker's
    // name in front ("Microsoft Power BI") before a variant after ("Power BI Desktop").
    const extra = (i) => tokens(parts[i][0]).length - tokens(v).length;
    const holds = parts.map((p, i) => (hasPhrase(p[0], v) && extra(i) <= 1 ? i : -1)).filter((i) => i >= 0);
    const rank = (i) => extra(i) * 2 + (parts[i][0].endsWith(' ' + v) ? 0 : 1);
    if (holds.length) return { index: holds.sort((x, y) => rank(x) - rank(y) || opts[x].length - opts[y].length)[0], sure: false };
    return null;
  }

  // Schools and employers: every word of one name must be in the other. "Florida
  // Memorial University" is not "Memorial University of Newfoundland".
  function matchOrg(value, options) {
    const v = norm(value);
    if (!v) return null;
    const opts = options.map(norm);
    const exact = opts.indexOf(v);
    if (exact >= 0) return { index: exact, sure: true };
    const vt = new Set(tokens(v));
    const words = (o) => tokens(o.replace(/\b(canada|usa|united states|india|campus)\b/g, ' '));
    const covers = opts.map((o, i) => (o && tokens(o).length && [...vt].every((t) => tokens(o).includes(t)) ? i : -1)).filter((i) => i >= 0);
    if (covers.length) return { index: covers.sort((x, y) => opts[x].length - opts[y].length)[0], sure: covers.length === 1 };
    const inside = opts.map((o, i) => { const w = words(o); return w.length >= 2 && w.every((t) => vt.has(t)) ? i : -1; }).filter((i) => i >= 0);
    if (inside.length) return { index: inside.sort((x, y) => opts[y].length - opts[x].length)[0], sure: false };
    return null;
  }

  function matchAnswer(value, options, key) {
    if (key === 'skills') return matchSkill(value, options);
    if (key === 'eduSchool' || key === 'expCompany') return matchOrg(value, options);
    if (key === 'race') {
      const v = norm(value);
      const exact = options.map(norm).indexOf(v);
      if (exact >= 0) return { index: exact, sure: true };
      if (ETHNIC.some((r) => r.terms.includes(v))) return matchEthnicity(value, options);
    }
    return matchOption(value, options);
  }

  // Links the person added under their own names, such as "Project" or "Kaggle".
  // d is the same field description matchKey takes.
  function matchExtraLink(d, extra) {
    const l = d.label;
    if (!l || l.length > 60 || !extra) return null;
    const linkish = d.type === 'url' || /link|url|site|profile|page|portfolio|handle|account/.test(l);
    for (const e of extra) {
      const name = norm(e.label);
      if (!name || !e.url) continue;
      if (l === name || (linkish && hasPhrase(l, name))) return e.url;
    }
    return null;
  }

  // Which part of the profile a detail belongs to, for grouping the report.
  function category(key, idx) {
    if (!key) return 'Your saved answers';
    if (/^edu/.test(key)) return 'Education' + (idx ? `, school ${idx + 1}` : '');
    if (/^exp/.test(key)) return 'Work experience' + (idx ? `, job ${idx + 1}` : '');
    if (['firstName', 'middleName', 'lastName', 'fullName', 'preferredName', 'dateOfBirth'].includes(key)) return 'About you';
    if (['email', 'phone', 'address1', 'address2', 'city', 'province', 'postalCode', 'country'].includes(key)) return 'Contact and address';
    if (['linkedin', 'github', 'website', 'twitter', 'instagram'].includes(key)) return 'Links';
    if (['gender', 'pronouns', 'orientation', 'race', 'veteran', 'disability', 'citizenship'].includes(key)) return 'Voluntary disclosures';
    if (key === 'skills') return 'Skills';
    return 'Application questions';
  }

  // Saved details the AI model may match unknown questions to. Answers with legal
  // weight (work authorization, sponsorship and the like) and dates are left out:
  // the rules already cover their usual wordings, and a wrong one costs too much.
  const AI_SKIP = new Set(['workAuth', 'sponsorship', 'over18', 'relocate', 'previousEmployee', 'veteran', 'disability', 'orientation',
    'dateOfBirth', 'startDate', 'fullName']);
  function aiChoices(P) {
    const out = [];
    const push = (id, key, label, value, idx) => {
      if (value) out.push({ id, key, label, value: String(value), cat: category(key, idx) });
    };
    for (const area of ['personal', 'links', 'common']) {
      for (const [k, v] of Object.entries(P[area] || {})) if (!AI_SKIP.has(k)) push(k, k, FRIENDLY[k] || k, v);
    }
    for (const k of Object.keys(EXP).concat(Object.keys(EDU))) {
      if (!DATE_KEYS.has(k)) push(k, k, 'most recent ' + (FRIENDLY[k] || k), valueFor(P, k, 0));
    }
    push('skills', 'skills', 'list of skills', (P.skills || []).join(', '));
    (P.extraLinks || []).forEach((l, i) => {
      if (l.url && l.label) out.push({ id: 'link' + (i + 1), key: '', label: 'link to ' + l.label, value: l.url, cat: 'Links' });
    });
    (P.custom || []).forEach((c, i) => {
      if (c.q && c.a) out.push({ id: 'saved' + (i + 1), key: '', label: `answer to "${String(c.q).slice(0, 80)}"`, value: c.a, cat: 'Your saved answers' });
    });
    return out.slice(0, 70);
  }

  // A plain summary of experience, education and skills, for drafting answers.
  function profileText(P) {
    const parts = [];
    for (const e of P.experience || []) {
      parts.push([e.title, e.company && 'at ' + e.company].filter(Boolean).join(' ') + (e.description ? ':\n' + e.description : ''));
    }
    for (const e of P.education || []) parts.push([e.degree, e.field && 'in ' + e.field, e.school && 'at ' + e.school].filter(Boolean).join(' '));
    if ((P.skills || []).length) parts.push('Skills: ' + P.skills.join(', '));
    return parts.filter(Boolean).join('\n\n');
  }

  // The AI model's answer is only a list of (question number, detail id) pairs.
  // Whatever a page's text tricks the model into saying, only pairs that point at
  // a real question and one of the person's allowed details are used, each once.
  function applyAiMap(map, questionCount, choices) {
    const out = [];
    const used = new Set();
    for (const m of Array.isArray(map) ? map : []) {
      if (!m || !Number.isInteger(m.q) || m.q < 0 || m.q >= questionCount || used.has(m.q)) continue;
      const c = choices.find((x) => x.id === m.id);
      if (!c || AI_SKIP.has(c.key)) continue;
      used.add(m.q);
      out.push({ q: m.q, choice: c });
    }
    return out;
  }

  // Text that only prompts for a choice ("Select One Required", "Choose…", "Search")
  // and so can't be the question itself.
  const PLACEHOLDER = /^(select|choose|pick|please (select|choose|pick)|search|select one|choose one|pick one|select an option|choose an option|select an answer|select all that apply|please select one|none selected|no selection|nothing selected|unlabelled field|unlabeled field|type to search|start typing)$/;
  function isPlaceholderLabel(s) {
    const t = norm(s).replace(/[.']/g, '').replace(/\b(required|optional)\b/g, '').replace(/\s+/g, ' ').trim();
    return !t || PLACEHOLDER.test(t);
  }

  const api = {
    isPlaceholderLabel,
    aiChoices, profileText, applyAiMap,
    category,
    matchExtraLink, matchAnswer, matchEthnicity,
    norm, matchKey, matchOption, matchCustom, valueFor, dateCandidates, phoneCandidates,
    LIST_KEYS, DATE_KEYS, CHECK_KEYS,
    friendly: (k) => FRIENDLY[k] || k,
  };
  globalThis.FillupRules = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
