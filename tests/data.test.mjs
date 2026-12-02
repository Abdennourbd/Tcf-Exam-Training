#!/usr/bin/env node
/**
 * Data integrity checks for tcf/data.js and tcf/media/.
 *
 * Run with:  node tests/data.test.mjs
 * Strict:    node tests/data.test.mjs --strict   (missing media fails the run)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TCF = path.join(ROOT, 'tcf');
const MEDIA = path.join(TCF, 'media');
const STRICT = process.argv.includes('--strict');

const failures = [];
const warnings = [];

function check(name, ok, detail = '') {
  if (ok) {
    console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failures.push(name);
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}
function warn(name, detail = '') {
  warnings.push(name);
  console.log(`WARN  ${name}${detail ? ` — ${detail}` : ''}`);
}

/* ── Load data.js without executing it in a browser ───────────── */
const source = fs.readFileSync(path.join(TCF, 'data.js'), 'utf8');
let tests;
try {
  tests = JSON.parse(source.slice(source.indexOf('[')).trim().replace(/;\s*$/, ''));
} catch (err) {
  console.error('Could not parse data.js:', err.message);
  process.exit(1);
}

/* ── Expected shape ───────────────────────────────────────────── */
const LEVELS = { A1: 4, A2: 6, B1: 9, B2: 10, C1: 6, C2: 4 };
const POINTS = { A1: 3, A2: 9, B1: 15, B2: 21, C1: 26, C2: 33 };
const QUESTIONS_PER_TEST = 39;
const EXT = {
  image: ['png', 'jpg', 'jpeg', 'webp', 'gif'],
  audio: ['mp3', 'wav', 'ogg', 'm4a']
};

const written = tests.filter(t => t.category === 'comprehension_ecrite');
const oral = tests.filter(t => t.category === 'comprehension_orale' || t.category === 'comprehension_oral');

check('80 tests in total', tests.length === 80, `found ${tests.length}`);
check('40 written tests', written.length === 40, `found ${written.length}`);
check('40 oral tests', oral.length === 40, `found ${oral.length}`);
check('every slug is unique', new Set(tests.map(t => t.series_slug)).size === tests.length);

const mediaFiles = new Set(fs.readdirSync(MEDIA));
function findMedia(slug, index, kind) {
  return EXT[kind].find(ext => mediaFiles.has(`${slug}_q${index}_${kind}.${ext}`));
}

let missingImages = [];
let missingAudio = [];
let missingExplanations = 0;
let blankQuestions = 0;

for (const test of tests) {
  const label = test.series_slug;
  const questions = test.questions || [];

  check(`${label}: 39 questions`, questions.length === QUESTIONS_PER_TEST, `found ${questions.length}`);
  check(`${label}: question_count matches`, test.question_count === questions.length);

  const indexes = questions.map(q => q.orderIndex);
  check(`${label}: orderIndex is 1..39`, indexes.every((n, i) => n === i + 1));

  const counts = {};
  let maxPoints = 0;
  let mediaMissing = 0;

  for (const q of questions) {
    counts[q.level] = (counts[q.level] || 0) + 1;
    maxPoints += q.points || 0;

    if (POINTS[q.level] !== q.points) {
      check(`${label} Q${q.orderIndex}: points match level`,
        false, `${q.level} → ${q.points}, expected ${POINTS[q.level]}`);
    }
    if (!Number.isInteger(q.correctAnswerIndex) || q.correctAnswerIndex < 0 || q.correctAnswerIndex > 3) {
      check(`${label} Q${q.orderIndex}: valid answer index`, false, String(q.correctAnswerIndex));
    }

    const opts = Array.isArray(q.options) ? q.options : [];
    const textOptions = opts.filter(o => typeof o === 'string' && o.trim());
    const letterOnly = oral.includes(test) && textOptions.length === 0;
    if (!letterOnly && textOptions.length !== 4) {
      check(`${label} Q${q.orderIndex}: four answer options`, false, `found ${textOptions.length}`);
    }
    if (!q.question || !q.question.trim()) blankQuestions++;
    if (!q.explanation || !q.explanation.trim()) missingExplanations++;

    if (q.imageUrl && !findMedia(label, q.orderIndex, 'image')) {
      missingImages.push(`${label} Q${q.orderIndex}`);
      mediaMissing++;
    }
    if (q.audioUrl && !findMedia(label, q.orderIndex, 'audio')) {
      missingAudio.push(`${label} Q${q.orderIndex}`);
      mediaMissing++;
    }
  }

  check(`${label}: level distribution`, Object.keys(LEVELS).every(l => counts[l] === LEVELS[l]),
    JSON.stringify(counts));
  check(`${label}: 699 max points`, maxPoints === 699, String(maxPoints));

  if (mediaMissing) warn(`${label}: ${mediaMissing} missing media file(s)`);
}

if (missingImages.length) {
  warn(`${missingImages.length} referenced images are missing`, missingImages.slice(0, 20).join(', '));
}
if (missingAudio.length) {
  warn(`${missingAudio.length} referenced audio files are missing`, missingAudio.slice(0, 20).join(', '));
}
if (missingExplanations) warn(`${missingExplanations} questions have no explanation`);
if (blankQuestions) warn(`${blankQuestions} questions have no question text`);

check('all referenced audio exists', missingAudio.length === 0, `${missingAudio.length} missing`);
if (STRICT) {
  check('all referenced images exist (strict)', missingImages.length === 0, `${missingImages.length} missing`);
}

/* ── Answer distribution (informational) ──────────────────────── */
const dist = [0, 0, 0, 0];
for (const test of tests) for (const q of test.questions) dist[q.correctAnswerIndex]++;
console.log(`\nAnswer key distribution: A=${dist[0]} B=${dist[1]} C=${dist[2]} D=${dist[3]}`);

console.log(`\n${failures.length === 0 ? 'OK' : 'FAILED'} — ${failures.length} failure(s), ${warnings.length} warning(s)`);
process.exit(failures.length === 0 ? 0 : 1);
