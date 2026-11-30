# Chrome Web Store listing

Everything to paste into the Chrome Web Store Developer Dashboard when publishing Fillup. The form changes from time to time, so check each field against what the dashboard asks.

## Store listing tab

**Name:** comes from `manifest.json`: Fillup: Job Application Autofill. Words in the name count most in store search, so it says what Fillup does, not only what it's called.

**Summary** (132 characters at most):

> Autofill job applications in one click from a profile kept only in your browser. Private, free, never submits.

**Category:** Workflow & Planning

**Language:** English

**Description:**

> Tired of typing the same name, address, degree and work history into every job application? Fillup autofills job applications in one click, and your details never leave your browser.
>
> ⚡ HOW IT WORKS
> 1. Add your details once, or let Fillup read them from your resume (PDF or Word).
> 2. Open any job application and click the Fillup icon, or press Alt+Shift+F.
> 3. Fillup fills what it knows and shows what to double-check and what's left. You review it and press Submit yourself.
>
> 🔒 PRIVATE BY DESIGN
> • Your details are stored only in your browser, encrypted with your passphrase.
> • No account, no server, no tracking. Fillup's own security policy blocks it from sending your data anywhere.
> • Fillup never submits a form for you.
>
> ✨ WHAT IT FILLS
> • Name, email, phone, address, LinkedIn, GitHub, portfolio and other links
> • Education and work experience, including repeated sections
> • Common questions: work authorization, sponsorship, relocation, start date
> • Optional voluntary self-identification (gender, sexual orientation, ethnicity, veteran, disability)
> • Dropdowns, radio buttons, checkboxes and custom pickers
>
> 🧠 SMART TOUCHES
> • Answer a missing question right in Fillup's panel, and it remembers for next time.
> • Retries phone numbers and dates in another format when a form rejects them.
> • Optional AI that runs on your own computer (no cloud): drafts answers to open questions and suggests skills. Its answers are always flagged for you to check.
> • A built-in test application to try Fillup safely.
> • Light and dark themes.
>
> Made for any careers site, from Workday, Greenhouse and Lever to a company's own form. If a field is missed, the panel tells you, so nothing slips through.
>
> Free and open source: https://github.com/JasleenMinhas578/fill_up

**Images** (in `docs/store`, made by `node scripts/store-images.js`). Upload the screenshots in this order:

| Asset | File | Size |
|---|---|---|
| Icon | `icons/128.png` | 128 x 128 |
| Screenshot 1 | `docs/store/screenshot-1-fill-in-one-click.png` | 1280 x 800 |
| Screenshot 2 | `docs/store/screenshot-2-start-from-resume.png` | 1280 x 800 |
| Screenshot 3 | `docs/store/screenshot-3-see-what-is-left.png` | 1280 x 800 |
| Screenshot 4 | `docs/store/screenshot-4-private.png` | 1280 x 800 |
| Screenshot 5 | `docs/store/screenshot-5-any-site-light-dark.png` | 1280 x 800 |
| Small promo tile | `docs/store/promo-small-440x280.png` | 440 x 280 |
| Marquee promo tile | `docs/store/promo-marquee-1400x560.png` | 1400 x 560 |

## Privacy tab

**Single purpose:**

> Fills job application forms on the current page from details the user saved in the extension.

**Permission justifications:**

| Permission | Justification |
|---|---|
| `activeTab` | Reads and fills the form on the tab where the user clicks the Fillup icon, only after that click. |
| `scripting` | Runs the form-filling script in that tab after the click. |
| `storage` | Stores the user's encrypted profile and settings locally in the browser. |
| `offscreen` (optional) | Runs the optional AI model in a hidden extension page on the user's computer. Requested only when the user downloads the model. |

**Remote code:** No. All code, including the AI model's WebAssembly program, ships in the package. The optional AI download fetches model weights, which are data.

**Data usage:** Fillup handles personally identifiable information, personal communications details (email, phone, address) and other details the user types into their profile, only to fill forms the user asks it to fill. Everything stays on the user's device; nothing is transmitted to the developer or any third party. Tick the certifications that the data is not sold, not used for unrelated purposes, and not used for creditworthiness or lending.

**Privacy policy URL:** https://github.com/JasleenMinhas578/fill_up/blob/main/docs/PRIVACY.md

## Publishing steps

1. Register as a Chrome Web Store developer (one-time fee) at https://chrome.google.com/webstore/devconsole.
2. Build the package: `bash scripts/build.sh`, which creates `dist/fillup-<version>.zip`.
3. In the dashboard choose **New item** and upload the zip.
4. Fill in the Store listing and Privacy tabs from this page, and add the images.
5. Submit for review. When it is approved, add the store link and users badge to the README.
