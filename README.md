# TCF Canada Trainer

An offline, browser-based trainer for the **TCF Canada** French exam. It ships
80 full multiple-choice tests for the two comprehension sections:

- **Compréhension écrite** — 40 reading tests
- **Compréhension orale** — 40 listening tests

Every test has **39 questions**, moves from **A1 to C2**, and uses exam-style
timing: **60 minutes for reading, 35 minutes for listening**. The app is plain
HTML, CSS and JavaScript: no build step, no backend, no account and no
installation.

<img src="docs/screenshots/01-home.png" alt="Home screen with the written and oral test grids" width="760">

> **Unofficial study tool.** It covers only reading and listening. It does not
> include expression écrite or expression orale, and it is not affiliated with
> France Éducation international.

---

## What this is and why it exists

TCF Canada candidates need repeated, timed practice in the two comprehension
sections, but official material is limited, and most online quizzes are
fragmented, ad-supported or require an account. This project packages a
complete practice bank into one offline app so that you can:

- **sit a full test under exam conditions** — 39 questions, A1 → C2, with the
  real section duration (60 minutes reading, 35 minutes listening) and no
  feedback until the end;
- **train with instant correction** — the correct answer, your answer and the
  explanation appear immediately, so a mistake becomes a lesson;
- **find your weak level** — every result reports the CEFR level where you
  earned the smallest share of points;
- **practise anywhere** — on a laptop, tablet or phone, with no internet, no
  account and no installation;
- **study the same content as often as you like** — results are stored locally
  and the full review stays available after each attempt.

It is a study aid for reading and listening comprehension, not an official TCF
simulator, and it does not produce an official score.

---

## Contents

