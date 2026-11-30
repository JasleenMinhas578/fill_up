// Fillup background: runs a fill when the toolbar button (or Alt+Shift+F) is used,
// and relays the report panel's buttons. It has no network code. The optional AI
// model lives in a hidden page (offscreen.html), which is the only part that
// downloads anything.
importScripts('lib/vault.js', 'content/rules.js', 'lib/zod.js', 'lib/schema.js', 'lib/ai-client.js');

const PRACTICE = chrome.runtime.getURL('practice/index.html');
const isPractice = (url) => !!url && url.startsWith(PRACTICE);

chrome.runtime.onInstalled.addListener((d) => {
  if (d.reason === 'install') chrome.runtime.openOptionsPage();
});

chrome.action.onClicked.addListener((tab) => {
  fill({ id: tab.id, url: tab.url }).catch((e) => flag(tab.id, 'Fillup hit a problem: ' + (e && e.message ? e.message : e)));
});

function flag(tabId, title) {
  chrome.action.setBadgeBackgroundColor({ color: '#b9423a', tabId });
  chrome.action.setBadgeText({ text: '!', tabId });
  chrome.action.setTitle({ title, tabId });
}

// ---------- running Fillup's code in a page ----------

// Calls globalThis.__fillup[fn] (or __fillupPanel when fn starts with "panel.")
// in the page. where: { id, url }. frames: 'all' or a frame id.
// The test application is an extension page, where scripts cannot be
// injected, so it loads Fillup's scripts itself and is reached by message.
async function pageCall(where, frames, fn, args) {
  args = args || [];
  if (isPractice(where.url)) {
    const result = await chrome.runtime.sendMessage({ type: 'fillup-practice', tabId: where.id, fn, args });
    return [{ frameId: 0, result }];
  }
  const target = { tabId: where.id };
  if (frames === 'all') target.allFrames = true;
  else target.frameIds = [frames || 0];
  return chrome.scripting.executeScript({
    target,
    func: (name, a) => {
      const panel = name.startsWith('panel.');
      const obj = panel ? globalThis.__fillupPanel : globalThis.__fillup;
      const m = panel ? name.slice(6) : name;
      return obj && obj[m] ? obj[m](...a) : null;
    },
    args: [fn, args],
  });
}

async function loadScripts(where, frames, files) {
  if (isPractice(where.url)) return;
  const target = { tabId: where.id };
  if (frames === 'all') target.allFrames = true;
  await chrome.scripting.executeScript({ target, files });
}

// ---------- a fill ----------

// Without the "tabs" permission an extension page's address may be hidden, so
// ask the test application directly whether this tab is it.
async function resolve(where) {
  if (where.url) return where;
  const r = await chrome.runtime.sendMessage({ type: 'fillup-practice', tabId: where.id, fn: 'ping' }).catch(() => null);
  return r && r.practice ? Object.assign({}, where, { url: PRACTICE }) : where;
}

async function fill(where) {
  where = await resolve(where);
  const st = await Vault.status();
  if (!st.exists || !st.unlocked) {
    chrome.runtime.openOptionsPage();
    return;
  }
  const profile = await Vault.getProfile();
  // Answers saved under a prompt instead of a question (by version 1.0.1 and earlier
  // on Workday) would fill every dropdown with the same answer: drop them.
  const kept = (profile.custom || []).filter((c) => !FillupRules.isPlaceholderLabel(c.q));
  if (kept.length !== (profile.custom || []).length) {
    profile.custom = kept;
    await editProfile(async () => {
      const fresh = await Vault.getProfile();
      fresh.custom = (fresh.custom || []).filter((c) => !FillupRules.isPlaceholderLabel(c.q));
      await saveProfile(fresh);
    });
  }
  let resume = null;
  if (profile.defaultResumeId) {
    try { resume = await Vault.getResume(profile.defaultResumeId); } catch (e) { resume = null; }
  }
  const data = { profile, resume, runId: crypto.randomUUID() };
  const files = ['content/rules.js', 'content/filler.js'];

  let frames;
  try {
    await loadScripts(where, 'all', files);
    frames = await pageCall(where, 'all', 'run', [data]);
  } catch (e) {
    try {
      // A frame Fillup can't reach makes the all-frames call fail even when the page
      // itself was filled. Take that fill's report rather than filling a second time,
      // which would press "Add" again and repeat every search.
      const done = await pageCall(where, 0, 'lastReport', [data.runId]).catch(() => null);
      if (done && done[0] && done[0].result) frames = done;
      else {
        await loadScripts(where, 0, files);
        frames = await pageCall(where, 0, 'run', [data]);
      }
    } catch (e2) {
      // Browser pages (chrome://, the Web Store) can't be filled: open the profile
      // instead, so the click still leads somewhere.
      flag(where.id, 'Fillup cannot run on this page');
      chrome.runtime.openOptionsPage();
      return;
    }
  }
  chrome.action.setBadgeText({ text: '', tabId: where.id });

  const report = { items: [], already: 0, theme: (await chrome.storage.local.get('fillupTheme')).fillupTheme || 'system' };
  for (const f of frames || []) {
    if (!f.result) continue;
    report.already += f.result.already || 0;
    for (const it of f.result.items) report.items.push(Object.assign({ frameId: f.frameId }, it));
  }
  const top = (frames || []).find((f) => f.frameId === 0 && f.result);
  if (!report.items.length && !report.already && top && top.result.frame) report.frame = String(top.result.frame);
  await loadScripts(where, 0, ['content/panel.js']);
  await pageCall(where, 0, 'panel.show', [report]);
  await chrome.storage.local.set(isPractice(where.url) ? { fillupPracticed: true } : { fillupFilledReal: true });
  await aiPass(where, report, profile).catch(() => {});
}

