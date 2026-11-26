# Local Job Application Autofill Extension: Plan

Status: plan, nothing built yet
Date: 2026-11-26

## 1. Goal

A browser extension that fills job application forms in one click from a profile stored only in the person's browser. A small AI model running on the person's own GPU handles question wordings that fixed rules cannot. The person reviews and submits the form themselves.

Who it is for: job seekers, new graduates first, who retype the same details into every company's application form.

## 2. Hard rules

These are requirements, not preferences. Every design choice is checked against them.

| # | Rule | How it is enforced |
|---|------|--------------------|
| 1 | Nothing leaves the device | No servers, accounts, analytics or sync. Extension pages use the content security policy `connect-src 'self'`. A build check fails if network calls appear in the code. |
| 2 | Never submits | The code only writes to form fields. It never clicks Submit, Next, Apply or any button that advances the form. |
| 3 | Never guesses | A field is filled only when it matches a stored detail with enough confidence. Otherwise it is left empty and reported. |
| 4 | Runs only on request | Nothing happens on a page until the person clicks the fill button or uses the shortcut. |

Unavoidable outside contact:

- **Model download:** the weights are fetched once. Strict mode avoids this by loading a model file the person downloaded themselves.
- **The job site:** when the person submits, their details go to the employer. This is their action.
- **Extension updates:** handled by the browser, carrying no profile data.

## 3. Features

### 3.1 Profile, stored once

- Personal details: name, email, phone, address, links (LinkedIn, GitHub, portfolio).
- Work experience, education, skills, certifications, languages.
- Encrypted in the browser's IndexedDB with a passphrase-derived key (Web Crypto API).
- Editable at any time. Several profiles per person are supported.
- Backup: export to and import from an encrypted file, because clearing the browser erases local data.

### 3.2 Common questions

A built-in list of questions that nearly every company asks. The person answers each once. Every answer is optional.

- Work authorization, sponsorship needed
- Gender, race/ethnicity, veteran status, disability
- Age 18 or over, willing to relocate, earliest start date
- Salary expectation, notice period
- How did you hear about us, previously employed here

Each question has known phrasings ("Are you legally entitled to work in Canada?" and "Do you have the right to work in this country?" are the same question). Unknown phrasings go to the model (section 5). For dropdowns, the stored answer is matched to the closest option on that form ("Decline to self-identify", "Prefer not to say").

### 3.3 One-click fill, on any site

- One toolbar button or keyboard shortcut fills the current page.
- Works from what is on the page, with no list of supported sites.
- Confident matches are filled directly. Uncertain ones are filled and highlighted.
- Undo restores the page's fields to their state before the fill.
- Multi-page forms: the person clicks fill again on each page.

### 3.4 Report after each fill

A side panel with three lists. Clicking an item jumps to the field.

| List | Meaning |
|------|---------|
| Filled | Matched with high confidence |
| Check | Filled, but the match was uncertain |
| Not filled | Reason shown: no stored answer, unrecognized field, or unsupported widget |

### 3.5 Skills search

Some forms (Workday, used by TD and other large employers) have a skills box where you type, wait for suggestions and pick one. The extension does this for each stored skill, choosing the closest suggestion ("JS" to "JavaScript"). Skills with no match are reported.

### 3.6 Résumés

- **Import:** upload a PDF or Word résumé. It is parsed in the browser. The model drafts a profile, asks about unclear items (missing end date, two phone numbers), and the person confirms before anything is saved.
- **Library:** keep several résumés ("Data analyst", "Software dev") and choose which to attach per application.
- **Tailored upload:** add a new résumé from the fill panel. The extension asks whether to update the profile or only attach the file.
- **Re-import:** a new résumé shows differences against the saved profile instead of overwriting it.

### 3.7 Learning from use

When the person types an answer into a field the extension could not fill, it offers to save that answer for next time.

### 3.8 Open questions (later)

For free-text questions ("Why do you want this role?"), the model drafts an answer from the profile. The person edits it before it is inserted. Off by default.

## 4. Architecture

```
Job application page
        ^
        |  field descriptions up, values down
        v
+--------------------- Extension (on device) ----------------------+
|  Content script   -- scans fields, writes values, never clicks   |
|        |                                                         |
|  Field mapper     -- rules -> embeddings -> LLM                  |
|     ^        ^                                                   |
|  Profile   Model host (offscreen page: embeddings + WebLLM)      |
|  vault                                                           |
|        |                                                         |
|  Side panel       -- report, profile editor, résumé library      |
+------------------------------------------------------------------+
```

| Part | Runs in | Job |
|------|---------|-----|
| Content script | The job page | Scan fields (including iframes and shadow DOM), write values, fire the events React and Angular forms need |
| Service worker | Background | Route messages, manage the model's lifetime |
| Model host | Offscreen document | Hold the models on the GPU; survives longer than the service worker |
| Profile vault | IndexedDB | Encrypted profile, answers, résumés, mapping cache |
| Side panel | Extension page | Report, profile editor, résumé import, settings |

