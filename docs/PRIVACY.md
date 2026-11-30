# Fillup privacy policy

Last updated: 30 November 2026 (version 1.0.2)

Fillup is a browser extension that fills job application forms from details you save in it. This policy explains what it stores, where, and what it sends. The short version: your details stay in your browser, and Fillup sends nothing about you to anyone.

## What Fillup stores

Everything you enter on Fillup's profile page: your name, contact details, address, links, date of birth, answers to common application questions (including optional ones such as gender, sexual orientation, ethnicity, veteran status and disability), education, work experience, skills, saved answers and resume files.

## Where it is stored

Only in your browser's own storage (IndexedDB), on your computer, encrypted with AES-GCM under a key derived from your passphrase. Fillup has no server and no account, and it does not use Chrome's sync storage. Nobody, including the developer, can see or recover your data.

The encryption key is kept in memory until the browser closes. If you turn on "Don't ask for my passphrase on this computer", a copy of the key is also kept in the browser's IndexedDB, in a form the browser will not hand out as raw bytes, so the profile opens without the passphrase; anyone who can use your browser can then open it. "Lock" removes that copy. By default Fillup also locks itself after a day without use; this can be changed or turned off on the profile page.

## What Fillup sends

- **Nothing about you.** Fillup has no analytics, tracking, crash reporting or advertising. The extension's content security policy blocks every outbound connection except the one below.
- **The optional AI model download.** If you choose to use the AI features, Fillup downloads the model's weights (data, not code) once from Hugging Face (huggingface.co). These are plain file downloads: no personal data is included. The program that runs the model ships inside the extension. Those sites see an ordinary request from your computer, as with any download. After that, the model runs entirely on your computer.
- **Job sites.** Fillup types your details into the form you asked it to fill. The details go to that employer only when you press the form's own submit button. Fillup never submits a form.

## Problem reports

"Report problem" copies a description of how a page builds its form fields (field types, labels and option counts) to your clipboard. It never includes what is typed in the fields. Nothing is sent: you choose whether to paste it anywhere.

## Permissions

| Permission | Why |
|---|---|
| `activeTab`, `scripting` | To read and fill the form on the tab where you click the Fillup icon, and only then |
| `storage` | To keep your encrypted profile and settings in your browser |
| `offscreen` (optional) | To run the optional AI model in a hidden page on your computer. Asked for only when you download the model, and given back when you delete it |

## Deleting your data

Use **Lock** and remove the extension, or clear the extension's site data in Chrome. The AI model can be deleted from the AI model section of the profile page. Exported backup files are yours to keep or delete.

## Contact

Questions about this policy: open an issue at https://github.com/JasleenMinhas578/fill_up/issues. Please do not include personal details.
