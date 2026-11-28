# Chrome Web Store listing

Everything to paste into the Chrome Web Store Developer Dashboard when publishing Fillup. The form changes from time to time, so check each field against what the dashboard asks.

## Store listing tab

**Name:** Fillup: job application autofill

**Summary** (132 characters at most):

> Fill once, apply anywhere. Job applications filled in one click from a profile kept only in your browser. Never submits.

**Category:** Productivity (Workflow & Planning)

**Language:** English

**Description:**

> Applying to many jobs means typing the same name, address, degree and work history into every company's form. Fillup does it in one click.
>
> Save your details once, or let Fillup read them from your resume. Then open any job application, click the Fillup icon (or press Alt+Shift+F), and Fillup fills what it knows.
>
> A panel on the page shows what was filled, what to double-check and what was left empty, with a box to answer anything missing right there. Answers you add are remembered for next time.
>
> Private by design
> • Your details are stored only in your browser, encrypted with your passphrase.
> • No account, no server, no tracking. Fillup's own security policy blocks it from sending data anywhere.
> • Fillup never submits a form. You review and send it yourself.
>
> Handy touches
> • Starts from your resume (PDF or Word).
> • Knows the questions every company asks, including work authorization and voluntary self-identification, all optional.
> • Retries phone numbers and dates in another format when a form rejects them.
> • A test application to try it safely.
> • Light and dark themes.
> • Optional AI that runs on your own computer: drafts answers to open questions, answers unusual questions (always flagged for you to check), and suggests skills.
>
> Fillup is free and open source: https://github.com/JasleenMinhas578/fill_up

**Images** (in `docs/images`):

| Asset | File | Size |
|---|---|---|
| Icon | `icons/128.png` | 128 x 128 |
| Screenshot 1 | `docs/images/store-1-fill.png` | 1280 x 800 |
| Screenshot 2 | `docs/images/store-2-profile.png` | 1280 x 800 |
| Small promo tile | `docs/images/promo-440x280.png` | 440 x 280 |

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
