# Changelog

## 1.0.0 — 2026-12-02

First cleaned-up, documented and tested release.

### Fixed

- Home tests are sorted by their real test number instead of data-array order.
- Test cards are real links (new tab, middle click, keyboard).
- Countdown now submits the test automatically at `00:00`, including when the
  finish/quit dialog is open.
- Reading tests use 60 minutes and listening tests 35 minutes, matching the
  official section durations.
- Missing document images fall back to the question's text passage instead of a
  blank panel.
- Image and audio fallbacks now cover every shipped format:
  PNG → JPG → WebP and MP3 → WAV → OGG.
- Failed media is remembered per question, so a missing image is requested only
  once instead of on every answer.
- Selecting an answer no longer restarts or duplicates the listening audio.
- HTML/double-escaped markup in some passages is converted to readable text.
- Mobile quiz layout stacks correctly at 390 px; answer text is no longer
  clipped.
- Mobile results no longer overflow horizontally.
- “Point faible” shows `—` on a perfect or fully unanswered test.
- Removed mojibake from `quiz.html` and `styles.css`.
- The reset-progress control is now present and clears saved results.
- Mode cards can be started with Enter/Space; review rows expand with the
  keyboard; answer buttons expose correct/wrong state to screen readers.
- Added `←`/`→` navigation and `1`–`4` answer shortcuts.

### Added

- 12 documentation screenshots in `docs/screenshots/`.
- `tests/data.test.mjs`: dataset, scoring and media integrity checks.
- `tests/e2e.mjs`: 36 real-browser checks with no external dependencies.
- GitHub Actions workflow for dataset and browser checks.
- `LICENSE` (MIT, code only), `NOTICE.md` (content rights),
  `CONTRIBUTING.md`, `package.json`, `.gitignore`, `.gitattributes`.
- Favicon and page metadata.

### Changed

- Root `README.md` rewritten with setup, walkthrough, architecture, scoring,
  testing, publishing and troubleshooting.
- `tcf/README.txt` updated to match the current app (it previously referenced
  files that are not included).
