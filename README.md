<p align="center">
  <img src="icons/128.png" width="96" alt="Fillup icon: a pen writing on a form line">
</p>

<h1 align="center">Fillup</h1>

<p align="center">
  <b>Stop retyping your life story. Fill job applications in one click.</b><br>
  Every company asks for the same name, address, degree and "are you legally entitled to work" answer.<br>
  Fillup types them for you in about a second, and your data never leaves your browser.
</p>

<p align="center">
  <a href="https://github.com/JasleenMinhas578/fill_up/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/JasleenMinhas578/fill_up?style=flat&color=1f37a6"></a>
  <a href="https://github.com/JasleenMinhas578/fill_up/forks"><img alt="GitHub forks" src="https://img.shields.io/github/forks/JasleenMinhas578/fill_up?style=flat&color=1f37a6"></a>
  <a href="https://github.com/JasleenMinhas578/fill_up/issues"><img alt="Open issues" src="https://img.shields.io/github/issues/JasleenMinhas578/fill_up?style=flat&color=1f37a6"></a>
  <a href="https://github.com/JasleenMinhas578/fill_up/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/JasleenMinhas578/fill_up/total?color=1f37a6&label=downloads"></a>
  <a href="https://github.com/JasleenMinhas578/fill_up/actions/workflows/test.yml"><img alt="Tests" src="https://github.com/JasleenMinhas578/fill_up/actions/workflows/test.yml/badge.svg"></a>
  <img alt="Version 1.0.0" src="https://img.shields.io/badge/version-1.0.0-1f37a6">
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-1f37a6"></a>
  <img alt="Your data sent: 0 bytes" src="https://img.shields.io/badge/your%20data%20sent-0%20bytes-ffe66d?labelColor=1f37a6">
</p>

<!-- After publishing to the Chrome Web Store, add the live user count here:
  <img alt="Chrome Web Store users" src="https://img.shields.io/chrome-web-store/users/YOUR_EXTENSION_ID?color=1f37a6">
-->

<p align="center">
  <img src="docs/images/practice-light.png" width="860" alt="Fillup's report panel over a filled job application: most fields filled and outlined in green, a few to check, a few left empty">
</p>

## Why

Applying to thirty jobs means typing your address thirty times. Each application has dozens of fields, and almost all of them ask for things you have already typed somewhere else.

Fillup turns that into one click per page. On the practice application that comes with it, a single click fills most of the form in about a second, flags a handful of answers for a quick look, and lists the rest with a box to answer each one. You spend your time on the questions that deserve thought, not on your postal code.

## Get started in three steps

**1. Install.** Fillup is on its way to the Chrome Web Store. Until then:

