# Fillup

A Chrome extension that fills job application forms in one click from a profile stored only in your browser.

- **Nothing leaves your device.** There is no server, account, analytics or sync, and the extension's own policy blocks outbound requests.
- **Never submits.** It writes into fields, selects radio options and picks dropdown choices. It never clicks Submit, Next or Apply.
- **Never guesses.** A field is filled only when it matches something you saved. The rest is listed for you.

Version 0.1 covers the profile vault and rule-based filling. The local AI model, résumé import and site adapters come next (see `docs/PLAN.md`).

## Install

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose this folder.
4. The profile page opens. Create a passphrase and fill in your details.

Pin Fillup to the toolbar so the button is always visible.

## Use

1. Open a job application page.
2. Click the Fillup icon, or press `Alt+Shift+F`.
3. Read the panel that appears on the page:
   - **Check these:** filled, but confirm them. Work authorization and similar answers always land here.
   - **Not filled:** no saved answer, an unrecognised question, or a widget Fillup cannot handle yet.
   - **Filled:** matched with confidence.
4. Type any missing answers, then click **Save answers I typed** so Fillup knows them next time.
5. Review the form and submit it yourself.

**Undo fill** restores the fields Fillup changed. On multi-page forms, click the icon again on each page.

## What is stored, and where

Everything is in this browser's IndexedDB, encrypted with AES-GCM using a key derived from your passphrase. You unlock once each time the browser starts. If you forget the passphrase, the data cannot be recovered.

Clearing browser data or removing the extension erases the profile. Use **Export backup** on the profile page and keep the file somewhere safe.

## Current limits

- Custom dropdowns (common on Workday) are opened and picked from when they follow the standard pattern; others are listed as not filled. Undo cannot reset them.
- Forms embedded from another site in a frame may not be reachable. Open the form's own page instead.
- Checkboxes are left alone.
- Question matching uses keyword rules for now, so unusual wordings show up as "Not recognised".

## Files

| Path | Purpose |
|------|---------|
| `manifest.json` | Extension definition and network policy |
| `background.js` | Runs a fill when the toolbar button is clicked |
| `lib/vault.js` | Encrypted local storage |
| `content/rules.js` | Decides which saved detail a field wants |
| `content/filler.js` | Reads the page's fields and fills them |
| `content/panel.js` | The report shown on the page |
| `options.*` | Profile page |
| `test/` | Sample form and offline tests |

## Tests

```
node test/run.js
```

Needs Node, Playwright and Chrome. Set `CHROME=/path/to/chrome` if Chrome is not at `/usr/bin/google-chrome`. The tests fill `test/form.html`, check every value, confirm the form was not submitted, and confirm no network request was made.
# fill_up
