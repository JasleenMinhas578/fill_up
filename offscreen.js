// Fillup's hidden AI page. Holds the local model and answers requests from the
// profile page and the background. Nothing here touches the network except the
// model download inside lib/ai.js.
import * as AI from './lib/ai.js';

const tell = (msg) => chrome.runtime.sendMessage(Object.assign({ type: 'fillup-ai-event' }, msg)).catch(() => {});

AI.onIdle(() => tell({ event: 'idle' }));

chrome.runtime.onMessage.addListener((msg, sender, send) => {
  if (!msg || msg.type !== 'fillup-ai' || msg.target !== 'offscreen' || sender.id !== chrome.runtime.id) return;
  (async () => {
    switch (msg.op) {
      case 'status': return AI.status();
      case 'load': await AI.load((p, text) => tell({ event: 'progress', p, text })); return {};
      case 'unload': await AI.unload(); return {};
      case 'remove': await AI.remove(); return {};
      case 'suggestSkills': return { skills: await AI.suggestSkills(String(msg.text || '')) };
      case 'mapQuestions': return { map: await AI.mapQuestions(msg.questions || [], msg.choices || []) };
      case 'draft': return { text: await AI.draftAnswer(String(msg.question || ''), String(msg.context || '')) };
      default: throw new Error('Unknown request: ' + msg.op);
    }
  })().then((r) => send(Object.assign({ ok: true }, r)), (e) => send({ ok: false, error: String((e && e.message) || e) }));
  return true;
});