1. Download `fillup-<version>.zip` from the [latest release](https://github.com/JasleenMinhas578/fill_up/releases/latest) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the unzipped folder.

**2. Set up.** Fillup opens a welcome page. Choose a passphrase, then let it read your resume (PDF or Word) or fill in your details by hand. A checklist walks you through the rest, including pinning the icon to your toolbar.

**3. Fill.** Try the built-in **practice application** first, where nothing is sent anywhere. Then open any real job application and click the Fillup icon, or press `Alt+Shift+F`. Review the form and submit it yourself.

## See it

| Your profile, light | Your profile, dark |
|---|---|
| <img src="docs/images/profile-light.png" alt="Profile page with the getting-started checklist, in light mode"> | <img src="docs/images/profile-dark.png" alt="Profile page with the getting-started checklist, in dark mode"> |

| First run | A filled form, dark |
|---|---|
| <img src="docs/images/welcome.png" alt="Welcome screen with the three setup steps and the passphrase form"> | <img src="docs/images/practice-dark.png" alt="The practice application filled by Fillup, in dark mode"> |

## What it does

- **Starts from your resume.** Choose a PDF or Word file and Fillup drafts your profile on your computer: contact details, links, schools, jobs and skills. You check the draft, and every field stays editable.
- **One click per page.** The toolbar icon, or `Alt+Shift+F`, fills text fields, dropdowns, radio options and the resume upload on any site.
- **Knows the questions every company asks.** Work authorization, sponsorship, gender, ethnicity, veteran status, disability, relocation and more. Each is optional, and answers with legal weight are always flagged for you to confirm.
- **Tells you what is left.** A panel on the page shows what was filled, what to check and what was left empty, grouped by kind of information. Click any item to jump to it, tick answers as right, or move the panel to the other side of the page.
- **Answer right from the panel.** Type or pick an answer for any empty field and press Fill. Fillup remembers it for next time.
- **Fixes its own mistakes.** If a form rejects a value, Fillup tries other layouts for phone numbers and dates, and tells you about anything the form still flags.
- **Spots more jobs than the form shows.** If you saved more jobs or schools than the form has room for, it points you to the form's own "Add" button.
- **Practice application.** A realistic job form inside the extension, to see how everything works without sending anything.
- **Light and dark.** Follows your computer's setting, or pick Light or Dark.
- **Optional local AI.** A small model that runs on your own graphics processor answers questions the rules do not recognise (always flagged for you to check), drafts answers to open questions for you to edit, and suggests skills your experience shows but your skills list misses. It loads when needed and frees its memory after 30 minutes idle.
- **Locks itself.** By default Fillup locks after a day unused. Choose anything from 15 minutes to 24 hours, or never.
- **Undo.** One click empties every field Fillup filled.

## Three promises

| | Promise | How it is kept |
|---|---|---|
| 🔒 | **Your data stays on your computer** | No server, account, analytics or sync. The extension's own security policy makes Chrome block every outbound request, with one exception you choose: the optional AI model's data is downloaded once from Hugging Face, which sends nothing about you. |
| ✋ | **Never submits** | It writes into fields and picks radio and dropdown choices. The code refuses to click anything else, so Submit, Next and Apply stay yours. |
| 🎯 | **Never guesses** | A field is filled only when it matches something you saved. Everything else is left empty and listed for you. |

## How a fill works

```mermaid
flowchart LR
    A([You click the Fillup icon]) --> B[Read the fields on the page]
    B --> C{Does it match a saved detail?}
    C -- Yes, sure --> D[Fill it]
    C -- Yes, but worth a look --> E[Fill it and flag it]
    C -- No --> F[Leave it empty]
    D --> G{Does the form reject it?}
    E --> G
    G -- Yes --> H[Try another layout, e.g. phone without +1]
    G -- No --> I([Report: filled, check, not filled])
    H --> I
    F --> I
    I --> J([You review and submit])
```

## Where your data lives

```mermaid
flowchart TB
    subgraph browser [Your browser]
        direction LR
        V[(Encrypted vault<br>profile, answers, resumes)] <--> X[Fillup]
        X -- fills fields --> P[Job application page]
    end
    P -- only when YOU press submit --> S[Employer's site]
    X -. "no connection: blocked by policy" .-x N((Any server))
    M[(AI model data<br>Hugging Face)] -- "optional one-time download, nothing sent" --> X
```

Everything sits in the browser's IndexedDB, encrypted with AES-GCM under a key derived from your passphrase. The full details are in the [privacy policy](docs/PRIVACY.md).

## Current limits

- Resume reading uses pattern rules, not AI. Contact details, links and skills are reliable; jobs and schools depend on the layout. Two-column resumes and scanned PDFs read poorly or not at all.
- Questions are matched by keywords first. Unusual wordings go to the optional AI model if you have downloaded it; otherwise they are listed for you to answer.
- Custom dropdowns are opened and picked from when they follow common patterns; others are listed for you, and undo cannot reset them.
- Forms embedded from another site in a frame may not be reachable. Open the form's own page instead.
- Checkboxes, such as consent boxes, are left for you.
- Clearing browser data or removing the extension erases the profile, and a forgotten passphrase cannot be recovered. Use **Export backup** on the profile page.

## Roadmap

| Status | Step |
|---|---|
| ✅ | Encrypted local profile, backup and restore, auto-lock |
| ✅ | One-click fill, report panel, undo, answers from the panel |
| ✅ | Self-correction when a form rejects a value |
| ✅ | Profile draft from a resume (PDF, Word, text) |
| ✅ | Optional local AI: unknown questions, drafted answers, skill suggestions |
| ✅ | Practice application, guided setup, light and dark themes |
| 🔜 | Chrome Web Store release, then Edge and Firefox |
| 🔜 | Several profiles, such as one per kind of job |
| 🔜 | French form labels for Canadian sites |
| 🔜 | Adapters for Workday, Greenhouse, Lever and Ashby, including skills search |

The original design is in [`docs/PLAN.md`](docs/PLAN.md).

## For developers

Plain JavaScript on Manifest V3, with no build step for development: the folder you edit is the folder Chrome loads.

| Path | Purpose |
|------|---------|
| `manifest.json` | Extension definition and network policy |
| `background.js` | Runs a fill when the toolbar button is clicked; relays the panel's buttons |
| `content/rules.js` | Decides which saved detail a field wants |
| `content/filler.js` | Reads the page's fields, fills them, self-corrects |
| `content/panel.js` | The report shown on the page |
| `options.*` | Profile page, setup and checklist |
| `practice/` | The practice application |
| `lib/vault.js` | Encrypted local storage |
| `lib/resume.js` | Reads a resume and drafts a profile |
| `lib/theme.js` | System, Light and Dark appearance |
| `offscreen.*`, `lib/ai.js`, `lib/ai-client.js` | The optional AI model, in a hidden page shared by the profile page and fills |
| `lib/pdfjs/`, `lib/web-llm/`, `lib/models/` | Bundled PDF.js, WebLLM and the model's program files (Apache-2.0) |
| `scripts/build.sh` | Builds the zip for releases and the Chrome Web Store |
| `test/` | Tests and sample resumes |

### Setting up the AI model

The model's program files are bundled so that the extension never downloads code. A fresh clone needs them once (release zips already include them):

```
mkdir -p lib/models && for f in Qwen3-0.6B-q4f16_1_cs1k-webgpu.wasm Qwen3-0.6B-q4f32_1_cs1k-webgpu.wasm; do
  curl -fL -o "lib/models/$f" "https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_87/base/$f"
done
```

### Tests

```
node test/run.js           # rules, resume reader, form fill, vault
node test/extension.js     # the real extension: profile from PDF and Word resumes, AI page
node test/screenshots.js   # the practice application end to end; also refreshes docs/images
```

They need Node and Playwright with its Chromium: `npm install -g playwright && playwright install chromium`, then run with `NODE_PATH="$(npm root -g)"`. Install Playwright globally rather than inside this folder: Chrome refuses to load an extension folder whose `node_modules` contains files starting with `_`. The tests use Playwright's Chromium because official Google Chrome no longer loads unpacked extensions from the command line; set `CHROME=/path/to/browser` to use another Chromium build. The tests check every filled value, confirm the form was never submitted, and confirm no network request was made. They run on every push through GitHub Actions.

### Releasing

1. Update `version` in `manifest.json`.
2. Commit, then push a matching tag, for example `git tag v1.0.1 && git push origin v1.0.1`.
3. GitHub Actions builds `fillup-<version>.zip` and publishes it on the Releases page.

To publish on the Chrome Web Store, follow [`docs/STORE_LISTING.md`](docs/STORE_LISTING.md): it has the listing text, permission justifications, images and steps.

## Contributing

Found a form Fillup handles badly? Click **Report problem** in the panel, which copies how the page builds its fields without anything you typed, and paste it into an [issue](https://github.com/JasleenMinhas578/fill_up/issues) with the site's name. Please do not paste your personal details.

If Fillup saves you time, a ⭐ helps other job seekers find it.

## Privacy and licence

Read the full [privacy policy](docs/PRIVACY.md). Fillup is open source under the [MIT licence](LICENSE).