// ---------- the optional local AI model ----------

let opening = null;
// The hidden AI page needs the "offscreen" permission, asked for only when the
// person downloads the model on the profile page.
const NO_MODEL = 'Download the AI model first: open your profile page, then the AI model section.';
const aiAllowed = () => chrome.permissions.contains({ permissions: ['offscreen'] });
// A fill only asks the model once it has been downloaded, so it never opens the AI page for nothing.
const aiReady = async () => (await aiAllowed()) && !!(await chrome.storage.local.get('fillupAiDownloaded')).fillupAiDownloaded;

async function openAI() {
  if (!(await aiAllowed())) throw new Error(NO_MODEL);
  const pages = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (pages.length) return;
  if (!opening) {
    opening = chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['WORKERS'],
      justification: "Runs Fillup's optional AI model on this computer.",
    }).catch((e) => { if (!/single offscreen/i.test(String(e && e.message))) throw e; })
      .finally(() => { opening = null; });
  }
  await opening;
}

async function askAI(op, extra) {
  await openAI();
  return FillupAI.ask(op, extra);
}

const panelSay = (where, text) => pageCall(where, 0, 'panel.say', [text]).catch(() => {});

// After the rules have run: questions they did not know go to the local model,
// which names the saved detail that answers each one. Its answers are always
// put in "to check". Skipped quietly unless the model is already downloaded.
async function aiPass(where, report, profile) {
  // Long answer boxes (descriptions, essays) are for drafts the person asks for, not
  // for a short saved answer such as "Yes".
  const unknown = report.items.filter((i) => i.status === 'none' && i.unknown && !i.long).slice(0, 20);
  if (!unknown.length || !(await aiReady())) return;
  const choices = FillupRules.aiChoices(profile);
  if (!choices.length) return;
  const st = await askAI('status');
  if (!st.supported || !st.downloaded) return;
  await panelSay(where, `Asking your local AI about ${unknown.length} question${unknown.length === 1 ? '' : 's'} Fillup did not know…`);
  let map;
  try {
    map = (await askAI('mapQuestions', { questions: unknown.map((i) => i.label), choices: choices.map((c) => ({ id: c.id, label: c.label })) })).map || [];
  } catch (e) {
    await panelSay(where, 'The local AI could not run: ' + e.message);
    return;
  }
  let filled = 0;
  for (const { q, choice: c } of FillupRules.applyAiMap(map, unknown.length, choices)) {
    const it = unknown[q];
    const [res] = await pageCall(where, it.frameId || 0, 'fillOne', [it.fid, c.value, { status: 'check', key: c.key || '' }]).catch(() => [null]);
    const out = res && res.result;
    if (!out || !out.ok) continue;
    it.status = 'check';
    it.detail = out.shown + ' (AI suggestion)';
    it.cat = c.cat;
    filled++;
  }
  if (filled) {
    await pageCall(where, 0, 'panel.update', [report, `Your local AI answered ${filled} more question${filled === 1 ? '' : 's'}. They are under "to check".`]).catch(() => {});
  } else {
    await panelSay(where, 'Your local AI could not match the questions Fillup did not know to your profile.');
  }
}

// The profile page asks for the AI page to be opened; the AI page reports when it went idle.
chrome.runtime.onMessage.addListener((msg, sender, send) => {
  if (!msg || sender.id !== chrome.runtime.id) return;
  if (msg.type === 'fillup-ai-open') {
    openAI().then(() => send({ ok: true }), (e) => send({ ok: false, error: String(e && e.message ? e.message : e) }));
    return true;
  }
  if (msg.type === 'fillup-ai-event' && msg.event === 'idle' && chrome.offscreen) chrome.offscreen.closeDocument().catch(() => {});
});

// ---------- the report panel's buttons ----------

