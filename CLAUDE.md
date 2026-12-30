# Student exam check-in

Offline web app for checking students into an exam: iPhone for scanning, Mac for preparing and for the merged list ("Checked-in", called `results` in the code). Live at https://chatw.ch/exam-checkin/. User guides: `README.md`, `TUTORIAL.md` (keep both easy for non-technical readers).

## Repo
- `chatchavan/exam-checkin`: GitHub Pages serves `main` from the root, so **everything committed here is public on chatw.ch**, also `tests/`. Pushing is allowed without asking.
- Never put real student data here. `sample/` and `tests/` hold made-up students only.
- Decision records are in `docs-dev/` of the owner's folder around this repo, which is local only.
- Pages runs Jekyll: `TUTORIAL.md` becomes `TUTORIAL.html`, which `desk.html` links to.

## Site (plain HTML/JS, no build step, everything on `window.EC`)
- `index.html` + `js/phone.js`: check-in. `desk.html` + `js/desk.js`: prepare, print, results. `index.html` sends a Mac to `desk.html`; `index.html?phone` prevents that.
- Logic without DOM: `csv.js`, `roster.js` (import, matching, exam file), `plan.js` (floor plan text, drawing seats), `checkins.js` (log, result file, merging).
- `store.js` (IndexedDB on the phone), `scanner.js` (camera, zxing, tesseract), `chime.js`, `room.js` (floor plan display), `ui.js`.
- `plans/*.txt`: the rooms under "Load a plan", edited by the owner (`plans/README.md`). Jekyll fills `plans/index.json` at each push. `desk.js` always loads them from the network, so a changed plan needs no new `VERSION`; it keeps a copy in localStorage for offline use. Local servers without Jekyll: `desk.js` reads the folder page instead.
- `sw.js`: **raise `VERSION` in `sw.js` and `js/ui.js` with every published change and list new files in `FILES`**, or phones keep the old version. `tests/version.test.mjs` checks both.
- Storage and cache names start with `exam-checkin`: all chatw.ch pages share one origin.
- The CSP allows no inline scripts and no other servers. Libraries are in `vendor/`, unmodified.

## Tests
- `node --test tests/*.test.mjs` (logic)
- `uv run tests/make_cards.py`, then `node tests/browser.mjs [output folder] [base url]`: whole flow in headless Chromium and WebKit with a simulated camera, about 30 s. Needs `npm i` in `tests/`. `playwright-core` 1.61.1 matches the cached browsers (Chromium 1228, WebKit 2311).
- `node tests/update.mjs <old site folder>`: updates an installed old version to the current one, in Chromium and WebKit. Get the old one with `git archive <commit> | tar x -C <folder>`.
- `node tests/make_sample.mjs` (after `make_cards.py`): makes the files in `sample/` with the real app, and two pictures in `images/`. Run it when the file formats, slips or Mac page change.
- Real camera focus, the iOS share sheet and the Home Screen app can only be checked on an iPhone.

## Wrap-up
- /wrap auto: push
