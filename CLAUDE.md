# Fillup

Chrome MV3 extension that fills job applications from a profile encrypted in the browser. It never submits. Plain JavaScript with no build step, no package.json and no bundler.

## Layout
- `manifest.json`: permissions are activeTab, scripting and storage; offscreen is optional, requested when the AI model is downloaded. No host permissions and no declared content scripts.
- `background.js`: service worker. Injects `content/*` into the active tab on click or Alt+Shift+F, and routes messages.
- `content/rules.js` (field matching, also `require`d by Node tests), `content/filler.js` (fills the page), `content/panel.js` (report panel in a closed shadow root).
- `lib/vault.js`: IndexedDB store, AES-GCM with a PBKDF2 key. The key lives in `chrome.storage.session`.
- `lib/resume.js`: reads PDF (vendored pdf.js) and DOCX resumes. `lib/schema.js`: Zod validation of profile data.
- `lib/ai.js`, `lib/ai-client.js`, `offscreen.*`: optional on-device model (web-llm, weights from Hugging Face).
- `options.*`: profile editor, vault, backups and settings. `lib/theme.js`: light, dark and system themes.
- `practice/`: a bundled fake job form for trying Fillup and for the tests.
- Vendored, so don't edit: `lib/pdfjs`, `lib/web-llm`, `lib/zod.js`, `lib/models`.

## Commands
- Tests (Playwright installed globally, so no `node_modules` ends up in the folder Chrome loads):
  `npm i -g playwright@1.65.1 && playwright install chromium`, then
  `NODE_PATH="$(npm root -g)" node test/run.js` (also `test/extension.js`, `test/security.js`, `test/screenshots.js`).
- Build the store zip: `bash scripts/build.sh` → `dist/fillup-<version>.zip`.
- There's no lint or type check in the repo.

## Conventions
- Each script is an IIFE that sets one global (`Vault`, `__fillup`, `__fillupPanel`) and guards against loading twice.
- Never use `innerHTML` with page or profile data. Content scripts run on hostile pages.
- Keep permissions minimal, and add nothing to `connect-src`.
- Plain-English UI copy and comments. Attacks from hostile pages are tested in `test/security.js`.
- Don't put files starting with `_` anywhere in the repo, because Chrome refuses to load the unpacked folder.
