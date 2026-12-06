#!/usr/bin/env node
/**
 * End-to-end checks for the TCF Canada trainer.
 *
 * Drives a real headless Chromium over the DevTools protocol:
 * no Playwright/Puppeteer dependency, only Node 22+ and a Chrome binary.
 *
 *   node tests/e2e.mjs
 *   SHOTS_DIR=docs/screenshots node tests/e2e.mjs   # refresh documentation shots
 *   CHROME_PATH=/path/to/chrome node tests/e2e.mjs
 *   BASE_URL=http://127.0.0.1:9000 node tests/e2e.mjs
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS_DIR = process.env.SHOTS_DIR
  ? path.resolve(process.env.SHOTS_DIR)
  : process.argv.includes('--screenshots')
    ? path.join(ROOT, 'docs', 'screenshots')
    : null;
const BASE_URL = (process.env.BASE_URL || 'http://127.0.0.1:8765').replace(/\/$/, '');
const VIEWPORT = { width: 1440, height: 1000 };
const MOBILE = { width: 390, height: 844 };

/* ── Locate Chromium ─────────────────────────────────────────── */
function findChrome() {
  const home = os.homedir();
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
  ].filter(Boolean);

  const playwright = path.join(home, '.cache', 'ms-playwright');
  if (fs.existsSync(playwright)) {
    for (const entry of fs.readdirSync(playwright)) {
      if (!entry.startsWith('chromium')) continue;
      candidates.push(path.join(playwright, entry, 'chrome-linux64', 'chrome'));
      candidates.push(path.join(playwright, entry, 'chrome-linux', 'chrome'));
      candidates.push(path.join(playwright, entry, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'));
    }
  }
  return candidates.find(p => { try { return fs.statSync(p).isFile(); } catch { return false; } }) || null;
}

/* ── Local static server ─────────────────────────────────────── */
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function reachable(url, timeout = 1500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

let server = null;
async function ensureServer() {
  if (BASE_URL.startsWith('file:')) return; // opened straight from disk
  if (await reachable(`${BASE_URL}/index.html`)) return;
  const parsed = new URL(BASE_URL);
  if (!['127.0.0.1', 'localhost'].includes(parsed.hostname)) {
    throw new Error(`Cannot reach ${BASE_URL} and it is not a local address.`);
  }
  console.log(`Starting static server on port ${parsed.port || 80}...`);
  server = spawn('python3', ['-m', 'http.server', parsed.port || '80', '--bind', parsed.hostname, '--directory', path.join(ROOT, 'tcf')], {
    cwd: ROOT,
    stdio: 'ignore'
  });
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    if (await reachable(`${BASE_URL}/index.html`)) return;
  }
  throw new Error('Static server did not start in time. Is python3 installed?');
}

/* ── Launch Chrome and connect ───────────────────────────────── */
const chromePath = findChrome();
if (!chromePath) {
  console.error('No Chrome/Chromium binary found. Set CHROME_PATH=/path/to/chrome.');
  process.exit(1);
}

await ensureServer();

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tcf-e2e-'));
const chrome = spawn(chromePath, [
  '--headless',
  '--no-sandbox',
  '--disable-gpu',
  '--hide-scrollbars',
  '--autoplay-policy=no-user-gesture-required',
  `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
  '--remote-debugging-port=0',
  `--user-data-dir=${profile}`,
  'about:blank'
], { stdio: 'ignore' });

async function waitForDebugger() {
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 80; i++) {
    if (fs.existsSync(portFile)) {
      const [port] = fs.readFileSync(portFile, 'utf8').split('\n');
      if (port) return Number(port);
    }
    await sleep(100);
  }
  throw new Error('Chrome did not expose a DevTools port.');
}

const debugPort = await waitForDebugger();
const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
const target = targets.find(t => t.type === 'page');
if (!target) throw new Error('No page target in Chrome.');

const ws = new WebSocket(target.webSocketDebuggerUrl);
let messageId = 0;
const pending = new Map();
const exceptions = [];
const consoleErrors = [];

ws.onmessage = event => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    exceptions.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text);
  }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    consoleErrors.push(msg.params.args.map(a => a.value ?? a.description).join(' '));
  }
};
await new Promise(resolve => { ws.onopen = resolve; });

const send = (method, params = {}) => new Promise(resolve => {
  const id = ++messageId;
  pending.set(id, resolve);
  ws.send(JSON.stringify({ id, method, params }));
});

async function evaluate(expression) {
  const reply = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (reply.result?.exceptionDetails) {
    throw new Error(reply.result.exceptionDetails.exception?.description || reply.result.exceptionDetails.text);
  }
  return reply.result?.result?.value;
}

async function navigate(url) {
  await send('Page.navigate', { url });
  await sleep(1400);
}

async function screenshot(name) {
  if (!SHOTS_DIR) return;
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(SHOTS_DIR, `${name}.png`), Buffer.from(shot.result.data, 'base64'));
}

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: VIEWPORT.width, height: VIEWPORT.height, deviceScaleFactor: 1, mobile: false
  });

  /* 1 ── Home screen ─────────────────────────────────────────── */
  await navigate(`${BASE_URL}/index.html`);
  await evaluate("localStorage.removeItem('tcf_progress')");
  await navigate(`${BASE_URL}/index.html`);

  check('home shows 80 test cards',
    await evaluate("document.querySelectorAll('.test-card').length") === 80);

  const writtenLabels = await evaluate(
    "[...document.querySelectorAll('#grid-ecrite .tc-num')].slice(0,12).map(e => e.textContent).join(',')");
  check('written tests are ordered 1..12', writtenLabels === '1,2,3,4,5,6,7,8,9,10,11,12', writtenLabels);

  const firstHref = await evaluate("document.querySelector('#grid-ecrite .test-card').getAttribute('href')");
  check('cards are real links', firstHref === 'quiz.html?slug=comprehension-ecrite-test-1', firstHref);

  check('reset control is hidden without progress',
    await evaluate("document.getElementById('btn-reset-progress').classList.contains('hidden')") === true);
  await screenshot('01-home');

  await evaluate("App.switchTab('orale')");
  const oralLabels = await evaluate(
    "[...document.querySelectorAll('#grid-orale .tc-num')].slice(0,4).map(e => e.textContent).join(',')");
  check('oral tab switches and is ordered 1..4', oralLabels === '1,2,3,4', oralLabels);
  await evaluate("App.switchTab('ecrite')");

  /* 2 ── Card → mode selection ──────────────────────────────── */
  await evaluate("document.querySelectorAll('#grid-ecrite .test-card')[1].click()");
  await sleep(1200);
  check('card 2 opens written test 2',
    (await evaluate('location.search')).includes('comprehension-ecrite-test-2'));
  check('mode selection is visible',
    await evaluate("!document.getElementById('view-mode-select').classList.contains('hidden')") === true);
  const modeMeta = await evaluate("document.getElementById('mode-meta').textContent");
  check('mode screen shows questions and duration',
    modeMeta.includes('39 questions') && modeMeta.includes('60 minutes'), modeMeta);
  await screenshot('02-mode-selection');

  check('mode card starts the quiz with Enter', await evaluate(`(() => {
    const card = document.querySelector('.mode-card');
    card.focus();
    card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    return !document.getElementById('view-quiz').classList.contains('hidden');
  })()`) === true);

  /* 3 ── Written question + training feedback ───────────────── */
  await navigate(`${BASE_URL}/quiz.html?slug=comprehension-ecrite-test-1`);
  await evaluate("window.startQuiz('train')");
  await sleep(700);

  const written = await evaluate(`JSON.stringify({
    title: document.getElementById('quiz-title').textContent,
    imgWidth: document.getElementById('q-img')?.naturalWidth,
    options: document.querySelectorAll('.opt-btn').length,
    pills: document.querySelectorAll('.q-pill').length,
    timer: document.getElementById('quiz-timer').textContent
  })`);
  const writtenState = JSON.parse(written);
  check('written question renders image, 4 options, 39 pills and timer',
    writtenState.imgWidth > 0 && writtenState.options === 4 && writtenState.pills === 39
      && writtenState.timer.includes('60:00'), written);
  await screenshot('03-written-question');

  await evaluate("document.querySelectorAll('.opt-btn')[0].click()");
  await sleep(400);
  const feedback = await evaluate(`JSON.stringify({
    explanation: !!document.querySelector('.inline-expl'),
    correct: !!document.querySelector('.opt-btn.correct-ans'),
    wrong: !!document.querySelector('.opt-btn.wrong-ans'),
    locked: [...document.querySelectorAll('.opt-btn')].every(b => b.disabled)
  })`);
  const feedbackState = JSON.parse(feedback);
  check('training mode corrects, explains and locks choices',
    feedbackState.explanation && feedbackState.correct && feedbackState.wrong && feedbackState.locked, feedback);
  await screenshot('04-written-feedback');

  /* 4 ── Missing image → passage fallback ───────────────────── */
  await navigate(`${BASE_URL}/quiz.html?slug=comprehension-ecrite-test-2`);
  await evaluate("window.startQuiz('train'); document.querySelectorAll('.q-pill')[1].click();");
  await sleep(1800);
  const fallback = await evaluate(`JSON.stringify({
    imageHidden: document.getElementById('q-img')?.style.display === 'none',
    passageVisible: !document.getElementById('q-passage-fallback')?.hidden,
    passageLength: document.getElementById('q-passage-fallback')?.textContent.trim().length
  })`);
  const fallbackState = JSON.parse(fallback);
  check('missing image falls back to the text passage',
    fallbackState.imageHidden && fallbackState.passageVisible && fallbackState.passageLength > 20, fallback);
  await screenshot('05-missing-image-fallback');

  // Answer, leave and return: the failed image should not be requested again.
  await evaluate("document.querySelectorAll('[data-idx]')[0].click()");
  await sleep(250);
  await evaluate("document.querySelectorAll('.q-pill')[0].click(); document.querySelectorAll('.q-pill')[1].click();");
  await sleep(500);
  const cachedFallback = JSON.parse(await evaluate(`JSON.stringify({
    imageRemoved: document.getElementById('q-img') === null,
    passageVisible: !document.getElementById('q-passage-fallback')?.hidden
  })`));
  check('missing image is remembered between renders',
    cachedFallback.imageRemoved && cachedFallback.passageVisible, JSON.stringify(cachedFallback));

  await navigate(`${BASE_URL}/quiz.html?slug=comprehension-ecrite-test-3`);
  await evaluate("window.startQuiz('train'); document.querySelectorAll('.q-pill')[29].click();");
  await sleep(1800);
  const sanitized = await evaluate(`JSON.stringify({
    visible: !document.getElementById('q-passage-fallback')?.hidden,
    text: document.getElementById('q-passage-fallback')?.textContent.trim() || ''
  })`);
  const sanitizedState = JSON.parse(sanitized);
  check('HTML-encoded passage is converted to readable text',
    sanitizedState.visible && sanitizedState.text.length > 200
      && !/\\\\u003|class=|style=|<\/?div/i.test(sanitizedState.text),
    `${sanitizedState.text.length} chars`);

  /* 5 ── Media fallback chains ──────────────────────────────── */
  await navigate(`${BASE_URL}/quiz.html?slug=comprehension-orale-test-30`);
  await evaluate("window.startQuiz('train')");
  await sleep(2200);
  const webp = JSON.parse(await evaluate(
    "JSON.stringify({src: document.getElementById('q-img')?.currentSrc, width: document.getElementById('q-img')?.naturalWidth})"));
  check('WebP image fallback loads', webp.src?.endsWith('.webp') && webp.width > 0, webp.src);

  await navigate(`${BASE_URL}/quiz.html?slug=comprehension-orale-test-34`);
  await evaluate("window.startQuiz('train')");
  await sleep(2600);
  const ogg = JSON.parse(await evaluate(
    "JSON.stringify({src: document.getElementById('q-audio')?.currentSrc, duration: document.getElementById('q-audio')?.duration})"));
  check('OGG audio fallback loads', ogg.src?.endsWith('.ogg') && ogg.duration > 0, ogg.src);

  await navigate(`${BASE_URL}/quiz.html?slug=comprehension-orale-test-32`);
  await evaluate("window.startQuiz('train')");
  await sleep(2200);
  const wav = JSON.parse(await evaluate(
    "JSON.stringify({src: document.getElementById('q-audio')?.currentSrc, duration: document.getElementById('q-audio')?.duration})"));
  check('WAV audio fallback loads', wav.src?.endsWith('.wav') && wav.duration > 0, wav.src);

  await navigate(`${BASE_URL}/quiz.html?slug=comprehension-orale-test-26`);
  await evaluate("window.startQuiz('train'); document.querySelectorAll('.q-pill')[1].click();");
  await sleep(1600);
  const jpg = JSON.parse(await evaluate(
    "JSON.stringify({src: document.getElementById('q-img')?.currentSrc, width: document.getElementById('q-img')?.naturalWidth})"));
  check('JPG image fallback loads', jpg.src?.endsWith('.jpg') && jpg.width > 0, jpg.src);
  await screenshot('06-oral-question');

  /* 6 ── Answering does not restart the audio ───────────────── */
  await navigate(`${BASE_URL}/quiz.html?slug=comprehension-oral-test-1`);
  await evaluate("window.startQuiz('train')");
  await sleep(1200);
  const oralTimer = await evaluate("document.getElementById('quiz-timer').textContent");
  check('oral tests use the 35-minute timer', /⏱ (34:5\d|35:00)/.test(oralTimer), oralTimer);
  const before = Number(await evaluate(`(() => {
    const a = document.getElementById('q-audio');
    a.currentTime = 0.4;
    a.play();
    return a.currentTime;
  })()`));
  await sleep(700);
  const playingBefore = Number(await evaluate("document.getElementById('q-audio').currentTime"));
  await evaluate("document.querySelectorAll('[data-idx]')[0].click()");
  await sleep(700);
  const afterAnswer = JSON.parse(await evaluate(`JSON.stringify({
    time: document.getElementById('q-audio').currentTime,
    paused: document.getElementById('q-audio').paused,
    audioElements: document.querySelectorAll('audio').length
  })`));
  check('audio keeps playing across an answer',
    playingBefore > before && afterAnswer.time >= playingBefore && !afterAnswer.paused
      && afterAnswer.audioElements === 1,
    `${playingBefore.toFixed(2)}s → ${afterAnswer.time.toFixed(2)}s, ${afterAnswer.audioElements} element(s)`);

  /* 7 ── Keyboard shortcuts ─────────────────────────────────── */
  await navigate(`${BASE_URL}/quiz.html?slug=comprehension-ecrite-test-5`);
  await evaluate("window.startQuiz('train')");
  await sleep(400);
  const keyboard = await evaluate(`(() => {
    const press = k => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    press('ArrowRight');
    const afterArrow = document.querySelector('.q-num-badge').textContent;
    press('2');
    const selected = !!document.querySelector('.opt-btn.sel');
    const corrected = !!document.querySelector('.inline-expl');
    return JSON.stringify({ afterArrow, selected, corrected });
  })()`);
  const keyboardState = JSON.parse(keyboard);
  check('keyboard shortcuts navigate and answer',
    keyboardState.afterArrow.includes('2 / 39') && keyboardState.selected && keyboardState.corrected, keyboard);

  /* 8 ── Perfect score, results and review ──────────────────── */
  await navigate(`${BASE_URL}/quiz.html?slug=comprehension-ecrite-test-1`);
  await evaluate("window.startQuiz('train')");
  await sleep(500);
  for (let i = 0; i < 39; i++) {
    const clicked = await evaluate(`(() => {
      const test = TCF_DATA.find(t => t.series_slug === 'comprehension-ecrite-test-1');
      const q = test.questions[${i}];
      const buttons = document.querySelectorAll('[data-idx]');
      const button = buttons[q.correctAnswerIndex];
      if (!button) return 'missing';
      button.click();
      return 'ok';
    })()`);
    if (clicked !== 'ok') { check(`answer question ${i + 1}`, false, clicked); break; }
    await sleep(30);
    if (i < 38) { await evaluate("document.getElementById('btn-next').click()"); await sleep(30); }
  }
  check('all 39 questions answered',
    (await evaluate("document.getElementById('q-prog-txt').textContent")).startsWith('39 / 39'));

  await evaluate("document.getElementById('btn-finish').click()");
  await sleep(900);
  const perfect = JSON.parse(await evaluate(`JSON.stringify({
    stats: document.getElementById('score-stats').innerText.replace(/\\n/g, ' | '),
    reviews: document.querySelectorAll('.rev-item').length,
    stored: JSON.parse(localStorage.getItem('tcf_progress'))['comprehension-ecrite-test-1']
  })`));
  check('perfect score is 39/39, 699/699 and 100%',
    perfect.stats.includes('39/39') && perfect.stats.includes('699/699') && perfect.stats.includes('100%'),
    perfect.stats);
  check('perfect score shows no weak level', perfect.stats.includes('—'));
  check('results list all 39 review rows', perfect.reviews === 39, String(perfect.reviews));
  check('progress is persisted', perfect.stored?.completed === true && perfect.stored.score === 39);

  await evaluate('window.scrollTo(0, 0)');
  await screenshot('07-results');
  const reviewKeyboard = JSON.parse(await evaluate(`(() => {
    const header = document.querySelector('.rev-hdr');
    header.focus();
    header.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    return JSON.stringify({
      expanded: header.getAttribute('aria-expanded'),
      open: header.parentElement.classList.contains('open')
    });
  })()`));
  check('review rows expand with the keyboard',
    reviewKeyboard.expanded === 'true' && reviewKeyboard.open === true, JSON.stringify(reviewKeyboard));
  await sleep(300);
  await evaluate("window.scrollTo(0, document.querySelector('.rev-item').getBoundingClientRect().top + window.scrollY - 70)");
  await sleep(200);
  await screenshot('08-review');

  /* 9 ── Exam mode auto-advance ─────────────────────────────── */
  await navigate(`${BASE_URL}/quiz.html?slug=comprehension-ecrite-test-9`);
  await evaluate("window.startQuiz('exam')");
  await sleep(400);
  await evaluate("document.querySelectorAll('.opt-btn')[0].click()");
  await sleep(700);
  const exam = JSON.parse(await evaluate(`JSON.stringify({
    badge: document.querySelector('.q-num-badge').textContent,
    firstPillAnswered: document.querySelectorAll('.q-pill')[0].classList.contains('answered'),
    feedback: !!document.querySelector('.inline-expl')
  })`));
  check('exam mode advances without feedback',
    exam.badge.includes('2 / 39') && exam.firstPillAnswered && !exam.feedback, JSON.stringify(exam));

  /* 10 ── Timer submits at 00:00 ────────────────────────────── */
  await navigate(`${BASE_URL}/quiz.html?slug=comprehension-ecrite-test-3`);
  await evaluate(`(() => {
    window.setInterval = fn => { window.__tick = fn; return 1; };
    window.startQuiz('exam');
  })()`);
  await sleep(200);
  await evaluate("document.querySelectorAll('.q-pill')[38].click(); document.getElementById('btn-finish').click();");
  await sleep(200);
  const dialogOpen = await evaluate("!document.getElementById('confirm-overlay').classList.contains('hidden')");
  const timeout = JSON.parse(await evaluate(`(() => {
    for (let i = 0; i < 3601; i++) window.__tick();
    return JSON.stringify({
      resultsVisible: !document.getElementById('view-results').classList.contains('hidden'),
      subtitle: document.getElementById('res-sub').textContent,
      timer: document.getElementById('quiz-timer').textContent,
      dialogHidden: document.getElementById('confirm-overlay').classList.contains('hidden')
    });
  })()`));
  check('timer at 00:00 auto-submits and closes an open dialog',
    dialogOpen && timeout.resultsVisible && timeout.dialogHidden
      && timeout.subtitle.includes('Temps écoulé'), JSON.stringify(timeout));
  await evaluate('window.scrollTo(0, 0)');
  await screenshot('09-timeout-results');

  /* 11 ── Home progress and reset ───────────────────────────── */
  await navigate(`${BASE_URL}/index.html`);
  const homeProgress = JSON.parse(await evaluate(`JSON.stringify({
    done: document.getElementById('stat-done').textContent,
    average: document.getElementById('stat-avg').textContent,
    resetVisible: !document.getElementById('btn-reset-progress').classList.contains('hidden'),
    doneCards: document.querySelectorAll('.test-card.done').length
  })`));
  check('home shows saved progress and reset control',
    Number(homeProgress.done) >= 2 && homeProgress.resetVisible && homeProgress.doneCards >= 2,
    JSON.stringify(homeProgress));
  await screenshot('13-home-progress');

  await evaluate("window.confirm = () => true; document.getElementById('btn-reset-progress').click();");
  await sleep(1200);
  check('reset clears progress',
    await evaluate(`JSON.stringify({
      done: document.getElementById('stat-done').textContent,
      hidden: document.getElementById('btn-reset-progress').classList.contains('hidden'),
      stored: localStorage.getItem('tcf_progress')
    })`) === '{"done":"0","hidden":true,"stored":null}');

  /* 12 ── Mobile layout ─────────────────────────────────────── */
  await send('Emulation.setDeviceMetricsOverride', {
    width: MOBILE.width, height: MOBILE.height, deviceScaleFactor: 1, mobile: true
  });

  await navigate(`${BASE_URL}/index.html`);
  const mobileHome = JSON.parse(await evaluate(`JSON.stringify({
    overflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
    cards: document.querySelectorAll('.test-card').length
  })`));
  check('mobile home has no horizontal overflow', mobileHome.overflow && mobileHome.cards === 80);
  await screenshot('10-mobile-home');

  await navigate(`${BASE_URL}/quiz.html?slug=comprehension-ecrite-test-2`);
  await evaluate("window.startQuiz('train')");
  await sleep(600);
  const mobileQuiz = JSON.parse(await evaluate(`JSON.stringify({
    direction: getComputedStyle(document.querySelector('.q-card')).flexDirection,
    optionWidth: Math.round(document.querySelector('.opt-btn').getBoundingClientRect().width),
    sidebarWidth: Math.round(document.querySelector('.q-sidebar').getBoundingClientRect().width),
    clipped: document.querySelector('.opt-btn .opt-text').scrollWidth
      > document.querySelector('.opt-btn .opt-text').clientWidth,
    overflow: document.documentElement.scrollWidth <= window.innerWidth + 1
  })`));
  check('mobile quiz stacks and options fit',
    mobileQuiz.direction === 'column' && mobileQuiz.optionWidth > 250
      && mobileQuiz.sidebarWidth === MOBILE.width && !mobileQuiz.clipped && mobileQuiz.overflow,
    JSON.stringify(mobileQuiz));
  await screenshot('11-mobile-quiz');

  await navigate(`${BASE_URL}/quiz.html?slug=comprehension-ecrite-test-3`);
  await evaluate(`(() => {
    window.setInterval = fn => { window.__tick = fn; return 1; };
    window.startQuiz('exam');
  })()`);
  await sleep(200);
  await evaluate('for (let i = 0; i < 3601; i++) window.__tick()');
  await sleep(500);
  const mobileResults = JSON.parse(await evaluate(`JSON.stringify({
    overflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
    innerOverflow: document.querySelector('.results-wrap').scrollWidth
      <= document.querySelector('.results-wrap').clientWidth + 1,
    actions: document.querySelectorAll('.res-actions .res-btn').length,
    reviews: document.querySelectorAll('.rev-item').length
  })`));
  check('mobile results have no horizontal overflow',
    mobileResults.overflow && mobileResults.innerOverflow && mobileResults.actions === 2
      && mobileResults.reviews === 39, JSON.stringify(mobileResults));
  await screenshot('12-mobile-results');

  await send('Emulation.clearDeviceMetricsOverride');

  /* 13 ── Runtime health ────────────────────────────────────── */
  check('no uncaught JavaScript exceptions', exceptions.length === 0, exceptions.slice(0, 3).join(' / '));
  check('no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' / '));

  const failed = results.filter(r => !r.ok);
  console.log(`\nSUMMARY ${results.length - failed.length}/${results.length} passed`);
  if (SHOTS_DIR) console.log(`Screenshots written to ${SHOTS_DIR}`);
  process.exitCode = failed.length ? 1 : 0;
} catch (err) {
  console.error('\nE2E run crashed:', err.message);
  process.exitCode = 1;
} finally {
  try { ws.close(); } catch { /* ignore */ }
  chrome.kill();
  if (server) server.kill();
  await sleep(300);
  fs.rmSync(profile, { recursive: true, force: true });
  process.exit(results.filter(r => !r.ok).length || process.exitCode ? 1 : 0);
}
