// Fillup's local AI model. It runs on this computer's GPU through WebLLM.
// The only network use is the one-time download of the model's weights from
// Hugging Face; nothing about the person is ever sent. Prompts and
// answers stay in this page's memory.
import * as webllm from './web-llm/index.js';

// The 16-bit build is smaller and faster; the 32-bit one is the fallback for
// graphics processors without 16-bit shader support.
const MODELS = { f16: 'Qwen3-0.6B-q4f16_1-MLC', f32: 'Qwen3-0.6B-q4f32_1-MLC' };

// The model's program file (WebAssembly) ships inside the extension, in lib/models,
// so no code is ever downloaded. Only the model's weights, which are data, come
// from Hugging Face.
const LIBS = { 'Qwen3-0.6B-q4f16_1-MLC': 'Qwen3-0.6B-q4f16_1_cs1k-webgpu.wasm', 'Qwen3-0.6B-q4f32_1-MLC': 'Qwen3-0.6B-q4f32_1_cs1k-webgpu.wasm' };
const libUrl = (id) => chrome.runtime.getURL('lib/models/' + LIBS[id]);
const APP = Object.assign({}, webllm.prebuiltAppConfig, {
  model_list: webllm.prebuiltAppConfig.model_list.filter((m) => LIBS[m.model_id]).map((m) => Object.assign({}, m, { model_lib: libUrl(m.model_id) })),
});
const IDLE_MS = 30 * 60 * 1000;

let engine = null;
let loading = null;
let idleTimer = null;
let modelId = null;
let idleListener = null;

export function onIdle(fn) { idleListener = fn; }

async function pickModel() {
  if (modelId) return modelId;
  if (!navigator.gpu) throw new Error('This browser cannot run the model: WebGPU is not available.');
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No graphics processor that can run the model was found on this computer.');
  modelId = adapter.features.has('shader-f16') ? MODELS.f16 : MODELS.f32;
  return modelId;
}

export async function status() {
  try {
    const id = await pickModel();
    return { supported: true, model: id, downloaded: await webllm.hasModelInCache(id, APP), loaded: !!engine };
  } catch (e) {
    return { supported: false, reason: e.message, downloaded: false, loaded: false };
  }
}

// The model is freed after 30 minutes without use, to give memory back.
function touch() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { unload().then(() => idleListener && idleListener()); }, IDLE_MS);
}

// Downloads the model the first time, then loads it into memory.
export async function load(onProgress) {
  if (engine) { touch(); return; }
  if (!loading) {
    loading = pickModel()
      .then(async (id) => {
        const lib = await fetch(libUrl(id), { method: 'HEAD' }).catch(() => null);
        if (!lib || !lib.ok) throw new Error(`The model's program file is missing from this copy of Fillup (lib/models/${LIBS[id]}). See "Setting up the AI model" in the README.`);
        return webllm.CreateMLCEngine(id, { appConfig: APP, initProgressCallback: (p) => onProgress && onProgress(p.progress, p.text) });
      })
      .then((e) => { engine = e; loading = null; touch(); }, (err) => { loading = null; throw err; });
  }
  return loading;
}

export async function unload() {
  clearTimeout(idleTimer);
  const e = engine;
  engine = null;
  if (e) { try { await e.unload(); } catch (err) { /* already gone */ } }
}

export async function remove() {
  await unload();
  for (const id of Object.values(MODELS)) {
    try { await webllm.deleteModelAllInfoInCache(id, APP); } catch (err) { /* not downloaded */ }
  }
}

const stripThink = (t) => String(t || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();

function parseJson(text) {
  const t = stripThink(text);
  try { return JSON.parse(t); } catch (e) { /* fall through to a lenient read */ }
  const m = /\{[\s\S]*\}/.exec(t);
  if (m) { try { return JSON.parse(m[0]); } catch (e) { /* not JSON */ } }
  return null;
}

async function ask(system, user, schema, maxTokens) {
  await load();
  touch();
  const res = await engine.chat.completions.create({
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    temperature: 0.2,
    max_tokens: maxTokens,
    response_format: { type: 'json_object', schema: JSON.stringify(schema) },
    extra_body: { enable_thinking: false },
  });
  return parseJson(res.choices[0].message.content);
}

// Proposes skills shown by a person's experience. Returns plain strings; the
// caller decides which to show and the person decides which to keep.
export async function suggestSkills(text) {
  const schema = {
    type: 'object',
    properties: { skills: { type: 'array', items: { type: 'string' }, maxItems: 30 } },
    required: ['skills'],
  };
  const out = await ask(
    'You list the professional skills that a resume clearly shows. Reply with JSON only, in the form {"skills": ["..."]}. '
      + 'Give up to 30 distinct skills: programming languages, frameworks, tools, cloud services, methods, and a few soft skills. '
      + 'Use short standard names such as "Docker", "REST APIs", "Team leadership". Do not include anything the text does not support.',
    'Resume experience:\n' + text.slice(0, 6000),
    schema, 500);
  const list = out && Array.isArray(out.skills) ? out.skills : [];
  return list.map((s) => String(s).trim()).filter((s) => s && s.length <= 40);
}

// Matches form questions Fillup's rules did not recognise to the person's saved
// details. The model only names which detail answers a question; the caller
// inserts the value, so the model cannot invent an answer.
// questions: strings. choices: [{ id, label }]. Returns [{ q: index, id }].
export async function mapQuestions(questions, choices) {
  if (!questions.length || !choices.length) return [];
  const ids = choices.map((c) => c.id);
  const schema = {
    type: 'object',
    properties: {
      answers: {
        type: 'array',
        items: { type: 'object', properties: { q: { type: 'integer' }, id: { type: 'string', enum: ids.concat('none') } }, required: ['q', 'id'] },
      },
    },
    required: ['answers'],
  };
  const out = await ask(
    'You match questions from a job application form to the applicant\'s saved details. '
      + 'For each question, give the id of the saved detail that directly answers it, or "none". '
      + 'Use "none" whenever you are unsure: a wrong answer is worse than no answer. '
      + 'Reply with JSON only, in the form {"answers": [{"q": 1, "id": "..."}]}.',
    'Saved details:\n' + choices.map((c) => `${c.id}: ${c.label}`).join('\n')
      + '\n\nForm questions:\n' + questions.map((q, i) => `${i + 1}. ${String(q).slice(0, 160)}`).join('\n'),
    schema, 40 + questions.length * 24);
  const seen = new Set();
  const result = [];
  for (const a of (out && Array.isArray(out.answers) ? out.answers : [])) {
    const q = Number(a.q) - 1;
    if (!Number.isInteger(q) || q < 0 || q >= questions.length || seen.has(q)) continue;
    if (!ids.includes(a.id)) continue;
    seen.add(q);
    result.push({ q, id: a.id });
  }
  return result;
}

// Drafts a short first-person answer to an open question from the person's own
// experience. The person edits it before anything is put on the page.
export async function draftAnswer(question, context) {
  await load();
  touch();
  const res = await engine.chat.completions.create({
    messages: [
      { role: 'system', content: 'You help a job applicant answer a question on an application form. Write 3 to 5 plain sentences in the first person, '
        + 'using only facts from their profile. Do not invent employers, numbers, dates or skills. No greeting, no heading, no list.' },
      { role: 'user', content: `Profile:\n${context.slice(0, 5000)}\n\nQuestion: ${question.slice(0, 400)}` },
    ],
    temperature: 0.5,
    max_tokens: 260,
    extra_body: { enable_thinking: false },
  });
  return stripThink(res.choices[0].message.content);
}