chrome.runtime.onMessage.addListener((msg, sender, send) => {
  if (!msg || msg.type !== 'fillup' || !sender.tab || sender.id !== chrome.runtime.id) return;
  const where = { id: sender.tab.id, url: sender.url || sender.tab.url };
  (async () => {
    switch (msg.action) {
      case 'fill':
        await fill(where);
        return { ok: true };
      case 'options':
        chrome.runtime.openOptionsPage();
        return { ok: true };
      case 'undo':
        await pageCall(where, 'all', 'undo');
        return { ok: true };
      case 'jump':
        await pageCall(where, msg.frameId || 0, 'jump', [msg.fid]);
        return { ok: true };
      case 'confirm':
        await pageCall(where, msg.frameId || 0, 'confirm', [msg.fid]);
        return { ok: true };
      case 'fillOne': {
        const [res] = await pageCall(where, msg.frameId || 0, 'fillOne', [msg.fid, String(msg.value || ''), { key: msg.key || '' }]);
        const out = (res && res.result) || { ok: false, why: 'Click the Fillup icon again.' };
        if (out.ok && msg.remember && msg.label) out.remembered = await remember(msg, out);
        return out;
      }
      case 'draft': {
        if (!(await aiReady())) return { ok: false, why: NO_MODEL };
        const st = await askAI('status');
        if (!st.supported) return { ok: false, why: st.reason };
        if (!st.downloaded) return { ok: false, why: NO_MODEL };
        const r = await askAI('draft', { question: String(msg.question || ''), context: FillupRules.profileText(await Vault.getProfile()) });
        return r.text ? { ok: true, text: r.text } : { ok: false, why: 'The AI returned an empty draft. Try again.' };
      }
      case 'report': {
        const frames = await pageCall(where, 'all', 'describePage');
        const place = isPractice(where.url) ? 'the test application' : new URL(where.url || 'https://unknown').hostname;
        const text = `Fillup ${chrome.runtime.getManifest().version} problem report for ${place}\n(control structure only, no typed values)\n\n`
          + frames.map((f) => f.result).filter(Boolean).join('\n');
        return { ok: true, text };
      }
      case 'learn': {
        const frames = await pageCall(where, 'all', 'collectTyped');
        const typed = frames.flatMap((f) => f.result || []);
        return editProfile(async () => {
          const profile = await Vault.getProfile();
          let saved = 0;
          for (const t of typed) {
            // The page controls these, so they pass the same checks as the profile page.
            const rq = FillupSchema.check('answer.q', t.q), ra = FillupSchema.check('answer.a', t.a);
            if (!rq.ok || !ra.ok || !rq.value || !ra.value || FillupRules.isPlaceholderLabel(rq.value)) continue;
            const q = FillupRules.norm(rq.value);
            if (!q) continue;
            const old = profile.custom.find((c) => FillupRules.norm(c.q) === q);
            if (old) {
              if (old.a === ra.value) continue;
              old.a = ra.value;
            } else {
              profile.custom.push({ q: rq.value, a: ra.value });
            }
            saved++;
          }
          if (saved) await saveProfile(profile);
          return { ok: true, saved };
        });
      }
      default:
        return { ok: false };
    }
  })().then(send, (e) => send({ ok: false, error: String(e && e.message ? e.message : e) }));
  return true;
});

// An answer typed in the panel with "Remember" ticked. A field asking for a known
// profile detail is saved as that detail, so every form gets it. Dates stay as
// answers to the question, because forms ask for them in pieces.
function remember(msg, out) {
  return editProfile(async () => {
    const profile = await Vault.getProfile();
    const value = String(out.shown || msg.value).replace(/ \(the form shows an error here\)$/, '');
    const area = { 'About you': 'personal', 'Contact and address': 'personal', Links: 'links',
      'Voluntary disclosures': 'common', 'Application questions': 'common' }[FillupRules.category(msg.key || '')];
    let said;
    if (msg.key && area && !FillupRules.DATE_KEYS.has(msg.key) && msg.key !== 'fullName') {
      // The same rules as the profile page: a wrong-looking value fills this page but is not saved.
      profile[area] = profile[area] || {};
      const rule = FillupSchema.ruleFor(msg.key);
      const r = rule ? FillupSchema.check(rule, value, profile[area]) : { ok: true, value };
      if (!r.ok) { out.notSaved = r.message; return null; }
      profile[area][msg.key] = r.value;
      said = FillupRules.friendly(msg.key);
    } else {
      // "Select One Required" and the like would match every such field on every form.
      if (FillupRules.isPlaceholderLabel(msg.label)) { out.notSaved = 'This question has no clear wording on the page, so the answer was filled but not saved.'; return null; }
      const r = FillupSchema.check('answer.a', value);
      if (!r.ok) { out.notSaved = r.message; return null; }
      const q = FillupRules.norm(msg.label);
      const old = profile.custom.find((c) => FillupRules.norm(c.q) === q);
      if (old) old.a = r.value; else profile.custom.push({ q: msg.label.slice(0, 300), a: r.value });
      said = 'answer';
    }
    await saveProfile(profile);
    return said;
  });
}

// Profile edits run one at a time, each on a fresh read, so two saves at once
// can't overwrite each other.
let profileEdits = Promise.resolve();
function editProfile(fn) {
  const done = profileEdits.then(fn);
  profileEdits = done.catch(() => {});
  return done;
}

// Saves, then tells an open profile page to show the new data.
async function saveProfile(profile) {
  await Vault.saveProfile(profile);
  chrome.runtime.sendMessage({ type: 'fillup-profile-changed' }).catch(() => {});
}