- [What this is and why it exists](#what-this-is-and-why-it-exists)
- [Features](#features)
- [Quick start](#quick-start)
- [Screenshots](#screenshots)
- [Using the app](#using-the-app)
- [How it works](#how-it-works)
- [Scoring](#scoring)
- [Dataset and media](#dataset-and-media)
- [Project structure](#project-structure)
- [Development and tests](#development-and-tests)
- [Verification](#verification)
- [Offline use and privacy](#offline-use-and-privacy)
- [Compatibility and performance](#compatibility-and-performance)
- [Known limitations](#known-limitations)
- [Publishing this project](#publishing-this-project)
- [Troubleshooting](#troubleshooting)
- [Credits and licence](#credits-and-licence)

---

## Features

| | |
|---|---|
| **80 tests** | 40 written + 40 oral, 39 questions each (3,120 questions) |
| **Two modes** | *Examen* (no feedback, auto-advance) and *Entraînement* (instant correction) |
| **Weighted score** | Correct answers out of 39 and points out of 699 |
| **Exam timing** | 60:00 reading, 35:00 listening; warning under 10 minutes, auto-submit at 00:00 |
| **Question navigator** | 39 pills, answered questions highlighted, jump anywhere |
| **Detailed review** | Every question with your answer, the correct answer and the explanation |
| **Saved progress** | Completed tests and latest scores stored in `localStorage` |
| **Keyboard support** | `←`/`→` to navigate, `1`–`4` to answer |
| **Responsive** | Usable on desktop, tablet and a 390 px phone |
| **Offline** | All questions and media are local; no tracking, no backend |

---

## Quick start

### Option A — local server (recommended)

```bash
git clone https://github.com/Abdennourbd/Tcf-Exam-Training.git
cd Tcf-Exam-Training
npm start                 # http://127.0.0.1:8765
```

`npm start` only needs Python 3; it runs `python3 -m http.server` inside `tcf/`.
Without npm:

```bash
cd tcf
python3 -m http.server 8765
```

### Option B — open the file directly

Open `tcf/index.html` in a current Chromium, Firefox or Safari browser. The
whole test suite, including audio and images, works from `file://` in Chromium
(this is covered by the end-to-end tests). If a browser blocks local media,
use Option A.

### Important

- Keep the folder layout intact. The app resolves media as
  `./media/<test-slug>_q<number>_<image|audio>.<ext>`.
- `data.js` alone is not enough: the 2.1 GB `tcf/media/` folder must sit next to
  `quiz.html`.
- The original `.zip` is not needed after extraction and is ignored by Git.

---

## Screenshots

Every image below is a real capture from the app: desktop at 1440 × 1000,
phone at 390 × 844.

### Home — pick one of the 80 tests

<img src="docs/screenshots/01-home.png" alt="Home screen with the written and oral test grids, completed-test badges and average score" width="860">

Tests are grouped into **Compréhension Écrite** and **Compréhension Orale**
tabs, ordered by test number. The page is built like an exam register: paper
background, ink rules, serif numerals and one blue accent.

### Home with saved progress

<img src="docs/screenshots/13-home-progress.png" alt="Home screen with two completed tests marked in green and the masthead statistics filled in" width="860">

Finished tests turn green, get a ✓ stamp and show their latest score; the
masthead tracks **terminés** and the **score moyen**, and the reset control
appears once there is something to reset.

### Choose a mode

<img src="docs/screenshots/02-mode-selection.png" alt="Mode selection screen showing Examen and Entraînement cards with question count and duration" width="760">

**Mode Examen** hides all feedback until the end. **Mode Entraînement**
corrects each answer immediately and shows the explanation.

### Answer a written question

<img src="docs/screenshots/03-written-question.png" alt="Written comprehension question with a document image, four options, level badge, points and timer" width="860">

The document, the question, the CEFR level, the point value and the countdown
are on one screen. The 39 pills on the left show answered questions and let you
jump anywhere; the footer tracks progress.

### Get instant correction in training mode

<img src="docs/screenshots/04-written-feedback.png" alt="Training mode showing the correct option in green, the wrong choice in red and an explanation" width="860">

The correct option turns green, a wrong choice turns red and is labelled
*(votre réponse)*, and the explanation appears below. The choices lock after
answering.

### Listen to an oral question

<img src="docs/screenshots/06-oral-question.png" alt="Oral comprehension question with an audio player and four text options" width="860">

Oral tests play a local audio clip. Picture-based questions also show an
image; audio-only questions use large **A/B/C/D** buttons.

### Graceful fallback when a source image is missing

<img src="docs/screenshots/05-missing-image-fallback.png" alt="A written question whose document image is missing, showing its text passage instead" width="860">

Thirteen written documents are absent from the source data. Instead of a blank
panel, the question shows its readable text passage.

### Results and full review

<img src="docs/screenshots/07-results.png" alt="Results screen with 39 of 39 correct, 699 of 699 points, 100 percent, weakest level and actions" width="860">

The result reports correct answers out of 39, weighted points out of 699, the
percentage and the weakest CEFR level. **Révision détaillée** opens every
question.

<img src="docs/screenshots/08-review.png" alt="Expandable review rows showing the correct option, your answer and the explanation" width="860">

Each review row expands to show the correct option, your answer, the
explanation and the source question.

### Time runs out — submitted automatically

<img src="docs/screenshots/09-timeout-results.png" alt="Results screen after the countdown reached zero, with an automatic-submission message" width="860">

At `00:00` the attempt is submitted and saved exactly once, even if a
confirmation dialog was open.

### On a phone

| Home | Quiz | Results |
|---|---|---|
| <img src="docs/screenshots/10-mobile-home.png" alt="Mobile home screen" width="240"> | <img src="docs/screenshots/11-mobile-quiz.png" alt="Mobile quiz screen with stacked layout" width="240"> | <img src="docs/screenshots/12-mobile-results.png" alt="Mobile results screen without horizontal overflow" width="240"> |

At 390 px the quiz stacks into a single column, the sidebar becomes a
horizontal strip, and the results wrap to the viewport.

---

## Using the app

### 1. Home (`index.html`)

The home page is an exam register: a masthead with the two running
statistics, a short introduction, and the 80 tests listed as numbered slips.

- Masthead statistics: **terminés** (number of completed tests) and **score
  moyen** (average percentage across completed tests).
- Tabs switch between **Compréhension Écrite** and **Compréhension Orale**.
- 40 test slips per section, ordered by real test number. Each slip is a real
  link, so middle-click and *Open in new tab* work, and shows the question
  count under the number.
- A completed test turns green, gets a ✓ stamp, and shows its latest score,
  e.g. `31/39 · 86%`.
- **Réinitialiser** appears in the masthead as soon as at least one test is
  finished. It asks for confirmation and clears all saved results.

### 2. Mode selection (`quiz.html?slug=…`)

| Mode | Behaviour |
|---|---|
| **Mode Examen** | No feedback. Choosing an answer advances after ~0.35 s. Corrections appear only at the end. |
| **Mode Entraînement** | Immediate correction: the correct option turns green, a wrong choice turns red, the explanation appears and the choices lock. **Voir la réponse** reveals the answer without guessing. |

The timer starts when a mode is chosen. Changing mode means restarting the test.

### 3. Quiz screen

- **Timer** in the sidebar: `60:00` for reading and `35:00` for listening →
  orange under 10 minutes → red and blinking under 1 minute → **auto-submit at
  00:00**.
- **Navigator pills**: current question highlighted, answered questions filled.
  Click or tap any pill to jump.
- **‹ Quitter** asks for confirmation; quitting discards the attempt.
- **Question meta**: number, CEFR level badge and point value.
- **Media**: document image for written tests; audio player (and sometimes a
  picture) for oral tests.
- **Answers**: four text buttons for written and most oral questions; four large
  **A/B/C/D** buttons for audio-only oral questions.
- **Footer**: previous, progress bar, next, and **Terminer ✓** on question 39.
  Finishing with unanswered questions asks for confirmation.

### 4. Keyboard shortcuts

| Key | Action |
|---|---|
| `←` / `→` | Previous / next question |
| `1` `2` `3` `4` | Select answer A / B / C / D |
| `Tab` | Move between controls |
| `Enter` / `Space` | Activate a focused link, mode card or button |
| `Esc` | Close the quit/finish confirmation dialog |

Shortcuts are ignored while the audio player has focus, so its native keyboard
controls keep working.

### 5. Results and review

- Heading depends on the percentage: ≥80% *Excellent résultat*, ≥60%
  *Bon travail*, otherwise *Continuez vos efforts*.
- Score card: correct answers / 39, points / 699, percentage, weakest level.
- **Recommencer ce test** reloads the test and asks for a mode again.
- **Révision détaillée** lists all 39 questions as expandable rows:
  ✓ correct, ✗ wrong, ○ unanswered. The correct option is green; your wrong
  choice is red and marked *(votre réponse)*; the explanation is shown when the
  dataset has one.

### 6. Saved progress

Progress is written when a test is finished (or submitted by the timer):

```js
localStorage["tcf_progress"] = {
  "comprehension-ecrite-test-1": {
    completed: true,
    score: 31,          // correct answers
    total: 39,
    earnedPts: 560,
    maxPts: 699,
    pct: 80,
    date: "2026-12-02T21:18:22.228Z"
  }
}
```

- Only the latest attempt per test is kept.
- Answers are **not** saved during a test; quitting loses them.
- Progress is per browser origin: `file://` and `http://localhost:8765` do not
  share results.
- Private windows and blocked site data prevent persistence.

---

## How it works

The app is deliberately small and framework-free.

```
index.html ──> data.js ──┐
     └──────> app.js     ├──> test grid, stats, tabs
                         │
quiz.html  ──> data.js ──┤
     └──────> quiz.js    ├──> mode → quiz → results → review
                         │
             media/*     └──> images and audio by slug + question number
```

### Startup

1. `index.html` loads `data.js` (a single global `TCF_DATA` array) and `app.js`.
2. `app.js` splits the array into written and oral tests, sorts each group by
   the number in `series_slug` (`…-test-12`), renders the two grids, and reads
   `localStorage["tcf_progress"]` to mark completed cards.
3. A card links to `quiz.html?slug=<series_slug>`.
4. `quiz.js` reads the slug from the query string, finds the test in `TCF_DATA`,
   and shows the mode screen. A missing or unknown slug redirects home.

### Quiz engine

- All state lives in an in-memory `S` object: current index, answers keyed by
  `orderIndex`, timer, mode and finished flag.
- Each render rebuilds one question card from the question object and re-binds
  its controls. Values from `data.js` are HTML-escaped.
- **Exam mode** stores the answer and moves to the next question.
  **Training mode** locks the choice and shows feedback; the answer can also be
  revealed with *Voir la réponse*.
- The timer uses `setInterval` at 1 s and starts from 3,600 s (reading) or
  2,100 s (listening). At zero it calls the same `showResults()` path as the
  **Terminer** button, so the attempt is scored and saved once. A `finished`
  guard prevents double submission.

### Media resolution

Media names are derived locally; the remote `imageUrl`/`audioUrl` fields are
kept only for provenance.

| Kind | Tried in order | Final fallback |
|---|---|---|
| Image | `.png` → `.jpg` → `.webp` | The question's text `passage`, otherwise “Document indisponible.” |
| Audio | `.mp3` → `.wav` → `.ogg` | “Audio indisponible.” |

The chain advances on the media element's `error` event, so a format mismatch
never blocks a question. Answering re-renders the card but restores the audio
position and play state, and reuses the resolved image URL: audio does not
restart when you pick an answer.

Some extracted passages contain raw HTML or double-escaped `\u003c…` markup.
`readablePassage()` decodes it and strips tags before display.

### Scoring

`computeScore()` sums the point value of each correct answer and also tracks a
per-level earned/max ratio. The lowest ratio becomes **Point faible**; it shows
`—` when nothing was answered or everything is perfect.

### Progress

`showResults()` writes one entry per completed test to
`localStorage["tcf_progress"]`. The home page recomputes the counters, average
and card badges on every load. The reset control removes the key and reloads.

### Accessibility and responsiveness

- Test cards are real links; mode cards, answers and pills are buttons or
  `role="button"` elements with keyboard handlers and visible focus.
- `aria-pressed`, `aria-current`, `aria-valuenow` and live regions expose state;
  the confirmation dialog is a labelled modal.
- `prefers-reduced-motion` disables animations.
- Breakpoints: 600 px (type/spacing), 700 px (home masthead, intro and test
  register) and 760 px (quiz becomes a single column, sidebar becomes a
  horizontal strip, results wrap to the viewport).

---

## Scoring

Points depend on the CEFR level, so 39 questions are worth 699 points:

| Level | Questions | Points each | Subtotal |
|---|---:|---:|---:|
| A1 | 4 | 3 | 12 |
| A2 | 6 | 9 | 54 |
| B1 | 9 | 15 | 135 |
| B2 | 10 | 21 | 210 |
| C1 | 6 | 26 | 156 |
| C2 | 4 | 33 | 132 |
| **Total** | **39** | | **699** |

- The percentage is `earned points / 699`, rounded.
- A perfect test is **39/39**, **699/699**, **100%**.
- This is a practice indicator, not an official TCF score conversion.

---

## Dataset and media

### Shape

`tcf/data.js` defines `TCF_DATA`, an array of 80 objects:

```js
{
  source_file: "comprehension-ecrite-test-1.har",
  series_title: "compréhension écrite test 1",
  series_slug: "comprehension-ecrite-test-1",
  category: "comprehension_ecrite",   // or "comprehension_orale"
  question_count: 39,
  questions: [{
    orderIndex: 1,
    level: "A1",
    points: 3,
    question: "Qu'est-ce que Patrick fait chez Louise ?",
    passage: "Maman. Je fais mes devoirs…",   // text fallback
    imageUrl: "https://…/image.png",          // provenance only
    audioUrl: null,
    options: ["Il dort", "Il travaille", "Il joue", "Il mange"],
    correctAnswerIndex: 1,
    correctAnswerLetter: "B",
    correctAnswer: "Il travaille",
    explanation: "…"
  }]
}
```

- `imageUrl` and `audioUrl` are the original remote URLs; the UI ignores them.
- 337 audio-only oral questions have no text options; the answer is still in
  `correctAnswerIndex`.
- `output.json` and `gen_data.ps1` are not included in the archive; `data.js`
  is the authoritative source.

### Media inventory

| Type | Files | Formats |
|---|---:|---|
| Images | 1,643 | PNG 1,623 · JPG 18 · WebP 2 |
| Audio | 1,560 | MP3 1,542 · WAV 16 · OGG 2 |
| **Total** | **3,203** | **~2.1 GB** |

- Written tests reference 1,560 document images; **1,547 exist** (13 missing).
- Oral tests have 1,560 audio clips; **96 oral questions also have a picture**.
- The 96 oral pictures plus 1,547 written images account for all 1,643 images.
- Naming: `<series_slug>_q<orderIndex>_image.<ext>` and
  `<series_slug>_q<orderIndex>_audio.<ext>`.

### Known data gaps

- **13 written images are absent**: written test 1 Q6/Q9; test 2 Q2/Q4/Q22;
  test 3 Q3/Q5/Q21/Q30/Q35; test 4 Q2/Q4; test 5 Q39. All 13 have a text
  `passage`, and the app now shows it instead of a blank panel.
- **33 questions have no explanation**; the review falls back to
  “La bonne réponse est X.”
- **10 questions have empty text**: 9 in written test 14 (Q20–23, 27, 29, 31,
  32, 37) and oral test 11 Q24. The app shows “Choisissez la bonne réponse :”.
- **Answer key skews to A**: A 871, B 785, C 770, D 694.
- **Oral tests 37 and 38 share 15 questions** with identical text, options and
  answer key; the audio files differ.
- Written test 14's slug has a trailing hyphen (`comprehension-ecrite-test-14-`);
  the sorting regex accepts it.

---

## Project structure

```
Tcf-Exam-Training/
├── README.md
├── LICENSE                     MIT — code only
├── NOTICE.md                   content-rights warning
├── CONTRIBUTING.md
├── CHANGELOG.md                what changed in 1.0.0
├── package.json                scripts, no dependencies
├── .github/workflows/ci.yml    dataset + browser checks
├── docs/screenshots/           13 screenshots used by this README
├── tests/
│   ├── data.test.mjs           dataset and media integrity
│   └── e2e.mjs                 36 real-browser checks
└── tcf/
    ├── index.html              home / test selection
    ├── quiz.html               mode, quiz and results views
    ├── favicon.svg
    ├── styles.css              design system + responsive rules
    ├── app.js                  grids, stats, tabs, reset
    ├── quiz.js                 quiz engine, timer, scoring, review
    ├── data.js                 80 tests (~4.1 MB)
    ├── README.txt              short French readme
    └── media/                  3,203 images/audio files (~2.1 GB)
```

The original `tcf-*.zip` stays outside version control (`.gitignore`).

---

## Development and tests

Requirements: **Node 22+** for tests, **Python 3** to serve files, and a
Chrome/Chromium binary for the browser checks. There are no npm dependencies.

| Command | What it does |
|---|---|
| `npm start` | Serves `tcf/` at <http://127.0.0.1:8765> |
| `npm run test:data` | Validates all 80 tests, scoring and media references |
| `npm run test:e2e` | Runs 36 browser checks; starts its own server if needed |
| `npm test` | Both suites |
| `npm run screenshots` | Re-runs the browser suite and refreshes `docs/screenshots/` |

### Dataset checks (`tests/data.test.mjs`)

- 80 tests (40 + 40), unique slugs, 39 questions each.
- `orderIndex` is 1…39 and `question_count` matches.
- Exact level distribution A1 4 · A2 6 · B1 9 · B2 10 · C1 6 · C2 4.
- Every `points` matches its level and every test totals 699.
- Valid answer indexes, four text options for text questions, audio-only
  questions accepted.
- Every referenced image/audio file exists (missing media is a warning;
  `--strict` makes it fatal).

### Browser checks (`tests/e2e.mjs`)

The runner talks to Chrome over the DevTools protocol directly — no Playwright
or Puppeteer install. It resolves a browser from `CHROME_PATH`, common system
paths, or the Playwright cache. Set `BASE_URL=file:///…/tcf` to test the
no-server mode.

Covered:

- home grid, ordering, real links, tab switch, reset visibility;
- card → mode screen → keyboard start;
- written question rendering, training feedback and locking;
- missing image → passage fallback, including HTML-escaped passages;
- PNG/JPG/WebP and MP3/WAV/OGG fallbacks;
- audio keeps playing when an answer is selected;
- keyboard navigation and number shortcuts;
- perfect score 39/39, 699/699, 100%, weakest level `—`, 39 review rows;
- saved progress and reset;
- exam-mode auto-advance and timer auto-submit at 00:00;
- desktop and 390 px layouts, including results overflow;
- zero uncaught exceptions and zero `console.error` output.

---

## Verification

Last run: **2026-12-03**, Chromium 158 (Chrome for Testing), Linux.

```
npm run test:data   →  OK, 0 failures (8 warnings: known missing media,
                        33 missing explanations, 10 blank question texts)
npm run test:e2e    →  36/36 passed
BASE_URL=file:///…  →  36/36 passed
```

The published repository was also verified from a **fresh shallow clone** of
`https://github.com/Abdennourbd/Tcf-Exam-Training`: all 3,203 media files were
present, `tests/data.test.mjs` reported 0 failures and `tests/e2e.mjs` passed
36/36. A sampled set of PNG, JPG, WebP, MP3, WAV and OGG files downloaded from
`raw.githubusercontent.com` matched the local SHA-256 hashes byte for byte.

The end-to-end suite was also run at 1440×1000 and 390×844, in both exam and
training modes, with fresh and pre-populated `localStorage`.

---

## Offline use and privacy

- Tests, images and audio are local.
- **Zero external requests.** The web font import was removed; the interface
  uses the system sans stack plus a serif display face, so the app renders
  identically offline and never contacts a font CDN.
- No analytics, telemetry, backend, account or answer submission.
- Progress never leaves the browser and can be cleared with the home-screen
  reset button.

---

## Compatibility and performance

- Tested in current Chromium at 1440×1000 and 390×844, from HTTP and `file://`.
- Uses standard HTML5, CSS Grid/Flexbox and ES5 syntax; no build step.
- The first load parses the 4.1 MB `data.js`. This is instant on desktop and
  may take a moment on older phones.
- Images load lazily per question; audio is preloaded per question.
- Browser autoplay rules can pause oral questions until you press play.

---

## Known limitations

- **No mid-test save/resume.** Answers live in memory until the test finishes;
  quitting discards them.
- **No answer shuffling.** Every attempt sees the same order (which makes the
  A-heavy key easier to notice).
- **Audio can be replayed.** In the real exam each clip plays once; here the
  native player controls stay available, which is useful for training.
- **13 images and some explanations are missing** (see
  [Known data gaps](#known-data-gaps)); the UI degrades gracefully.
- **Oral audio is third-party material**, and the voice/accent mix is fixed.
- **No official score conversion** and no writing/speaking sections.
- **Progress is local to one browser origin** and one browser profile.
- **Large repository**: the media folder is ~2.1 GB, so cloning and hosting need
  planning (see below).

---

## Publishing this project

This project is published at
**<https://github.com/Abdennourbd/Tcf-Exam-Training>** (public), including the
full 2.1 GB media folder.

1. **Content rights.** The questions, images and audio appear to come from
   third-party preparation material (some images are watermarked). The MIT
   licence covers the code only. Read [NOTICE.md](NOTICE.md) before
   redistributing the dataset. If you cannot redistribute it, publish the code
   without `tcf/media/` and `tcf/data.js`, or replace them.
2. **Media in Git.** The 3,203 media files were committed directly in four
   batched commits (about 400–550 MiB each) to stay under GitHub's 2 GB push
   limit. The original 2.1 GB `.zip` is excluded by `.gitignore` and is not
   needed to run the app.
3. **If you fork or re-publish**, choose how to host the media:
   - **Commit it directly** like this repository, in several pushes.
   - **Git LFS** — run `git lfs install`, uncomment the LFS rule in
     `.gitattributes`, then add the media. Free LFS quotas are smaller than
     this dataset.
   - **Separate download** — keep media out of Git, publish it as a release or
     archive, and document the download step.
4. **CI** is already configured in `.github/workflows/ci.yml`; it runs the
   dataset checks and the 36 browser checks on every push and pull request. No
   secrets are required.
5. **Repository metadata**: add topics (`tcf`, `french`, `quiz`, `offline`,
   `vanilla-js`) and use a screenshot as the social preview.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| Media does not load from `file://` | Use `npm start` (or `python3 -m http.server`) and open the localhost URL. |
| Written question shows text instead of a document | One of the 13 missing images; the passage is the intended fallback. |
| “Erreur : data.js introuvable” | `data.js` is missing or corrupt; restore the `tcf/` folder. |
| Results do not appear on the home page | Finish the test with **Terminer**, and use the same origin/profile. Private windows block storage. |
| Audio does not start automatically | Browser autoplay policy; press play. |
| Progress disappeared | Site data cleared, different origin/port, private window, or storage disabled. |
| Reset button is missing | It appears only when at least one test is completed. |
| Tests fail with “No Chrome/Chromium binary found” | Set `CHROME_PATH=/path/to/chrome`. |
| Port 8765 is busy | `BASE_URL=http://127.0.0.1:9000 npm run test:e2e`, or change `npm start`. |

---

## Credits and licence

- Built as an offline study aid for personal TCF Canada preparation.
- Code, tests and documentation: **MIT** — see [LICENSE](LICENSE).
- Exam content (`tcf/data.js`, `tcf/media/`): **not covered by the MIT licence**;
  rights remain with their original owners. See [NOTICE.md](NOTICE.md).
- TCF Canada and related marks belong to France Éducation international. This
  project is unofficial and not endorsed by or affiliated with that
  organisation.