Stack: Manifest V3, TypeScript, WXT (one codebase for Chrome, Edge and Firefox), WebLLM for the language model, Transformers.js for embeddings, pdf.js for PDF parsing.

## 5. How a field gets its answer

Each field goes down this list and stops at the first step that resolves it.

1. **Cache:** this site and form were seen before, so reuse the saved mapping.
2. **Rules:** standard `autocomplete` attributes, input types and keyword matches. Covers name, email, phone and address.
3. **Embeddings:** compare the field's label to the known phrasings by meaning. Covers most reworded common questions in milliseconds.
4. **Language model:** remaining fields are sent in one batch. The model returns JSON (field, profile key, confidence), with the shape forced by a JSON schema.
5. **Unresolved:** left empty and reported.

The model only decides which stored detail a field wants. Code inserts the stored value, so the model cannot invent a phone number or an answer.

## 6. Models

| Job | Model | Size |
|-----|-------|------|
| Meaning match | Small embedding model | About 30–100 MB (estimate) |
| Mapping, dropdown choice, résumé reading | Qwen3 through WebLLM, 4-bit | See tiers |

| Tier | Model | Download | For |
|------|-------|----------|-----|
| Light | Qwen3 0.6B | About 500 MB | Older laptops, integrated graphics |
| Default | Qwen3 1.7B | About 1–1.5 GB (estimate) | Most machines |
| Quality | Qwen3 4B or Llama 3.2 3B | About 2–3 GB (estimate) | Résumé import on a good GPU |

- The extension checks the GPU and suggests a tier. The person can change it.
- Optional backend: Ollama on localhost, for people who want a larger model.
- Chrome's built-in Gemini Nano: possible backend, off by default, because Google controls the model and its updates.
- All backends sit behind one interface (`mapFields`, `extractProfile`, `draftAnswer`), so the model can be swapped by configuration.

**Open decision:** the Qwen3 choice is a starting pick. It gets confirmed in phase 3 by testing the tiers on 20–30 real application forms.

### Memory rule

- Models load only when a fill or import needs them.
- A model stays loaded for 30 minutes after its last use, then unloads to free RAM and GPU memory. The timeout is a setting.
- Reloading reads from the local cache, with no new download.
- Machines without a usable GPU run rules and embeddings only.

## 7. Build phases

| Phase | Delivers | Done when |
|-------|----------|-----------|
| 1. Vault and profile | Encrypted storage, profile editor, common questions, résumé library, backup | A profile survives a browser restart and a backup restores it |
| 2. Generic fill | Scanner, rules, one-click fill, undo, report panel | Basic fields fill correctly on 10 different sites, with no model |
| 3. Models | Embedding match, WebLLM mapping, cache, 30-minute unload, model test set | Reworded common questions map correctly on the test forms; memory is freed after the timeout |
| 4. Résumé import | PDF and Word parsing, draft profile, clarifying questions, diff on re-import | A résumé becomes a confirmed profile in under 5 minutes |
| 5. Hard widgets | Workday adapter with skills search, custom dropdowns, date pickers | A full TD application fills except for manual-only fields |
| 6. Reach | Greenhouse, Lever and Ashby adapters, Firefox build, open-question drafts | Works in Firefox; adapters pass their test forms |

Phases 1 and 2 give a usable tool on their own.

## 8. Testing

- **Saved test forms:** local copies of real application pages, so tests run offline and repeatably.
- **Mapping accuracy:** a labeled set of fields and correct answers, scored per model tier.
- **No-network check:** automated test that a full fill triggers zero outbound requests.
- **No-submit check:** automated test that no button is clicked during a fill.
- **Offline run:** everything works with the network disconnected after the model is installed.

## 9. Risks and limits

| Risk | Effect | Response |
|------|--------|----------|
| Custom widgets differ per site | Some fields cannot be filled generically | Report them; add adapters for the most common platforms |
| Small model misreads résumés | Wrong draft profile | Confirm step is required; quality tier or Ollama for better results |
| Small model mis-maps a field | Wrong answer in a field | Confidence threshold, highlighted "Check" list, undo |
| Weak or missing GPU | Model cannot run | Fall back to rules and embeddings |
| Sites change their forms | Adapters and cache go stale | Cache keyed by form signature; generic engine as fallback |
| Browser data cleared | Profile lost | Encrypted backup file, with a reminder to export |
| Captchas, signatures | Cannot be automated | Left to the person, by design |
| Site terms on automation | Some sites restrict automated tools | Fill only on the person's click, never submit, no bulk applying |

## 10. Out of scope

- Submitting applications or applying in bulk
- Job search, matching or tracking
- Rewriting résumés
- Cloud sync, accounts or any server component
- Mobile browsers

## 11. Open decisions

1. Final model per tier, after phase 3 testing.
2. Passphrase on every browser start, or unlock once per session.
3. Distribution: Chrome Web Store, or load-unpacked from the open-source repository first.
4. License for the open-source release.
