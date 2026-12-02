/* ==============================================
   quiz.js — Quiz engine + results logic
   TCF Canada Practice Quiz App
   ============================================== */

(function () {
  'use strict';

  var LETTERS     = ['A', 'B', 'C', 'D'];
  var STORAGE_KEY = 'tcf_progress';

  /* ─────────────────────────────────────────────
     STATE
  ───────────────────────────────────────────── */
  var S = {
    test:         null,
    questions:    [],
    isOrale:      false,
    currentIdx:   0,
    answers:      {},   // orderIndex (1-based) → selectedIdx (0-based)
    revealed:     {},   // orderIndex → true (if revealed without guessing)
    durationSecs: 3600,
    timerSecs:    3600,
    timerInterval: null,
    mode:         'exam', // 'exam' or 'train'
    finished:     false,
    endReason:    null,    // 'timeout' when the timer submits the test
    imgSrc:       {},      // orderIndex → resolved image URL
    audioSrc:     {}       // orderIndex → resolved audio URL
  };

  /* ─────────────────────────────────────────────
     UTILITIES
  ───────────────────────────────────────────── */
  function esc(s) {
    return String(s || '')
      .replace(/&/g,'&amp;').replace(/</g,'&lt;')
      .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  /* Some extracted passages contain HTML or double-escaped \u003c markup.
     Turn them into readable text for the image fallback. */
  function readablePassage(raw) {
    var text = String(raw || '');
    if (text.indexOf('\\u003') !== -1 || /<\/?[a-z]/i.test(text)) {
      for (var pass = 0; pass < 2; pass++) {
        text = text.replace(/\\+u([0-9a-f]{4})/gi, function (_, hex) {
          return String.fromCharCode(parseInt(hex, 16));
        });
        text = text.replace(/\\+"/g, '"').replace(/\\\\/g, '\\');
      }
      try {
        var doc = new DOMParser().parseFromString(text, 'text/html');
        text = doc.body.textContent || text;
      } catch (e) {
        text = text.replace(/<[^>]+>/g, ' ');
      }
    }
    return text
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s*\n+/g, '\n')
      .trim();
  }

  function imgPath(slug, idx) {
    return './media/' + slug + '_q' + idx + '_image.png';
  }
  function imgFallback(slug, idx) {
    return './media/' + slug + '_q' + idx + '_image.jpg';
  }
  function imgFallbackWebp(slug, idx) {
    return './media/' + slug + '_q' + idx + '_image.webp';
  }
  function audioPath(slug, idx) {
    return './media/' + slug + '_q' + idx + '_audio.mp3';
  }
  function audioFallback(slug, idx) {
    return './media/' + slug + '_q' + idx + '_audio.wav';
  }
  function audioFallbackOgg(slug, idx) {
    return './media/' + slug + '_q' + idx + '_audio.ogg';
  }

  /* Media candidates differ per question, so the fallback chain is derived
     from the current URL instead of a counter. That keeps it correct even
     when a resolved URL is restored after a re-render. */
  function captureMedia() {
    var media = { imgSrc: null, audioSrc: null, audioTime: 0, audioPlaying: false };
    var img = document.getElementById('q-img');
    if (img && img.style.display !== 'none' && img.currentSrc) {
      media.imgSrc = img.currentSrc;
    }
    var audio = document.getElementById('q-audio');
    if (audio && audio.style.display !== 'none') {
      media.audioSrc   = audio.currentSrc || null;
      media.audioTime  = audio.currentTime || 0;
      media.audioPlaying = !audio.paused && !audio.ended;
      // Stop the outgoing element: a detached <audio> can keep playing.
      audio.pause();
    }
    return media;
  }

  function getProgress() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); }
    catch (e) { return {}; }
  }
  function saveProgress(data) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
    catch (e) { /* ignore */ }
  }

  function lvlClass(level) {
    // A1 → a1, B2 → b2 etc.
    return 'lvl-' + (level || 'a1').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function answeredCount() {
    return Object.keys(S.answers).length;
  }

  /* ─────────────────────────────────────────────
     TIMER
  ───────────────────────────────────────────── */
  function startTimer() {
    renderTimer();
    S.timerInterval = setInterval(function () {
      if (S.finished) return;
      if (S.timerSecs > 0) S.timerSecs--;
      renderTimer();
      if (S.timerSecs <= 0) {
        S.endReason = 'timeout';
        showResults();
      }
    }, 1000);
  }

  function renderTimer() {
    var sec = S.timerSecs;
    var m   = Math.floor(sec / 60);
    var s   = sec % 60;
    var el  = document.getElementById('quiz-timer');
    if (!el) return;
    el.textContent = '⏱ ' + pad(m) + ':' + pad(s);
    el.className = 'q-timer';
    if (sec < 600) el.classList.add('warn');
    if (sec < 60)  el.classList.add('crit');
  }

  function pad(n) { return String(n).padStart(2, '0'); }

  function stopTimer() {
    if (S.timerInterval) { clearInterval(S.timerInterval); S.timerInterval = null; }
  }

  /* ─────────────────────────────────────────────
     NAVIGATOR PILLS
  ───────────────────────────────────────────── */
  function renderNav() {
    var container = document.getElementById('q-pills');
    if (!container) return;
    container.innerHTML = '';
    S.questions.forEach(function (q, i) {
      var pill = document.createElement('button');
      pill.textContent = i + 1;
      pill.setAttribute('aria-label', 'Question ' + (i + 1));
      pill.className = 'q-pill';
      if (i === S.currentIdx) {
        pill.classList.add('current');
        pill.setAttribute('aria-current', 'step');
      } else if (S.answers[q.orderIndex] !== undefined) {
        pill.classList.add('answered');
      }
      pill.addEventListener('click', function () { goTo(i); });
      container.appendChild(pill);
    });

    // Scroll current pill into view
    var cur = container.children[S.currentIdx];
    if (cur) cur.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }

  /* ─────────────────────────────────────────────
     FOOTER CONTROLS
  ───────────────────────────────────────────── */
  function renderFooter() {
    var isFirst  = S.currentIdx === 0;
    var isLast   = S.currentIdx === S.questions.length - 1;
    var answered = answeredCount();
    var total    = S.questions.length;

    var btnPrev   = document.getElementById('btn-prev');
    var btnNext   = document.getElementById('btn-next');
    var btnFinish = document.getElementById('btn-finish');
    var fill      = document.getElementById('q-prog-fill');
    var txt       = document.getElementById('q-prog-txt');

    if (btnPrev)   btnPrev.disabled = isFirst;
    if (btnNext)   btnNext.classList.toggle('hidden', isLast);
    if (btnFinish) btnFinish.classList.toggle('hidden', !isLast);
    if (fill)      fill.style.width = (answered / total * 100) + '%';
    if (txt)       txt.textContent  = answered + ' / ' + total + ' répondues';
    var bar = document.getElementById('q-prog-bar');
    if (bar) {
      bar.setAttribute('aria-valuenow', answered);
      bar.setAttribute('aria-valuemax', total);
    }
  }

  /* ─────────────────────────────────────────────
     QUESTION RENDERING
  ───────────────────────────────────────────── */
  function renderQuestion(media, preserveScroll) {
    var q    = S.questions[S.currentIdx];
    var slug = S.test.series_slug;
    var body = document.getElementById('q-body');
    if (!body) return;

    var selectedIdx = S.answers[q.orderIndex];
    var lc          = lvlClass(q.level);
    var pts         = q.points || 3;
    var showImg     = !S.isOrale || (q.imageUrl !== null && q.imageUrl !== undefined);
    var imgMissing  = S.imgSrc[q.orderIndex] === 'missing';
    var audioMissing = S.audioSrc[q.orderIndex] === 'missing';

    /* ── Build HTML ─── */
    var html = '';

    // Meta row
    html += '<div class="q-meta">';
    html += '<span class="q-num-badge">Question ' + (S.currentIdx + 1) + ' / ' + S.questions.length + '</span>';
    html += '<span class="level-badge ' + lc + '">' + esc(q.level || '') + '</span>';
    html += '<span class="q-pts-badge">' + pts + ' pts</span>';
    html += '</div>';

    // Card
    html += '<div class="q-card" id="q-card">';

    // Start top section for media and text
      html += '<div class="q-top-section">';
      
      // Question text
      var qText = (q.question && q.question.trim()) ? q.question : "Choisissez la bonne réponse :";
      html += '<p class="q-text">' + esc(qText) + '</p>';
  
      // Passage (text fallback when a written document image is missing)
      var hasPassage = !S.isOrale && q.passage && q.passage.trim();
      if (hasPassage) {
        html += '<blockquote class="q-passage" id="q-passage-fallback"' + (imgMissing ? '' : ' hidden') + '>' + esc(readablePassage(q.passage)) + '</blockquote>';
      }
  
      // Image
      if (showImg && !imgMissing) {
        var startImg = (media && media.imgSrc) || S.imgSrc[q.orderIndex] || imgPath(slug, q.orderIndex);
        html += '<img id="q-img" class="q-image" src="' + startImg + '" alt="Document de la question">';
        html += '<p class="media-error" id="q-img-error" hidden>Document indisponible.</p>';
      } else if (showImg && imgMissing && !hasPassage) {
        html += '<p class="media-error">Document indisponible.</p>';
      }
  
      // Audio (orale only)
      if (S.isOrale) {
        if (audioMissing) {
          html += '<div class="audio-wrap"><span class="media-error">Audio indisponible.</span></div>';
        } else {
          var startAudio = (media && media.audioSrc) || S.audioSrc[q.orderIndex] || audioPath(slug, q.orderIndex);
          html += '<div class="audio-wrap">';
          html += '<span class="audio-lbl">🎧 Écoutez l\'extrait audio</span>';
          html += '<audio id="q-audio" controls preload="auto" src="' + startAudio + '"></audio>';
          html += '<span class="media-error" id="q-audio-error" hidden>Audio indisponible.</span>';
          html += '</div>';
        }
      }
      
      html += '</div>'; // End q-top-section
  
      // Answer choices (Bottom Section)
      html += '<div class="q-bottom-section">';
      
      var isAnswered = S.answers[q.orderIndex] !== undefined;
      var isRevealed = S.revealed && S.revealed[q.orderIndex];
      var showFeedback = S.mode === 'train' && (isAnswered || isRevealed);
      var lockChoices = S.mode === 'train' && (isAnswered || isRevealed);

      var isLetterOnly = S.isOrale && (!q.options || q.options.length === 0 || !q.options.some(function(o) { return o && o.trim() !== ''; }));
      
      if (isLetterOnly) {
        // Letter-only big buttons
        html += '<div class="oral-grid">';
        LETTERS.forEach(function (L, idx) {
          var isSel = selectedIdx === idx;
          var btnClass = 'oral-btn' + (isSel ? ' sel' : '');
          var aria = 'Réponse ' + L;
          if (showFeedback) {
            if (idx === q.correctAnswerIndex) {
              btnClass += ' correct-ans';
              aria += ' — réponse correcte';
            } else if (isSel) {
              btnClass += ' wrong-ans';
              aria += ' — votre réponse, incorrecte';
            }
          }
          html += '<button class="' + btnClass + '" data-idx="' + idx + '" aria-label="' + aria + '" aria-pressed="' + isSel + '" aria-keyshortcuts="' + (idx + 1) + '"' + (lockChoices ? ' disabled' : '') + '>' + L + '</button>';
        });
        html += '</div>';
      } else {
        // Text option cards
        html += '<div class="opts-list">';
        var opts = q.options || [];
        opts.forEach(function (opt, idx) {
          var isSel = selectedIdx === idx;
          var btnClass = 'opt-btn' + (isSel ? ' sel' : '');
          if (showFeedback) {
            if (idx === q.correctAnswerIndex) btnClass += ' correct-ans';
            else if (isSel) btnClass += ' wrong-ans';
          }
          var aria = LETTERS[idx] + '. ' + opt;
          if (showFeedback) {
            if (idx === q.correctAnswerIndex) aria += ' — réponse correcte';
            else if (isSel) aria += ' — votre réponse, incorrecte';
          }
          html += '<button class="' + btnClass + '" data-idx="' + idx + '" aria-label="' + esc(aria) + '" aria-pressed="' + isSel + '" aria-keyshortcuts="' + (idx + 1) + '"' + (lockChoices ? ' disabled' : '') + '>';
          html += '<span class="opt-letter">' + LETTERS[idx] + '</span>';
          html += '<span class="opt-text">' + esc(opt) + '</span>';
          html += '</button>';
        });
        html += '</div>';
      }
      
      if (showFeedback) {
        var explText = q.explanation || 'Aucune explication disponible.';
        html += '<div class="inline-expl">';
        if (q.correctAnswer) {
          html += '<strong>Réponse attendue : </strong>' + esc(q.correctAnswer) + '<br><br>';
        }
        html += '<strong>Explication : </strong>' + esc(explText);
        html += '</div>';
      } else if (S.mode === 'train') {
        html += '<button class="btn-reveal" onclick="window.revealAnswer(' + q.orderIndex + ')">Voir la réponse</button>';
      }

      html += '</div>'; // End q-bottom-section

    html += '</div>'; // .q-card

    // Inject
    body.innerHTML = html;
    if (!preserveScroll) {
      body.scrollTop = 0;
      window.scrollTo(0, 0);
    }

    // ── Post-render event handlers ──

    // Image fallback (png → jpg → webp → text passage / message)
    var img = document.getElementById('q-img');
    if (img) {
      var imgIdx = q.orderIndex;
      img.addEventListener('load', function () {
        S.imgSrc[imgIdx] = img.currentSrc || img.src;
        var imgErr = document.getElementById('q-img-error');
        if (imgErr) imgErr.hidden = true;
      });
      img.addEventListener('error', function () {
        var current = img.currentSrc || img.src || '';
        var next = null;
        if (/\.png(\?|$)/i.test(current))      next = imgFallback(slug, imgIdx);
        else if (/\.jpe?g(\?|$)/i.test(current)) next = imgFallbackWebp(slug, imgIdx);

        if (next) {
          img.src = next;
          return;
        }
        img.style.display = 'none';
        S.imgSrc[imgIdx] = 'missing';
        var passage = document.getElementById('q-passage-fallback');
        if (passage) {
          passage.hidden = false;
        } else {
          var imgErr = document.getElementById('q-img-error');
          if (imgErr) imgErr.hidden = false;
        }
      });
    }

    // Answer buttons
    body.querySelectorAll('[data-idx]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        pickAnswer(q.orderIndex, parseInt(btn.getAttribute('data-idx'), 10));
      });
    });

    // Audio playback & fallback (mp3 → wav → ogg → message)
    if (S.isOrale) {
      var audio = document.getElementById('q-audio');
      if (audio) {
        var audioIdx   = q.orderIndex;
        var hasMedia   = !!media;
        var positionSet = false;

        function applyMediaState() {
          if (positionSet) return;
          if (hasMedia && media.audioTime > 0) {
            // Wait for metadata so the position can actually be restored.
            if (!isFinite(audio.duration) || audio.duration <= 0) return;
            audio.currentTime = Math.min(media.audioTime, Math.max(0, audio.duration - 0.15));
          }
          positionSet = true;
          if (hasMedia && !media.audioPlaying) return; // keep the user's paused state
          audio.play().catch(function () { /* browser policy */ });
        }

        audio.addEventListener('loadedmetadata', applyMediaState);
        audio.addEventListener('canplay', applyMediaState);
        if (audio.readyState >= 1) applyMediaState();

        audio.addEventListener('playing', function () {
          S.audioSrc[audioIdx] = audio.currentSrc || audio.src;
        });

        audio.addEventListener('error', function () {
          var current = audio.currentSrc || audio.src || '';
          var next = null;
          if (/\.mp3(\?|$)/i.test(current))      next = audioFallback(slug, audioIdx);
          else if (/\.wav(\?|$)/i.test(current)) next = audioFallbackOgg(slug, audioIdx);

          if (next) {
            audio.src = next;
            audio.load();
            if (!hasMedia || media.audioPlaying) {
              audio.play().catch(function () { /* browser policy */ });
            }
          } else {
            audio.style.display = 'none';
            S.audioSrc[audioIdx] = 'missing';
            var audioErr = document.getElementById('q-audio-error');
            if (audioErr) audioErr.hidden = false;
          }
        });

        // Fresh question: start playing shortly after render.
        setTimeout(applyMediaState, 150);
      }
    }

    renderNav();
    renderFooter();
  }

  window.revealAnswer = function(orderIndex) {
    if (!S.revealed) S.revealed = {};
    S.revealed[orderIndex] = true;
    var media = captureMedia();
    renderQuestion(media, true);
  };

  /* ─────────────────────────────────────────────
     ANSWER SELECTION
  ───────────────────────────────────────────── */
  function pickAnswer(orderIndex, idx) {
    if (S.revealed && S.revealed[orderIndex]) return; // Cannot guess if revealed
    if (S.mode === 'train' && S.answers[orderIndex] !== undefined) return; // Locked in train mode

    // Keep audio playing from where it was and avoid reloading the image.
    var media = captureMedia();

    S.answers[orderIndex] = idx;
    renderQuestion(media, true); // re-render to reflect selected state
    renderNav();
    renderFooter();
    
    // Auto-next logic only in exam mode
    if (S.mode === 'exam' && S.currentIdx < S.questions.length - 1) {
      setTimeout(function () {
        goTo(S.currentIdx + 1);
      }, 350);
    }
  }

  /* ─────────────────────────────────────────────
     NAVIGATION
  ───────────────────────────────────────────── */
  function pauseAudio() {
    var audio = document.getElementById('q-audio');
    if (audio) { audio.pause(); }
  }

  function goTo(idx) {
    if (idx < 0 || idx >= S.questions.length) return;
    pauseAudio();
    S.currentIdx = idx;
    renderQuestion();
  }

  /* ─────────────────────────────────────────────
     CONFIRM DIALOG
  ───────────────────────────────────────────── */
  function confirm(title, msg, onOk) {
    var overlay = document.getElementById('confirm-overlay');
    document.getElementById('cf-title').textContent = title;
    document.getElementById('cf-msg').textContent   = msg;
    overlay.classList.remove('hidden');
    document.getElementById('cf-ok').onclick = function () {
      overlay.classList.add('hidden');
      onOk();
    };
    document.getElementById('cf-cancel').onclick = function () {
      overlay.classList.add('hidden');
    };
    overlay.onkeydown = function (e) {
      if (e.key === 'Escape') overlay.classList.add('hidden');
    };
    document.getElementById('cf-cancel').focus();
  }

  /* ─────────────────────────────────────────────
     RESULTS
  ───────────────────────────────────────────── */
  function computeScore() {
    var correct   = 0;
    var answered  = 0;
    var earnedPts = 0;
    var maxPts    = 0;
    var lvlStats  = {};
    
    S.questions.forEach(function (q) {
      var pts = q.points || 3;
      var lvl = q.level || 'A1';
      maxPts += pts;
      
      if (!lvlStats[lvl]) lvlStats[lvl] = { earned: 0, max: 0 };
      lvlStats[lvl].max += pts;
      
      var ua = S.answers[q.orderIndex];
      if (ua !== undefined) answered++;
      if (ua !== undefined && ua === q.correctAnswerIndex) {
        correct++;
        earnedPts += pts;
        lvlStats[lvl].earned += pts;
      }
    });
    
    var weakestLvl = '—';
    var lowestPct = 101;
    for (var l in lvlStats) {
      if (lvlStats[l].max > 0) {
        var p = (lvlStats[l].earned / lvlStats[l].max) * 100;
        if (p < lowestPct) { lowestPct = p; weakestLvl = l; }
      }
    }
    if (answered === 0 || lowestPct >= 100) weakestLvl = '—';

    return {
      correct:   correct,
      answered:  answered,
      total:     S.questions.length,
      earnedPts: earnedPts,
      maxPts:    maxPts,
      pct:       Math.round(earnedPts / maxPts * 100),
      weakest:   weakestLvl
    };
  }

  function showResults() {
    if (S.finished) return;
    S.finished = true;
    stopTimer();
    pauseAudio();

    // A timeout can fire while the finish/quit dialog is open.
    var overlay = document.getElementById('confirm-overlay');
    if (overlay) overlay.classList.add('hidden');

    var r = computeScore();

    // Persist progress
    var prog = getProgress();
    prog[S.test.series_slug] = {
      completed: true,
      score:     r.correct,
      total:     r.total,
      earnedPts: r.earnedPts,
      maxPts:    r.maxPts,
      pct:       r.pct,
      date:      new Date().toISOString(),
    };
    saveProgress(prog);

    // Switch views
    document.getElementById('view-quiz').classList.add('hidden');
    document.getElementById('view-results').classList.remove('hidden');
    window.scrollTo(0, 0);

    // Heading
    var heading = r.pct >= 80 ? '🎉 Excellent résultat !'
                : r.pct >= 60 ? '👍 Bon travail !'
                :               '📚 Continuez vos efforts !';
    document.getElementById('res-heading').textContent = heading;
    var dateLabel = new Date().toLocaleDateString('fr-FR');
    document.getElementById('res-sub').textContent = S.endReason === 'timeout'
      ? 'Temps écoulé — le test a été soumis automatiquement le ' + dateLabel + ' · Révision complète ci-dessous'
      : 'Test terminé le ' + dateLabel + ' · Révision complète ci-dessous';
    document.getElementById('results-title').textContent = S.test.series_title || '';

    // Score stats
    document.getElementById('score-stats').innerHTML =
      '<div class="score-stat"><div class="score-val">' + r.correct + '/' + r.total + '</div><div class="score-lbl">Bonnes réponses</div></div>' +
      '<div class="score-stat"><div class="score-val">' + r.earnedPts + '/' + r.maxPts + '</div><div class="score-lbl">Points obtenus</div></div>' +
      '<div class="score-stat"><div class="score-val">' + r.pct + '%</div><div class="score-lbl">Score global</div></div>' +
      '<div class="score-stat"><div class="score-val">' + r.weakest + '</div><div class="score-lbl">Point faible</div></div>';

    // Animate bar
    document.getElementById('score-pct-lbl').textContent = r.pct + '%';
    setTimeout(function () {
      var bar = document.getElementById('score-bar-fill');
      if (bar) bar.style.width = r.pct + '%';
    }, 120);

    // Retry
    document.getElementById('btn-retry').onclick = function () {
      window.location.reload();
    };

    renderReview();
  }

  /* ─────────────────────────────────────────────
     REVIEW LIST
  ───────────────────────────────────────────── */
  function renderReview() {
    var list = document.getElementById('review-list');
    if (!list) return;
    var frag = document.createDocumentFragment();

    S.questions.forEach(function (q) {
      var ua       = S.answers[q.orderIndex];
      var answered = ua !== undefined;
      var isRight  = answered && ua === q.correctAnswerIndex;
      var status   = !answered ? 'skipped' : (isRight ? 'correct' : 'wrong');

      var isLetterOnly = S.isOrale && (!q.options || q.options.length === 0 || !q.options.some(function(o) { return o && o.trim() !== ''; }));

      var icon = status === 'correct' ? '✓' : status === 'wrong' ? '✗' : '○';
      var lc   = lvlClass(q.level);

      var item = document.createElement('div');
      item.className = 'rev-item ' + status;

      // Build the 4 options list with colors
      var optsHtml = '<div class="rev-opts-list">';
      LETTERS.forEach(function (L, idx) {
        var optText = isLetterOnly ? L : (L + '. ' + esc((q.options && q.options[idx]) || ''));
        var cls = 'rev-opt';
        if (idx === q.correctAnswerIndex) cls += ' rev-opt-correct';
        if (answered && ua === idx && idx !== q.correctAnswerIndex) cls += ' rev-opt-wrong';
        if (answered && ua === idx && idx === q.correctAnswerIndex) cls += ' rev-opt-correct rev-opt-mine';
        optsHtml += '<div class="' + cls + '">' + optText + '</div>';
      });
      optsHtml += '</div>';

      // Explanation
      var explText = q.explanation || ('La bonne réponse est ' + LETTERS[q.correctAnswerIndex] + '.');
      var explRow = '<div class="rev-expl">' + esc(explText) + '</div>';

      var qTextRev = (q.question && q.question.trim()) ? q.question : "Question sur le document";
      item.innerHTML =
        '<div class="rev-hdr">'
        +   '<span class="rev-icon">' + icon + '</span>'
        +   '<span class="level-badge ' + lc + '" style="flex-shrink:0">' + esc(q.level || '') + '</span>'
        +   '<span class="rev-q-text">' + esc(qTextRev) + '</span>'
        +   '<span class="rev-arrow">▶</span>'
        + '</div>'
        + '<div class="rev-body">'
        +   optsHtml + explRow
        + '</div>';

      // Toggle open/close (click, Enter or Space)
      var revHdr = item.querySelector('.rev-hdr');
      revHdr.setAttribute('role', 'button');
      revHdr.setAttribute('tabindex', '0');
      revHdr.setAttribute('aria-expanded', 'false');
      function toggleReview() {
        var open = item.classList.toggle('open');
        revHdr.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
      revHdr.addEventListener('click', toggleReview);
      revHdr.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
          e.preventDefault();
          toggleReview();
        }
      });

      frag.appendChild(item);
    });

    list.innerHTML = '';
    list.appendChild(frag);
  }

  /* ─────────────────────────────────────────────
     INIT
  ───────────────────────────────────────────── */
  function init() {
    var params = new URLSearchParams(window.location.search);
    var slug   = params.get('slug');

    if (!slug) { window.location.href = 'index.html'; return; }

    var data = window.TCF_DATA;
    if (!data) { alert('Erreur : data.js introuvable.'); return; }

    var test = null;
    for (var i = 0; i < data.length; i++) {
      if (data[i].series_slug === slug) { test = data[i]; break; }
    }
    if (!test) { window.location.href = 'index.html'; return; }

    S.test      = test;
    S.questions = test.questions || [];
    S.isOrale   = (test.category === 'comprehension_orale' || test.category === 'comprehension_oral');
    S.currentIdx = 0;
    S.answers   = {};
    S.revealed  = {};
    S.imgSrc    = {};
    S.audioSrc  = {};
    S.durationSecs = S.isOrale ? 35 * 60 : 60 * 60; // real TCF Canada durations
    S.timerSecs  = S.durationSecs;
    S.finished   = false;
    S.endReason  = null;

    // Page title
    document.getElementById('quiz-title').textContent = test.series_title || slug;
    document.title = 'TCF Canada — ' + (test.series_title || slug);

    var modeMeta = document.getElementById('mode-meta');
    if (modeMeta) {
      modeMeta.textContent = S.questions.length + ' questions · '
        + (S.isOrale ? '35' : '60') + ' minutes · A1 → C2';
    }

    // Show mode selection instead of quiz
    document.getElementById('view-loading').classList.add('hidden');
    document.getElementById('view-mode-select').classList.remove('hidden');

    window.startQuiz = function (mode) {
      S.mode = mode;
      document.getElementById('view-mode-select').classList.add('hidden');
      document.getElementById('view-quiz').classList.remove('hidden');
      
      renderQuestion();
      startTimer();
    };

    // Mode cards are divs with role="button"; make Enter/Space work.
    document.querySelectorAll('.mode-card').forEach(function (card) {
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
          e.preventDefault();
          card.click();
        }
      });
    });

    /* ── Keyboard shortcuts: ←/→ navigate, 1–4 answer ── */
    document.addEventListener('keydown', function (e) {
      if (document.getElementById('view-quiz').classList.contains('hidden')) return;
      if (!document.getElementById('confirm-overlay').classList.contains('hidden')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      var tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'audio' || tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goTo(S.currentIdx + 1);
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goTo(S.currentIdx - 1);
        return;
      }
      if (/^[1-4]$/.test(e.key)) {
        var q = S.questions[S.currentIdx];
        var opts = q.options || [];
        var letterOnly = S.isOrale && !opts.some(function (o) { return o && o.trim(); });
        if (!letterOnly && opts.length < Number(e.key)) return;
        e.preventDefault();
        pickAnswer(q.orderIndex, Number(e.key) - 1);
      }
    });

    /* ── Footer button handlers ── */
    document.getElementById('btn-prev').addEventListener('click', function () {
      goTo(S.currentIdx - 1);
    });
    document.getElementById('btn-next').addEventListener('click', function () {
      goTo(S.currentIdx + 1);
    });
    document.getElementById('btn-finish').addEventListener('click', function () {
      var missing = S.questions.length - answeredCount();
      if (missing > 0) {
        confirm(
          'Terminer l\'examen ?',
          missing + ' question(s) sans réponse. Voulez-vous quand même terminer ?',
          showResults
        );
      } else {
        showResults();
      }
    });
    document.getElementById('btn-quit').addEventListener('click', function () {
      confirm(
        'Quitter l\'examen ?',
        'Votre progression ne sera pas sauvegardée. Voulez-vous vraiment quitter ?',
        function () { S.finished = true; stopTimer(); window.location.href = 'index.html'; }
      );
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

}());
