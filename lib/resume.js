// Fillup resume reader. Everything here runs in the browser: the file is read
// from disk, turned into lines of text, and scanned with pattern rules to draft
// a profile. Nothing is uploaded. The draft is always shown for the person to fix.
(function () {
  if (globalThis.FillupResume) return;

  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const BULLET = /^\s*(?:[•●▪■◦‣·∙*»›>]|[-–—](?=\s))\s*/;

  // ---------- reading files ----------

  async function pdfLines(buf) {
    const base = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) ? chrome.runtime.getURL('lib/pdfjs/') : './lib/pdfjs/';
    const pdfjs = await import(base + 'pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise;
    const lines = [], links = [];
    for (let n = 1; n <= Math.min(doc.numPages, 8); n++) {
      const page = await doc.getPage(n);
      // Links often show only a word or "in/name", with the address kept behind it.
      for (const a of await page.getAnnotations()) if (a.subtype === 'Link' && a.url) links.push(a.url);
      const items = (await page.getTextContent()).items
        .filter((i) => i.str && i.str.trim())
        .map((i) => ({ x: i.transform[4], y: i.transform[5], w: i.width, h: i.height || Math.abs(i.transform[3]) || 10, s: i.str }))
        .sort((a, b) => b.y - a.y || a.x - b.x);
      const rows = [];
      for (const it of items) {
        const row = rows[rows.length - 1];
        if (row && Math.abs(row.y - it.y) <= Math.max(2, it.h * 0.45)) row.items.push(it);
        else rows.push({ y: it.y, items: [it] });
      }
      for (const row of rows) {
        row.items.sort((a, b) => a.x - b.x);
        let s = '', end = null;
        for (const it of row.items) {
          if (end !== null) {
            const gap = it.x - end;
            // A wide gap is a column break, such as a date set at the right margin.
            if (gap > it.h * 1.6) s += ' | ';
            else if (gap > it.h * 0.18 && !/\s$/.test(s) && !/^\s/.test(it.s)) s += ' ';
          }
          s += it.s;
          end = it.x + it.w;
        }
        lines.push(s);
      }
    }
    return { lines, links };
  }

  const MAX_FILE = 10 * 1048576, MAX_UNPACKED = 5 * 1048576;

  // Pulls one file out of a zip archive (a .docx is a zip).
  async function unzipEntry(buf, wanted) {
    const v = new DataView(buf);
    let eocd = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) {
      if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('This file is not a valid .docx');
    let p = v.getUint32(eocd + 16, true);
    const count = v.getUint16(eocd + 10, true);
    const dec = new TextDecoder();
    for (let n = 0; n < count && v.getUint32(p, true) === 0x02014b50; n++) {
      const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
      const nameLen = v.getUint16(p + 28, true), extra = v.getUint16(p + 30, true), comment = v.getUint16(p + 32, true);
      const local = v.getUint32(p + 42, true);
      const name = dec.decode(new Uint8Array(buf, p + 46, nameLen));
      if (name === wanted) {
        const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
        const data = new Uint8Array(buf, start, size);
        if (method === 0) return dec.decode(data);
        // A small file can unpack to gigabytes (a zip bomb), so stop well before that.
        const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
        const parts = [];
        for (let total = 0; ;) {
          const { done, value } = await reader.read();
          if (done) return new Blob(parts).text();
          total += value.length;
          if (total > MAX_UNPACKED) { reader.cancel(); throw new Error('This .docx holds too much text to read. Save it as PDF and try again.'); }
          parts.push(value);
        }
      }
      p += 46 + nameLen + extra + comment;
    }
    throw new Error('This file is not a valid .docx');
  }

  async function docxLines(buf) {
    const xml = new DOMParser().parseFromString(await unzipEntry(buf, 'word/document.xml'), 'application/xml');
    const lines = [];
    for (const para of xml.getElementsByTagName('w:p')) {
      let s = para.getElementsByTagName('w:numPr').length ? '• ' : '';
      for (const n of para.getElementsByTagName('*')) {
        if (n.tagName === 'w:t') s += n.textContent;
        else if (n.tagName === 'w:tab') s += ' | ';
        else if (n.tagName === 'w:br' || n.tagName === 'w:cr') s += '\n';
      }
      lines.push(...s.split('\n'));
    }
    // Hyperlink addresses are kept apart from the text, in the relationships file.
    const links = [];
    const rels = await unzipEntry(buf, 'word/_rels/document.xml.rels').catch(() => '');
    for (const [tag] of rels.matchAll(/<Relationship\b[^>]*>/g)) {
      const target = /\bTarget="([^"]*)"/.exec(tag);
      if (target && /\bTargetMode="External"/.test(tag)) links.push(target[1].replace(/&amp;/g, '&'));
    }
    return { lines, links };
  }

  async function readFile(file) {
    const name = file.name.toLowerCase();
    if (file.size > MAX_FILE) throw new Error('That file is over 10 MB. Please choose a smaller one.');
    const buf = await file.arrayBuffer();
    let lines, links = [];
    if (name.endsWith('.pdf')) ({ lines, links } = await pdfLines(buf));
    else if (name.endsWith('.docx')) ({ lines, links } = await docxLines(buf));
    else if (name.endsWith('.txt') || name.endsWith('.md')) lines = new TextDecoder().decode(buf).split(/\r?\n/);
    else if (name.endsWith('.doc')) throw new Error('Old .doc files cannot be read. Save it as PDF or .docx and try again.');
    else throw new Error('Choose a PDF, .docx or .txt file.');
    lines = lines.map((l) => l.replace(/[ \t ]+/g, ' ').trim()).filter(Boolean);
    if (lines.join('').length < 40) throw new Error('No readable text was found. A scanned or image-only resume cannot be read.');
    return { lines, links: links.filter((u) => /^https?:\/\//i.test(u)) };
  }

  // ---------- drafting a profile from the lines ----------

  const MONTH = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const ONE = `(?:${MON}\\.?,?\\s+\\d{4}|\\d{1,2}\\/\\d{4}|(?:19|20)\\d{2})`;
  const RANGE = new RegExp(`(${ONE})\\s*(?:-|–|—|to|until)\\s*(${ONE}|present|current|now|ongoing)`, 'i');
  const LONE = new RegExp(`(?:^|[\\s|,(])(${ONE})\\s*\\)?\\s*$`, 'i');

  function toYM(s) {
    s = String(s).toLowerCase().trim();
    let m = /^(\d{1,2})\/(\d{4})$/.exec(s);
    if (m) return { ym: `${m[2]}-${m[1].padStart(2, '0')}` };
    m = /^([a-z]+)\.?,?\s+(\d{4})$/.exec(s);
    if (m && MONTH[m[1].slice(0, 3)]) return { ym: `${m[2]}-${String(MONTH[m[1].slice(0, 3)]).padStart(2, '0')}` };
    m = /^(\d{4})$/.exec(s);
    if (m) return { ym: `${m[1]}-01`, yearOnly: true };
    return { ym: '' };
  }

  const HEADS = [
    ['experience', /^(work |professional |relevant |industry |employment )?(experience|employment|work history|employment history|career history)$/],
    ['education', /^(education|academic background|academics|education and training|education & training|academic qualifications)$/],
    ['skills', /^(technical |core |key |relevant |professional )?(skills|competencies|technologies|skills & tools|skills and tools|skills summary|technical proficiencies|tools)$/],
    ['other', /^(projects?|personal projects|academic projects|selected projects|certifications?|licenses & certifications|awards?|honou?rs?|honou?rs and awards|awards and honou?rs|publications?|volunteer|volunteering|volunteer experience|leadership|leadership experience|activities|extracurricular activities|extracurriculars|interests|hobbies|languages|summary|profile|objective|professional summary|career objective|about|about me|references|achievements|courses|coursework|relevant coursework|research|research experience|project experience)$/],
  ];
  function headingOf(line) {
    const t = clean(line.replace(/[^A-Za-z& ]/g, ' ')).toLowerCase();
    if (!t || t.length > 40) return null;
    for (const [name, re] of HEADS) if (re.test(t)) return name;
    return null;
  }

  const PROV = { AB: 'Alberta', BC: 'British Columbia', MB: 'Manitoba', NB: 'New Brunswick', NL: 'Newfoundland and Labrador',
    NS: 'Nova Scotia', NT: 'Northwest Territories', NU: 'Nunavut', ON: 'Ontario', PE: 'Prince Edward Island', QC: 'Quebec',
    SK: 'Saskatchewan', YT: 'Yukon' };
  const PLACE = "(?:[A-Z]{2}|Canada|India|USA|UK|United States|United Kingdom|Ontario|Quebec|Alberta|British Columbia|Manitoba|Nova Scotia|Newfoundland(?: and Labrador)?)";
  const LOC = new RegExp(`(?:^|[\\s,|(])((?:[A-Z][A-Za-z.'\\-]+ ?){1,3},\\s*${PLACE}(?:,\\s*${PLACE})?|Remote)\\)?\\s*$`);
  const TITLE = /\b(engineer|developer|analyst|intern(ship)?|manager|lead|consultant|designer|scientist|assistant|associate|specialist|coordinator|officer|administrator|architect|researcher|technician|co-?op|representative|director|tutor|teacher|instructor|programmer|founder|president|supervisor|advisor|agent|clerk|cashier|server|barista|student|trainee|fellow|volunteer|writer|editor|accountant|nurse|strategist)\b/i;
  const SCHOOL = /\b(university|college|institute|school|polytechnic|academy|universit[eé])\b/i;
  const DEGREE = /\b(?:(?:Bachelor|Master|Doctor|Associate)(?:'s|s)?(?: (?:of|in) (?:[A-Z][A-Za-z]+)(?: (?:and |& )?[A-Z][A-Za-z]+)?)?(?: Degree)?|Ph\.?\s?D\.?|MBA|B\.?\s?Sc\.?|M\.?\s?Sc\.?|B\.?\s?Eng\.?|M\.?\s?Eng\.?|B\.?\s?Tech\.?|M\.?\s?Tech\.?|B\.?Com\.?|B\.A\.|M\.A\.|B\.E\.|M\.S\.|B\.S\.|BA|MA|BE|BS|MS|Diploma|Certificate|High School Diploma)(?=[\s,.;:|)]|$)/;

  const trimP = (s) => clean(String(s).replace(/^[\s|,;:\-–—]+|[\s|,;:\-–—]+$/g, ''));
  const strong = (s) => s.split(/\s+\|\s+|\s+[–—]\s+|\s+-\s+|\s+@\s+|\s+at\s+|\t/).map(trimP).filter(Boolean);

  // Splits a section into entries, each starting around a line that carries dates.
  function entries(sec, isDate) {
    const idx = [];
    sec.forEach((l, i) => { if (!BULLET.test(l) && isDate(l)) idx.push(i); });
    const headerish = (l) => l && !BULLET.test(l) && l.length <= 90 && !/[.;]$/.test(l) && /^[A-Z0-9(]/.test(l);
    const out = [];
    let floor = 0;
    // If the section opens with a line before its first date line, entries are
    // laid out "name line, then date line"; otherwise the date line comes first.
    const lead = idx.length > 0 && idx[0] > 0;
    idx.forEach((i, k) => {
      const next = idx[k + 1] === undefined ? sec.length : idx[k + 1];
      const head = [];
      if (lead && i - 1 >= floor && headerish(sec[i - 1]) && !isDate(sec[i - 1])) head.push(sec[i - 1]);
      head.push(sec[i]);
      let j = i + 1;
      const nextHeadStart = lead && next < sec.length && next - 1 > i && headerish(sec[next - 1]) && !isDate(sec[next - 1]) ? next - 1 : next;
      if (j < nextHeadStart && headerish(sec[j]) && !isDate(sec[j]) && (sec[j].length <= 70 || / \| /.test(sec[j]))) { head.push(sec[j]); j++; }
      const body = [];
      for (; j < nextHeadStart; j++) {
        const l = sec[j];
        if (BULLET.test(l) || !body.length) body.push(l.replace(BULLET, ''));
        else body[body.length - 1] += ' ' + l;
      }
      out.push({ head, body });
      floor = nextHeadStart;
    });
    return out;
  }

  function dates(text) {
    const m = RANGE.exec(text);
    if (m) {
      const a = toYM(m[1]), b = toYM(m[2]);
      return { start: a.ym, end: b.ym, current: !b.ym, yearOnly: !!(a.yearOnly || b.yearOnly), rest: trimP(text.replace(m[0], ' ')) };
    }
    const l = LONE.exec(text);
    if (l) { const b = toYM(l[1]); return { start: '', end: b.ym, yearOnly: !!b.yearOnly, rest: trimP(text.replace(l[1], ' ')) }; }
    return { start: '', end: '', rest: text };
  }

  // stored: link addresses kept in the file behind linked text, which the text may not show.
  function parse(lines, stored = []) {
    lines = lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const notes = [];
    const top = [];
    const secs = { experience: [], education: [], skills: [], other: [] };
    let cur = null;
    for (const l of lines) {
      const hd = headingOf(l);
      if (hd) { cur = hd; continue; }
      (cur ? secs[cur] : top).push(l);
    }
    const all = lines.join('\n');
    const head = top.concat(lines.slice(0, 8)).join('\n');
    const personal = {}, links = {};

    const email = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(all);
    if (email) personal.email = email[0];

    for (const m of head.matchAll(/(?:\+?\d[\d ().\-]{7,}\d|\(\d{3}\)[\d ().\-]{6,}\d)/g)) {
      const digits = m[0].replace(/\D/g, '');
      if (digits.length >= 10 && digits.length <= 13 && !RANGE.test(m[0])) { personal.phone = clean(m[0]); break; }
    }

    const https = (u) => (/^https?:\/\//i.test(u) ? u : 'https://' + u).replace(/[.,;)]+$/, '');
    const behind = stored.join('\n');
    const LI = /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9\-_%]+/i;
    const li = LI.exec(all) || LI.exec(behind);
    const short = /(?:^|[\s|])in\/([A-Za-z0-9\-_%]{3,})(?=$|[\s|])/.exec(head);   // shown as "in/name"
    if (li) links.linkedin = https(li[0]);
    else if (short) links.linkedin = 'https://linkedin.com/in/' + short[1];
    const GH = /(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9\-_]+/i;
    const gh = GH.exec(all) || GH.exec(behind);
    if (gh) links.github = https(gh[0]);
    const tw = /(?:https?:\/\/)?(?:www\.)?(?:twitter|x)\.com\/[A-Za-z0-9_]+/i.exec(head);
    if (tw) links.twitter = https(tw[0]);
    const ig = /(?:https?:\/\/)?(?:www\.)?instagram\.com\/[A-Za-z0-9_.]+/i.exec(head);
    if (ig) links.instagram = https(ig[0]);
    for (const m of head.matchAll(/(?:https?:\/\/)?(?:www\.)?[a-z0-9\-]+(?:\.[a-z0-9\-]+)*\.(?:com|ca|dev|io|app|me|net|org|tech|xyz|ai|co|in|uk|site|page)(?:\/[^\s|,]*)?/gi)) {
      const before = head[m.index - 1];
      if (before === '@' || /[A-Za-z0-9._%+-]/.test(before || ' ') && head.slice(Math.max(0, m.index - 40), m.index + m[0].length).includes('@')) continue;
      // Profiles and mail providers are not a personal website.
      if (/^(?:https?:\/\/)?(?:www\.)?(?:(?:linkedin|github|twitter|instagram|x|gmail|outlook|hotmail)\.com|yahoo\.[a-z.]+)(?:\/|$)/i.test(m[0])) continue;
      links.website = https(m[0]);
      break;
    }

    for (const l of top.slice(0, 6)) {
      const seg = l.split(' | ').map(clean).find((s) => /^[A-Za-z][A-Za-z.'\-]*(?: [A-Za-z][A-Za-z.'\-]*){1,3}$/.test(s) && !headingOf(s) && !TITLE.test(s));
      if (!seg) continue;
      let words = seg.split(' ');
      if (seg === seg.toUpperCase()) words = words.map((w) => w[0] + w.slice(1).toLowerCase());
      personal.firstName = words[0];
      personal.lastName = words[words.length - 1];
      if (words.length === 3) personal.middleName = words[1];
      break;
    }

    const street = /\b\d{1,6}\s+[A-Za-z0-9.' ]{2,40}?\b(?:Street|St|Drive|Dr|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Way|Crescent|Cres|Court|Ct|Place|Pl|Terrace|Circle|Highway|Hwy)\b\.?/i.exec(head);
    if (street) personal.address1 = clean(street[0]);
    const postal = /\b([A-Z]\d[A-Z])[ -]?(\d[A-Z]\d)\b/.exec(head);
    if (postal) personal.postalCode = postal[1] + ' ' + postal[2];
    const place = /([A-Z][A-Za-z.'\-]+(?: [A-Z][A-Za-z.'\-]+){0,2}),\s*([A-Z]{2})\b(?:[ ,]+(?:[A-Z]\d[A-Z] ?\d[A-Z]\d|\d{5}))?(?:,?\s*(Canada|USA|United States|India|UK|United Kingdom))?/.exec(top.join('\n'));
    if (place) {
      personal.city = place[1];
      personal.province = PROV[place[2]] || place[2];
      if (place[3]) personal.country = place[3];
      else if (PROV[place[2]]) personal.country = 'Canada';
    }

    const skills = [];
    const seen = new Set();
    for (let l of secs.skills) {
      l = l.replace(BULLET, '');
      const colon = l.indexOf(':');
      if (colon > 0 && colon <= 32) l = l.slice(colon + 1);
      for (let s of l.split(/[,;|•·]|\s{2,}/)) {
        s = clean(s).replace(/\.$/, '');
        if (!s || s.length > 40 || s.split(' ').length > 4 || seen.has(s.toLowerCase())) continue;
        seen.add(s.toLowerCase());
        skills.push(s);
      }
    }

    const experience = entries(secs.experience, (l) => RANGE.test(l)).map((e) => {
      const d = dates(e.head.join(' | '));
      let location = '';
      let tokens = [];
      for (let part of strong(d.rest)) {
        const lm = LOC.exec(part);
        if (lm) { location = location || clean(lm[1]); part = trimP(part.slice(0, lm.index).replace(/[,(]\s*$/, '')); }
        if (!part) continue;
        const c = part.indexOf(', ');
        if (c > 0 && TITLE.test(part.slice(0, c)) !== TITLE.test(part.slice(c + 2))) tokens.push(trimP(part.slice(0, c)), trimP(part.slice(c + 2)));
        else tokens.push(part);
      }
      tokens = tokens.filter(Boolean);
      let title = tokens.find((t) => TITLE.test(t));
      let company = tokens.find((t) => t !== title);
      if (!title) { title = tokens[0] || ''; company = tokens[1] || ''; }
      if (d.yearOnly) notes.push(`Check the months for "${title || company}": the resume gave only years.`);
      if (!title || !company) notes.push(`Check the title and company for the job dated ${d.start || '?'}.`);
      return { title: title || '', company: company || '', location, start: d.start, end: d.end, description: e.body.join('\n') };
    });

    let eduBlocks = entries(secs.education, (l) => RANGE.test(l) || LONE.test(l));
    if (!eduBlocks.length && secs.education.length) {
      eduBlocks = entries(secs.education, (l) => SCHOOL.test(l));
    }
    const education = eduBlocks.map((e) => {
      const text = e.head.concat(e.body).join(' | ');
      const d = dates(e.head.join(' | '));
      const pieces = (t) => strong(t).flatMap((p) => p.split(/,\s+/)).map(trimP).filter(Boolean);
      // The school is often on the line under the degree: "University | City | GPA".
      const school = pieces(d.rest).find((p) => SCHOOL.test(p))
        || pieces(e.body[0] || '').find((p) => SCHOOL.test(p) && p.length <= 60) || '';
      const dm = DEGREE.exec(d.rest) || DEGREE.exec(text);
      let degree = dm ? clean(dm[0]) : '';
      let field = '';
      if (dm) {
        let after = (DEGREE.exec(d.rest) ? d.rest : text).slice(dm.index + dm[0].length);
        // "Master's in Computer Science": the part after "in" is the field.
        const inAt = degree.indexOf(' in ');
        if (inAt > 0) { after = degree.slice(inAt) + after; degree = degree.slice(0, inAt); }
        const fm = /^\s*(?:\([^)]*\)\s*)?(?:in\s|,|:|-|–)?\s*([A-Z][A-Za-z&()\/ ]{2,60}?)(?=\s*(?:\||,|;|$|\bGPA\b|\bCGPA\b|\d))/.exec(after);
        if (fm && !SCHOOL.test(fm[1])) field = clean(fm[1]);
      }
      const gpa = /\bC?GPA\b[:\s]*([\d.]+(?:\s*\/\s*[\d.]+)?)/i.exec(text);
      if (!degree) notes.push(`Check the degree for ${school || 'one school'}.`);
      if (d.yearOnly) notes.push(`Check the months for ${school || 'your education'}: the resume gave only years.`);
      return { school, degree, field, start: d.start, end: d.end, gpa: gpa ? clean(gpa[1]) : '' };
    }).filter((e) => e.school || e.degree);

    if (!personal.firstName) notes.push('Your name was not found: add it under Personal details.');
    if (!personal.email) notes.push('No email address was found.');
    if (!personal.phone) notes.push('No phone number was found.');
    if (!personal.address1) notes.push('No street address was found: most resumes leave it out, so add it if forms ask for it.');
    if (secs.experience.length && !experience.length) notes.push('The work experience section could not be read: add your jobs by hand.');
    if (secs.education.length && !education.length) notes.push('The education section could not be read: add your schools by hand.');
    if (!secs.skills.length) notes.push('No skills section was found.');

    return { draft: { personal, links, education, experience, skills }, notes };
  }

  const api = { readFile, parse };
  globalThis.FillupResume = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
