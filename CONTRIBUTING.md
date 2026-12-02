# Contributing

Thanks for helping improve the TCF Canada trainer. This is a static app with no
build step: HTML, CSS and vanilla JavaScript, plus a very large media folder.

## Before you start

- Read the content notice in [NOTICE.md](NOTICE.md). Do not add copyrighted
  exam material you do not have permission to redistribute.
- Read the "How it works" and "Development" sections of the README.
- Open an issue before a large change (data format, scoring, new features).

## Set up

```bash
git clone <your-fork-url>
cd Tcf-Exam-Training
npm run start          # http://127.0.0.1:8765
```

Node 22+ is needed for the tests; Python 3 is only used to serve the files.

## What to run before opening a pull request

```bash
npm run test:data      # 80 tests, level distribution, media references
npm run test:e2e       # 36 browser checks (needs Chrome/Chromium)
npm test               # both
```

If you changed the UI, refresh the documentation screenshots:

```bash
npm run screenshots
```

`CHROME_PATH=/path/to/chrome` selects a specific browser and
`BASE_URL=file:///absolute/path/to/tcf` runs the same checks from disk.

## Code conventions

- Keep the existing style: ES5-compatible syntax in `tcf/app.js` and
  `tcf/quiz.js` (`var`, `function`), no framework and no bundler.
- Escape every value that comes from `data.js` before inserting it into HTML.
- Never hard-code a media extension: the resolver tries PNG → JPG → WebP for
  images and MP3 → WAV → OGG for audio, then falls back to the text passage.
- Keep the app usable offline. Do not add network calls.
- Preserve keyboard access: real links/buttons, visible focus, Enter/Space
  activation, `aria-*` state on toggles.

## Data changes

`tcf/data.js` is the single source of truth. Each question needs:

```js
{
  orderIndex: 1,            // 1..39, strictly sequential
  level: "A1",              // A1, A2, B1, B2, C1, C2
  points: 3,                // 3, 9, 15, 21, 26, 33
  question: "…",
  passage: "…",             // used when a written image is missing
  imageUrl: "…",            // provenance only, may be null
  audioUrl: null,           // provenance only, may be null
  options: ["…", "…", "…", "…"],
  correctAnswerIndex: 1,    // 0..3
  correctAnswerLetter: "B",
  correctAnswer: "…",
  explanation: "…"
}
```

Run `npm run test:data` after editing the dataset. It checks question counts,
order, level/points mapping, answer indexes, option counts and every media
reference. Missing media is reported as a warning by default; use
`node tests/data.test.mjs --strict` to make it fatal.

## Pull request checklist

- [ ] `npm test` passes.
- [ ] No new files over a few MB (put large media in the existing `media/`
      folder or discuss hosting first).
- [ ] Screenshots refreshed if the UI changed.
- [ ] README updated if behaviour, limits or commands changed.
- [ ] You have the rights to any content you added.
