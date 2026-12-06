/* ==============================================
   app.js — Home screen logic
   TCF Canada Practice Quiz App
   ============================================== */

var App = (function () {
  'use strict';

  var STORAGE_KEY = 'tcf_progress';

  /* ── helpers ─────────────────────────────── */
  function getProgress() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); }
    catch (e) { return {}; }
  }

  /* Test numbers come from the slug (e.g. "...-test-12").
     A trailing hyphen exists on one source slug, hence the optional "-". */
  function testNumber(test) {
    var match = String(test.series_slug || '').match(/test-(\d+)-?$/);
    return match ? parseInt(match[1], 10) : null;
  }

  function byTestNumber(a, b) {
    return (testNumber(a) || 0) - (testNumber(b) || 0);
  }

  /* ── reset progress ──────────────────────── */
  function resetProgress() {
    var ok = window.confirm(
      'Effacer tous les résultats enregistrés ? Cette action est définitive.'
    );
    if (!ok) return;
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    window.location.reload();
  }

  /* ── render one grid ─────────────────────── */
  function renderGrid(tests, gridId, progress) {
    var grid = document.getElementById(gridId);
    if (!grid) return;
    grid.innerHTML = '';

    tests.forEach(function (test, i) {
      var num   = testNumber(test) || (i + 1);
      var slug  = test.series_slug;
      var prog  = progress[slug];
      var done  = !!(prog && prog.completed);
      var card  = document.createElement('a');
      card.className = 'test-card' + (done ? ' done' : '');
      card.href      = 'quiz.html?slug=' + encodeURIComponent(slug);
      card.setAttribute('aria-label',
        'Test ' + num + (done ? ' · Score: ' + prog.score + '/' + prog.total : ''));

      var scoreHtml = done
        ? '<div class="tc-score">'
          + prog.score + '/' + prog.total
          + ' · ' + Math.round(prog.earnedPts / prog.maxPts * 100) + '%'
          + '</div>'
        : '';

      card.innerHTML =
        (done ? '<div class="tc-check" aria-hidden="true">✓</div>' : '') +
        '<div class="tc-label">Test</div>' +
        '<div class="tc-num">' + num + '</div>' +
        '<div class="tc-meta">' + (test.question_count || 39) + ' questions</div>' +
        scoreHtml;

      grid.appendChild(card);
    });
  }

  /* ── update header stats ─────────────────── */
  function updateStats(progress, ecrite, orale) {
    var allSlugs = Object.keys(progress).filter(function (k) {
      return progress[k] && progress[k].completed;
    });
    var done = allSlugs.length;
    document.getElementById('stat-done').textContent = done;

    if (done > 0) {
      var totalPct = allSlugs.reduce(function (sum, k) {
        var p = progress[k];
        return sum + (p.earnedPts / p.maxPts * 100);
      }, 0);
      document.getElementById('stat-avg').textContent =
        Math.round(totalPct / done) + '%';
    }

    var eDone = allSlugs.filter(function (k) {
      return ecrite.some(function (t) { return t.series_slug === k; });
    }).length;
    var oDone = allSlugs.filter(function (k) {
      return orale.some(function (t) { return t.series_slug === k; });
    }).length;

    var noteE = document.getElementById('note-ecrite');
    var noteO = document.getElementById('note-orale');
    if (noteE) noteE.textContent = eDone + '/40 complétés';
    if (noteO) noteO.textContent = oDone + '/40 complétés';

    var resetBtn = document.getElementById('btn-reset-progress');
    if (resetBtn) resetBtn.classList.toggle('hidden', done === 0);
  }

  /* ── tab switching ───────────────────────── */
  function switchTab(tab) {
    ['ecrite', 'orale'].forEach(function (t) {
      var sec = document.getElementById('sec-' + t);
      var btn = document.getElementById('tab-' + t);
      var active = (t === tab);
      if (sec) sec.classList.toggle('active', active);
      if (btn) {
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    });
  }

  /* ── init ────────────────────────────────── */
  function init() {
    var data = window.TCF_DATA;
    if (!data) { console.error('TCF_DATA not found — check data.js'); return; }

    var ecrite = data.filter(function (t) {
      return t.category === 'comprehension_ecrite';
    }).sort(byTestNumber);

    var orale = data.filter(function (t) {
      return t.category === 'comprehension_orale' || t.category === 'comprehension_oral';
    }).sort(byTestNumber);

    var resetBtn = document.getElementById('btn-reset-progress');
    if (resetBtn) resetBtn.addEventListener('click', resetProgress);

    var progress = getProgress();
    renderGrid(ecrite, 'grid-ecrite', progress);
    renderGrid(orale,  'grid-orale',  progress);
    updateStats(progress, ecrite, orale);
  }

  /* public API */
  return { init: init, switchTab: switchTab };
}());

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', App.init);
} else {
  App.init();
}
