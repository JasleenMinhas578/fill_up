<p align="center">
  <img src="icons/128.png" width="88" alt="Fillup icon: a pen writing on a form line">
</p>

<h1 align="center">Fillup</h1>

<p align="center">
  <b>😩 Fed up with typing the same details into every job application?</b><br>
  Fillup fills them in for you, in one click. ✍️ Your data never leaves your browser. 🔒
</p>

<p align="center">
  <a href="https://github.com/JasleenMinhas578/fill_up/releases/latest"><b>⬇️ Download</b></a> ·
  <a href="#-get-started-in-3-steps"><b>🚀 Get started</b></a> ·
  <a href="#-questions"><b>❓ Questions</b></a>
</p>

<p align="center">
  <a href="https://github.com/JasleenMinhas578/fill_up/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/JasleenMinhas578/fill_up/total?color=1f37a6&label=downloads"></a>
  <a href="https://github.com/JasleenMinhas578/fill_up/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/JasleenMinhas578/fill_up?style=flat&color=1f37a6"></a>
  <a href="https://github.com/JasleenMinhas578/fill_up/actions/workflows/test.yml"><img alt="Tests" src="https://github.com/JasleenMinhas578/fill_up/actions/workflows/test.yml/badge.svg"></a>
  <img alt="Version 1.0.0" src="https://img.shields.io/badge/version-1.0.0-1f37a6">
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-1f37a6"></a>
  <img alt="Your data sent: 0 bytes" src="https://img.shields.io/badge/your%20data%20sent-0%20bytes-ffe66d?labelColor=1f37a6">
</p>

<!-- After publishing to the Chrome Web Store, add the live user count here:
  <img alt="Chrome Web Store users" src="https://img.shields.io/chrome-web-store/users/YOUR_EXTENSION_ID?color=1f37a6">
-->

<p align="center">
  <img src="docs/images/practice-light.png" width="860" alt="Fillup's panel over a filled job application: most fields filled and outlined in green, a few to check, a few left empty">
</p>

## ✨ Why Fillup

| | |
|---|---|
| ⚡ **One click per page** | Name, contact details, education, jobs, links and the usual questions, filled in about a second. |
| 🔒 **Private by design** | Saved only in your browser, encrypted. No account, no server, no tracking. |
| ✋ **You stay in control** | Fillup never submits. It shows what it filled, what to double-check and what is left. |
| 🧠 **Gets smarter as you go** | Reads your resume, remembers new answers, and can use an optional AI that runs on your own computer. |

## 🚀 Get started in 3 steps

**1. 📦 Install** (Chrome Web Store coming soon)

<details>
<summary>Show the 3 install clicks</summary>

1. Download `fillup-1.0.0.zip` from the [latest release](https://github.com/JasleenMinhas578/fill_up/releases/latest) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the unzipped folder.

</details>

**2. 📝 Set up.** Choose a passphrase, then let Fillup read your resume (PDF or Word), or type your details. A checklist shows what's next.

**3. 🖱️ Fill.** Open a job application and click the Fillup icon, or press `Alt+Shift+F`. Check the highlighted answers, then submit it yourself.

> 💡 Not sure yet? Try the built-in **practice application** first. Nothing you type there is sent anywhere.

## 🔄 What happens when you click

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/how-it-works-dark.png">
    <img src="docs/images/how-it-works-light.png" width="860" alt="You click Fillup. If the answer is in your profile it is filled; if it probably is, it is filled and flagged for you to check; if not, it is left for you with a box to answer. Then you review and submit it yourself.">
  </picture>
</p>

## 🎨 See it

| Your profile | Dark mode |
|---|---|
| <img src="docs/images/profile-light.png" alt="Profile page with the getting-started checklist"> | <img src="docs/images/practice-dark.png" alt="A filled application in dark mode"> |

## 🔒 Your data

- **Stays on your computer:** encrypted in your browser with your passphrase.
- **Never sent anywhere:** Fillup's own security policy blocks it from contacting any server. The one exception you choose: downloading the optional AI model's data.
- **Never submitted for you:** your details reach an employer only when you press their Submit button.

Full details: [privacy policy](docs/PRIVACY.md).

## ❓ Questions

<details>
<summary><b>Which sites does it work on?</b></summary>

Any site with a normal application form: company career pages, Workday, Greenhouse, Lever and others. Some custom dropdowns, file uploads and captchas stay for you to do, and Fillup lists them.
</details>

<details>
<summary><b>What if it fills something wrong?</b></summary>

Anything it's unsure about is flagged under "to check". Click **Undo fill** to clear everything it filled, or fix a single field on the page.
</details>

<details>
<summary><b>Do I have to fill in every detail?</b></summary>

No. Nothing is required. Fillup only fills what you've saved, and it checks what you save: an email must look like an email, a link must be a real link, and so on.
</details>

<details>
<summary><b>What does the AI do, and is it required?</b></summary>

It's optional. A small model runs on your own computer: it answers questions the rules don't recognise (always flagged for you to check), drafts answers to open questions for you to edit, and suggests skills. It downloads once, about 500 MB.
</details>

<details>
<summary><b>Is it free?</b></summary>

Yes, and open source under the [MIT licence](LICENSE).
</details>

<details>
<summary><b>I forgot my passphrase. What now?</b></summary>

It can't be recovered: nobody else has a copy. Use **Export backup** on the profile page now and then, so you can restore your details.
</details>

## 🤝 Help make it better

Found a form Fillup handles badly? Click **Report problem** in Fillup's panel. It copies how the page is built, never what you typed. Paste it into a [new issue](https://github.com/JasleenMinhas578/fill_up/issues) with the site's name. Code changes are by invitation: see [CONTRIBUTING](CONTRIBUTING.md).

⭐ If Fillup saves you time, a star helps other job seekers find it.

<details>
<summary><b>👩‍💻 For developers</b></summary>

Plain JavaScript on Manifest V3, with no build step: the folder you edit is the folder Chrome loads.

| Path | What it does |
|------|---------|
| `background.js` | Runs a fill and relays the panel's buttons |
| `content/` | Field matching (`rules.js`), filling (`filler.js`) and the panel (`panel.js`) |
| `options.*` | Profile page, setup and checklist |
| `practice/` | The practice application |
| `lib/schema.js`, `lib/zod.js` | Validation rules, written with Zod |
| `lib/vault.js` | Encrypted local storage |
| `lib/resume.js` | Reads a resume into a draft profile |
| `offscreen.*`, `lib/ai*.js` | The optional AI model |
| `lib/pdfjs/`, `lib/web-llm/`, `lib/models/` | Bundled libraries and the model's program files (Apache-2.0) |
| `scripts/build.sh` | Builds the release zip |

**Tests.** Install Playwright and its Chromium once, globally (`npm install -g playwright && playwright install chromium`), then run with `NODE_PATH="$(npm root -g)"`:

```
node test/run.js           # rules, validation, resume reader, form fill, vault
node test/extension.js     # the real extension: resume import, AI page
node test/screenshots.js   # the practice application end to end; refreshes docs/images
```

They also run on every push through GitHub Actions.

**Releasing.** Change `version` in `manifest.json`, commit, then push a matching tag (`git tag v1.0.1 && git push origin v1.0.1`). GitHub builds the zip and publishes it on the Releases page. Store publishing steps are in [`docs/STORE_LISTING.md`](docs/STORE_LISTING.md).

</details>

<p align="center">Made with ☕ for job seekers. Released under the <a href="LICENSE">MIT licence</a>.</p>
