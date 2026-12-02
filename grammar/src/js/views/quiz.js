// Quiz runner and results. Practice runs give feedback after every
// answer; timed tests and island exams are graded on submission.
import { t, num, getLang } from '../i18n/index.js';
import { localizeQuestion, lessonTitle, islandName } from '../content.js';
import { isCorrect, answered, blankCorrect, model } from '../engine/grading.js';
import { newRun, permutation, runScore, passMark, isRunValid, lessonRunKey } from '../engine/runs.js';
import { lessonStars, pendingErrors } from '../engine/progress.js';
import { dailyReview, isGuidedRun } from '../engine/study.js';
import { esc, de, prose, germanLine, link, button, stars, crumbs, formatDay } from '../components/html.js';
import { icons } from '../components/icons.js';
import { playerBar } from '../components/player.js';
import { expectedWords, updateWritingMeter, writingMeter } from '../components/writing-meter.js';

let hintCount = 0;
let shownQuestion = '';
let timer = 0;

const xpOf = notes => notes.filter(note => note.type === 'xp' || note.type === 'goal').reduce((sum, note) => sum + note.amount, 0);

export function runTitle(app, run) {
  const lang = getLang();
  const { ctx } = app;
  if (run.kind === 'test') return t('testName');
  if (run.kind === 'mixed') return t('mixedName');
  if (run.kind === 'mistakes') return t('mistakesName');
  if (run.kind === 'review') return t('reviewName');
  if (run.kind === 'daily') return t('reviewToday');
  if (run.kind === 'lesson-cards') return t('cardsTitle');
  if (run.kind === 'quick') return t('quickPractice');
  if (run.kind === 'write') return t('realLifeTask');
  if (run.kind === 'repair') return t('missedLesson');
  if (run.kind === 'island') return t('islandRunName', islandName(ctx.islandById.get(run.target), lang));
  if (run.kind === 'exam') return t('examName', islandName(ctx.islandById.get(run.target), lang));
  if (run.kind === 'set') return ctx.practiceSets.get(run.target).title[lang];
  if (run.kind === 'apply') return t('lessonApply');
  return lessonTitle(ctx.lessons.get(run.target), lang);
}

export function getRun(app, key) {
  let run = app.state.runs[key];
  if (run && isRunValid(app.ctx, run)) return run;
  return app.store.update(state => {
    const created = newRun(app.ctx, state, key, { day: app.day() });
    if (created) {
      state.runs[key] = created;
      if (!isGuidedRun(created)) state.lastRun = key;
    } else delete state.runs[key];
    return created;
  });
}

const question = (app, run) => localizeQuestion(app.ctx.questions.get(run.ids[run.position]), getLang());
const save = app => app.store.save();

function retryQuestion(ctx, run, q) {
  if (!['quick', 'lesson', 'apply', 'repair', 'set', 'island', 'mixed', 'mistakes', 'review'].includes(run.kind) || run.retryIds?.includes(q.id)) return null;
  const pilot = ctx.learning.pilot?.[q.lesson]?.retry;
  return [pilot, `apply-${q.lesson}`, ...ctx.lessons.get(q.lesson).questions.filter(item => item.type === q.type).map(item => item.id)]
    .find(id => id && ctx.questions.has(id) && !run.ids.includes(id));
}

export function title(app, route) {
  const run = app.state.runs[route.key];
  return run ? runTitle(app, run) : t('practice');
}

export function render(app, route, embedded = false) {
  const run = getRun(app, route.key);
  if (!run) {
    if (embedded) return `<p class="notice">${t('noQuestions')}</p>`;
    return `${crumbs([['practice', t('practice')]])}<section class="panel"><h1>${t('noQuestions')}</h1><p>${t('noQuestionsText')}</p>
      <div class="actions" style="margin-top:12px">${link('practice', t('allPractice'))}</div></section>`;
  }
  if (!run.finished && run.mode === 'test' && Date.now() >= run.deadline) submit(app, run);
  if (run.finished) {
    if (!embedded) return renderResults(app, run);
    const { correct, total } = runScore(run);
    return `<div class="phase-result"><h2 id="phase-result" tabindex="-1">${t(run.kind === 'lesson-cards' ? 'cardsComplete' : 'guidePracticeDone')}</h2>
      <p>${t(run.kind === 'lesson-cards' ? 'cardsResult' : 'guideScore', num(correct), num(total))}</p>
      ${button('restart', t('newRun'))}</div>`;
  }
  if (!embedded && run.mode === 'practice') return renderPracticePlayer(app, run);
  const q = question(app, run);
  if (shownQuestion !== q.id) {
    shownQuestion = q.id;
    hintCount = 0;
  }
  const grade = run.grades[q.id];
  const checked = typeof grade === 'boolean';
  const graded = run.mode !== 'practice';
  const lesson = app.ctx.lessons.get(q.lesson);
  const previous = run.position > 0;
  const last = run.position === run.ids.length - 1;
  const hintText = q.hints[hintCount - 1];
  const name = embedded ? t(q.card ? 'cardsTitle' : 'tabPractice') : prose(runTitle(app, run));
  const retry = grade === false && retryQuestion(app.ctx, run, q);
  const due = q.transfer ? app.state.transfer[q.lesson]?.due : q.card ? app.state.cards[q.card]?.due : app.state.results[q.id]?.due;
  const heading = embedded ? 'h2' : 'h1';
  return `${embedded ? '' : `<div class="quiz-top"><a class="icon-btn player-close" href="#practice" aria-label="${esc(t('closePractice'))}" title="${esc(t('closePractice'))}">${icons.close}</a>${crumbs([['practice', t('practice')], [null, name]])}</div>`}
    <section class="${embedded ? 'lesson-quiz' : 'quiz-box'}" aria-labelledby="quiz-heading">
      <div class="quiz-meta"><strong id="quiz-heading">${name}</strong>
        <span>${t(embedded && q.card ? 'cardOf' : 'questionOf', num(run.position + 1), num(run.ids.length))}</span>
        ${run.mode === 'test' ? `<span id="timer" class="timer" role="timer" dir="ltr" aria-label="${t('timeLeft')}"></span>` : ''}</div>
      <progress value="${run.position + 1}" max="${run.ids.length}" aria-label="${t('position')}"></progress>
      ${embedded ? '' : `<div class="quiz-meta"><span class="quiz-type">${q.transfer ? t('transferPractice') : q.card ? t('cardsTitle') : `${t('kindLabels')[q.type]} · ${t('difficulty')[q.difficulty]}`}</span>
      ${!graded ? `<a href="#lesson/${lesson.id}">${prose(lessonTitle(lesson, getLang()))} ↗</a>` : ''}</div>
      `}<${heading} class="quiz-prompt" id="quiz-prompt" tabindex="-1">${prose(q.prompt)}</${heading}>
      ${q.context ? `<div class="example">${germanLine(q.context)}</div>` : ''}
      ${renderInput(run, q, run.answers[q.id], checked || grade === 'shown', checked)}
      <div id="quiz-status" class="sr-only" aria-live="polite"></div>
      ${hintText && !graded ? `<div class="quiz-help" tabindex="-1"><strong>💡 ${t('hint', num(hintCount))}</strong> · ${prose(hintText)}</div>` : ''}
      ${checked || grade === 'shown' ? renderFeedback(q, grade, retry, due) : ''}
      <div class="quiz-controls">
        ${graded ? [
          previous ? button('q-prev', t('back')) : '',
          !last ? button('q-next', t('forward'), 'primary') : '',
          button('finish-test', t('submitTest'), last ? 'primary' : 'quiet')
        ].join('') : [
          !checked && grade !== 'shown' ? button('check', t(q.card ? 'showAnswer' : q.type === 'text' ? 'showModel' : 'check'), 'primary') : '',
          !checked && grade !== 'shown' && hintCount < q.hints.length ? button('hint', t('showHint'), 'quiet') : '',
          previous ? button('q-prev', t('back')) : '',
          retry ? button('retry-example', t('retryExample'), 'primary') : '',
          grade !== 'shown' ? button('q-next', last ? t('showResult') : checked ? t('forward') : t('skipQ'), checked && !retry ? 'primary' : 'secondary') : ''
        ].join('')}
      </div>
      ${graded ? `<div id="test-confirm" class="notice" hidden><p id="test-summary"></p><div class="actions" style="margin-top:8px">${button('confirm-test', t('submitNow'), 'primary')}${button('cancel-finish', t('keepSolving'))}</div></div>` : ''}
    </section>`;
}

// One question as a player screen, the way lessons show it: prompt and
// answer in the card; the check button, and after checking the coloured
// answer sheet with "Weiter", in the bottom bar.
export function playerQuestion(app, run, { onContinue = 'q-next', eyebrow = '' } = {}) {
  const q = question(app, run);
  if (shownQuestion !== q.id) {
    shownQuestion = q.id;
    hintCount = 0;
  }
  const grade = run.grades[q.id];
  const checked = typeof grade === 'boolean';
  const value = run.answers[q.id];
  const hintText = q.hints[hintCount - 1];
  const retry = grade === false && retryQuestion(app.ctx, run, q);
  const body = `<div class="lesson-quiz">${eyebrow}
    <h2 class="quiz-prompt" id="quiz-prompt" tabindex="-1">${prose(q.prompt)}</h2>
    ${q.context ? `<div class="example">${germanLine(q.context)}</div>` : ''}
    ${renderInput(run, q, value, checked || grade === 'shown', checked)}
    <div id="quiz-status" class="sr-only" aria-live="polite"></div>
    ${hintText && grade === undefined ? `<div class="quiz-help" tabindex="-1"><strong>💡 ${t('hint', num(hintCount))}</strong> · ${prose(hintText)}</div>` : ''}</div>`;
  const bar = checked || grade === 'shown' ? answerSheet(q, grade, retry, onContinue)
    : `<div class="action-bar"><div class="action-inner">
      ${hintCount < q.hints.length ? button('hint', t('showHint'), 'quiet') : '<span></span>'}
      ${button('check', t(q.card ? 'showAnswer' : q.type === 'text' ? 'showModel' : 'check'), 'primary', !q.card && !answered(q, value) ? 'disabled data-check' : 'data-check')}
    </div></div>`;
  return { body, bar };
}

function answerSheet(q, grade, retry, onContinue) {
  const solution = model(q);
  const alternates = q.blanks?.flatMap((variants, i) => (variants.length > 1 ? [`${num(i + 1)} · ${variants.map(de).join(' / ')}`] : []));
  const explain = `${alternates?.length ? `<p>${t('alternates')} ${alternates.join(' · ')}</p>` : ''}${q.explain ? `<p>${prose(q.explain)}</p>` : ''}
    ${q.writing ? `<p>${t('productionCriteria')}</p>` : ''}`;
  const more = (open, summary = t('explanation'), extra = '') => (extra + explain).trim()
    ? `<details class="sheet-more" ${open ? 'open' : ''}><summary>${summary}</summary>${extra}${explain}</details>` : '';
  if (grade === 'shown') {
    return `<div class="answer-sheet neutral" id="feedback" tabindex="-1" role="status"><div class="action-inner sheet-inner">
      <div class="sheet-head"><span class="sheet-icon" aria-hidden="true">${icons.sparkle}</span><strong>${t(q.card ? 'cardsAnswer' : 'compare')}</strong></div>
      ${solution ? `<p class="sheet-solution">${answerText(solution)}</p>` : ''}${more(false)}
      <div class="sheet-actions">${button('self-no', t(q.card ? 'cardAgain' : 'selfNo'), 'secondary')}${button('self-yes', t(q.card ? 'cardKnown' : 'selfYes'), 'primary')}</div>
    </div></div>`;
  }
  const ok = grade === true;
  const detail = retry
    ? `${q.hints[0] ? `<p>${prose(q.hints[0])}</p>` : ''}${more(false, t('revealCorrection'), solution ? `<p>${answerText(solution)}</p>` : '')}`
    : `${!ok && solution ? `<p class="sheet-solution">${answerText(solution)}</p>` : ''}${more(!ok)}`;
  return `<div class="answer-sheet ${ok ? 'correct' : 'incorrect'}" id="feedback" tabindex="-1" role="status"><div class="action-inner sheet-inner">
    <div class="sheet-head"><span class="sheet-icon" aria-hidden="true">${ok ? icons.check : icons.close}</span><strong>${t(ok ? 'sheetCorrect' : 'incorrect')}</strong></div>
    ${detail}
    <div class="sheet-actions">${retry ? button('retry-example', t('retryExample'), 'secondary') : ''}${button(onContinue, t('guideNext'), 'primary', 'data-continue')}</div>
  </div></div>`;
}

// Practice runs (review, mistakes, sets, islands) in the player.
function renderPracticePlayer(app, run) {
  const q = question(app, run);
  const type = q.transfer ? t('transferPractice') : q.card ? t('cardsTitle') : t('kindLabels')[q.type];
  const { body, bar } = playerQuestion(app, run, {
    eyebrow: `<p class="slide-eyebrow"><span>${prose(runTitle(app, run))}</span><span>${esc(type)}</span></p>`
  });
  return `<div class="lesson-deck player quiz-player">
    ${playerBar(run.kind === 'write' ? 'schreiben' : 'practice', t('closePractice'), run.position, run.ids.length)}
    <h1 class="sr-only">${prose(runTitle(app, run))}</h1>
    <article class="deck-slide panel" data-quiz-slide>${body}</article>
    ${bar}
  </div>`;
}

// Enables the check button once the question has an answer.
function syncCheck(q, value) {
  const check = document.querySelector('[data-check]');
  if (check && !q.card) check.disabled = !answered(q, value);
}

function renderInput(run, q, value, locked, showGrade) {
  if (q.card) return '';
  const disabled = locked ? 'disabled' : '';
  if (q.type === 'mcq') {
    return `<fieldset class="choices"><legend class="sr-only">${t('chooseOne')}</legend>
      ${permutation(run, q, q.options.length).map(i => {
        const gradeClass = showGrade && i === q.answer ? 'good' : showGrade && i === value ? 'bad' : '';
        return `<label class="option ${gradeClass}"><input type="radio" name="choice" value="${i}" ${value === i ? 'checked' : ''} ${disabled}><span>${answerText(q.options[i])}</span></label>`;
      }).join('')}</fieldset>`;
  }
  if (q.type === 'cloze') {
    return `<div class="cloze de" dir="ltr" lang="de" aria-describedby="quiz-prompt">${q.text.split(/(\{\{\d+\}\})/g).map(part => {
      const match = part.match(/^\{\{(\d+)\}\}$/);
      if (!match) return esc(part);
      const i = Number(match[1]) - 1;
      const state = showGrade ? (blankCorrect(q, value, i) ? 'good' : 'bad') : '';
      return `<input class="blank ${state}" data-blank="${i}" aria-label="${t('blank', num(i + 1))}" value="${esc(value?.[i] ?? '')}" lang="de" autocapitalize="off" autocomplete="off" spellcheck="false" ${disabled}>`;
    }).join('')}</div>`;
  }
  if (q.type === 'order') return `<div id="ordering">${orderMarkup(run, q, value || [], locked)}</div>`;
  const editor = `<label class="answer-label" for="written">${t('writeLabel')}</label>
    <textarea id="written" dir="ltr" lang="de" spellcheck="false" ${q.writing ? 'aria-describedby="written-meter"' : ''} ${disabled}>\n${esc(value ?? '')}</textarea>`;
  return q.writing ? `<div class="writing-editor">${editor}${writingMeter('written', expectedWords({ model: model(q) || '' }), value ?? '')}</div>` : editor;
}

const answerText = value => /\p{Script=Arabic}/u.test(value) || value.includes('`') ? prose(value) : de(value);

function orderMarkup(run, q, value, locked) {
  const token = (i, action) => `<button type="button" class="order-token" data-action="${action}" data-piece="${i}" lang="de" dir="ltr" ${locked ? 'disabled' : ''}>${esc(q.items[i])}</button>`;
  return `<span class="answer-label">${t('orderYours')}</span>
    <div class="order-line answer-order" dir="ltr" aria-label="${t('orderAria')}">${value.map(i => token(i, 'remove-piece')).join('')}</div>
    <span class="answer-label">${t('orderPick')}</span>
    <div class="order-line" dir="ltr" aria-label="${t('piecesAria')}">${permutation(run, q, q.items.length).filter(i => !value.includes(i)).map(i => token(i, 'add-piece')).join('')}</div>`;
}

function renderFeedback(q, grade, retry, due) {
  const alternates = q.blanks?.flatMap((variants, i) => (variants.length > 1 ? [`${num(i + 1)} · ${variants.map(de).join(' / ')}`] : []));
  const solution = model(q);
  const correction = `${solution ? `<p>${answerText(solution)}</p>` : ''}${alternates?.length ? `<p>${t('alternates')} ${alternates.join(' · ')}</p>` : ''}<p>${prose(q.explain)}</p>
    ${q.writing ? `<p>${t('productionCriteria')}</p>` : ''}`;
  const label = q.card ? (grade === true ? 'cardKnown' : grade === false ? 'cardAgain' : 'cardsAnswer')
    : (grade === true ? 'correct' : grade === false ? 'incorrect' : 'compare');
  return `<div class="feedback ${grade === true ? 'correct' : grade === false ? 'incorrect' : ''}" id="feedback" tabindex="-1">
    <strong>${t(label)}</strong>
    ${retry ? `${q.hints[0] ? `<p>${prose(q.hints[0])}</p>` : ''}<details><summary>${t('revealCorrection')}</summary>${correction}</details>` : correction}
    ${due && grade !== 'shown' ? `<p class="muted">${t('dueOn', formatDay(due))}</p>` : ''}
    ${grade === 'shown' ? `<div class="actions" style="margin-top:8px">${button('self-yes', t(q.card ? 'cardKnown' : 'selfYes'), 'primary')}${button('self-no', t(q.card ? 'cardAgain' : 'selfNo'))}</div>` : ''}
    </div>`;
}

const statusOf = grade => (grade === true ? t('statusRight') : grade === false ? t('statusReview') : t('statusNone'));

function renderResults(app, run) {
  const { ctx, state } = app;
  const lang = getLang();
  const { correct, total, counted } = runScore(run);
  const name = runTitle(app, run);
  const summary = run.summary || {};
  const lesson = ctx.lessons.get(run.target);
  const mistakes = pendingErrors(ctx, state, 'all');
  const missed = lesson ? mistakes.some(id => ctx.questions.get(id).lesson === lesson.id) : run.ids.some(id => mistakes.includes(id));
  const upcomingTransfer = state.transfer[lesson?.id]?.due;
  const relatedSet = lesson && [...ctx.practiceSets.values()].find(set =>
    set.lessons.includes(lesson.id) && set.lessons.filter(id => state.completed[id]).length >= 2);
  const moreReview = run.kind === 'daily' && dailyReview(ctx, state, app.day()).ids.some(id => !run.ids.includes(id));
  const assessed = run.ids.filter(id => typeof run.grades[id] === 'boolean');
  const self = assessed.filter(id => ctx.questions.get(id).type === 'text').length;
  const hinted = assessed.filter(id => run.hinted[id]).length;
  const islandId = run.kind === 'lesson' ? ctx.lessons.get(run.target).island : run.kind === 'island' || run.kind === 'exam' ? run.target : null;
  let outcome = '';
  if (run.kind === 'lesson') {
    const count = lessonStars(app.state, run.target);
    outcome = `<div class="run-outcome"><div>${stars(count, 22)}<strong>${t('starsEarned', num(count))}</strong></div><p>${t('runStarsHint')}</p></div>`;
  }
  if (run.kind === 'exam') {
    outcome = summary.passed
      ? `<div class="run-outcome passed"><span class="big" aria-hidden="true">🚩</span><strong>${t('examPassed')}</strong></div>`
      : `<div class="run-outcome failed"><span class="big" aria-hidden="true">🏰</span><strong>${t('examFailed', num(correct), num(passMark(total)))}</strong></div>`;
  }
  const rows = run.ids.map(id => {
    const q = localizeQuestion(ctx.questions.get(id), lang);
    const value = run.answers[id];
    const yours = q.type === 'mcq' ? q.options[value] : q.type === 'order' ? value?.map(i => q.items[i]).join(' ') : q.type === 'cloze' ? value?.filter(Boolean).join(' · ') : value;
    return `<details class="result-row"><summary>${statusOf(run.grades[id])} · ${prose(q.prompt)}</summary>
      ${q.context ? germanLine(q.context) : ''}${q.type === 'cloze' ? `<div class="review-model" lang="de" dir="ltr">${esc(q.text.replace(/\{\{\d+\}\}/g, '___'))}</div>` : ''}
      ${yours ? `<p><strong>${t('yourAnswer')}</strong> · ${answerText(yours)}</p>` : ''}
      ${model(q) ? `<p><strong>${t('solution')}</strong> · ${answerText(model(q))}</p>` : ''}<p>${prose(q.explain)}</p><a href="#lesson/${q.lesson}">${t('openRule')}</a></details>`;
  }).join('');
  return `${crumbs([run.kind === 'write' ? ['schreiben', t('navWriting')] : ['practice', t('practice')], [null, prose(name)]])}
    <section class="quiz-box"><h1 class="quiz-prompt">${t('resultOf', prose(name))}</h1>
      ${run.timedOut ? `<p class="notice">${t('timeUp')}</p>` : ''}
      ${outcome}
    <div class="stats"><div class="stat"><strong>${num(correct)}</strong>${t('statRight')}</div>
      <div class="stat"><strong>${num(counted - correct)}</strong>${t('statNeeds')}</div>
      <div class="stat"><strong>${num(total - counted)}</strong>${t('statNone')}</div></div>
      <p class="muted">${t('answerEvidence', num(counted - self), num(self), num(hinted))}</p>
      ${upcomingTransfer ? `<p class="notice">${t('transferOn', formatDay(upcomingTransfer))}</p>` : ''}
      ${run.xp ? `<p class="xp-line">${t('xpEarned', num(run.xp))}</p>` : ''}
      <div class="actions">
        ${moreReview ? button('restart', t('afterReview'), 'primary') : ''}
        ${missed ? button('run', t(lesson ? 'missedLesson' : 'practiceMistakes'), moreReview ? 'secondary' : 'primary', `data-key="${lesson ? `repair-${lesson.id}` : 'mistakes'}"`) : ''}
        ${run.kind === 'quick' ? button('run', t('practiceMore'), missed ? 'secondary' : 'primary', `data-key="${lesson.id}"`) : ''}
        ${['quick', 'lesson'].includes(run.kind) && relatedSet ? button('run', t('crossPractice'), 'secondary', `data-key="${relatedSet.id}"`) : ''}
        ${!moreReview && run.kind !== 'daily' ? button('restart', t('newRun'), missed || run.kind === 'quick' ? 'secondary' : 'primary') : ''}
        ${islandId ? link(`island/${islandId}`, t('backToIsland')) : ''}${link('home', t('home'))}${link('progress', t('progressLog'))}</div>
      <div class="section-heading"><h2>${t('answersTitle')}</h2></div>${rows}
    </section>`;
}

function addXp(run, notes) {
  run.xp = (run.xp || 0) + xpOf(notes);
}

// Practice run reached its end.
export function finishPractice(app, run) {
  run.finished = true;
  if (run.kind === 'lesson' || run.kind === 'lesson-practice') {
    const coreIds = run.ids.filter(id => id !== `apply-${run.target}` && !run.retryIds?.includes(id));
    const correct = coreIds.filter(id => run.grades[id] === true).length;
    const total = coreIds.length;
    addXp(run, app.apply([{ kind: 'lessonRun', lesson: run.target, correct, total }]));
  } else save(app);
}

// Timed test or exam submitted (or the time ran out).
function submit(app, run) {
  if (run.finished) return;
  clearInterval(timer);
  run.timedOut = run.mode === 'test' && Date.now() >= run.deadline;
  const events = [];
  for (const id of run.ids) {
    const q = app.ctx.questions.get(id);
    if (!answered(q, run.answers[id])) continue;
    const grade = isCorrect(localizeQuestion(q, getLang()), run.answers[id]);
    run.grades[id] = grade;
    events.push({ kind: 'answer', q, correct: grade, input: run.answers[id], lang: getLang() });
  }
  const { correct, total } = runScore(run);
  if (run.mode === 'exam') {
    events.push({ kind: 'exam', island: run.target, correct, total });
    run.summary = { passed: correct >= passMark(total) };
  } else events.push({ kind: 'test', correct, total });
  run.finished = true;
  addXp(run, app.apply(events));
}

function startClock(app, run) {
  clearInterval(timer);
  const display = document.querySelector('#timer');
  if (!display) return;
  const tick = () => {
    const seconds = Math.max(0, Math.ceil((run.deadline - Date.now()) / 1000));
    display.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    display.classList.toggle('soon', seconds < 60);
    if (!seconds) {
      submit(app, run);
      app.rerender({ keepScroll: false });
    }
  };
  timer = setInterval(tick, 500);
  tick();
}

export function mount(app, root, route) {
  const editor = root.querySelector('.writing-editor #written');
  if (editor) updateWritingMeter(editor);
  const run = app.state.runs[route.key];
  if (run && !run.finished && run.mode === 'test') startClock(app, run);
  return () => clearInterval(timer);
}

function moveQuestion(app, run, delta) {
  const position = run.position + delta;
  if (position < 0) return;
  if (position >= run.ids.length) {
    if (run.mode === 'practice') {
      finishPractice(app, run);
      app.rerender({ keepScroll: false });
      (document.querySelector('#phase-result') || document.querySelector('#main')).focus({ preventScroll: !isGuidedRun(run) });
    }
    return;
  }
  run.position = position;
  hintCount = 0;
  save(app);
  app.rerender({ keepScroll: false });
  document.querySelector('#quiz-prompt')?.focus({ preventScroll: !isGuidedRun(run) });
}

function changeAnswer(app, run, q, value) {
  if (run.grades[q.id] !== undefined) return;
  run.answers[q.id] = value;
  save(app);
}

const currentKey = ({ route, state }) => route.view === 'lesson'
  ? lessonRunKey(route.key, state.lessonSlides[route.key]) : route.key;

const active = app => {
  const run = app.state.runs[currentKey(app)];
  return run && !run.finished ? run : null;
};

function grade(app, run, q, correct) {
  run.grades[q.id] = correct;
  const raw = app.ctx.questions.get(q.id);
  addXp(run, app.apply([{ kind: 'answer', q: raw, correct, input: run.answers[q.id], lang: getLang(),
    hinted: Boolean(run.hinted[q.id]), review: ['review', 'daily'].includes(run.kind) }]));
  if (run.kind === 'lesson-cards' && app.route.view === 'lesson') return moveQuestion(app, run, 1);
  app.rerender();
  document.querySelector('#feedback')?.focus({ preventScroll: false });
}

export const actions = {
  restart(app) {
    const key = currentKey(app);
    app.store.update(state => {
      const run = newRun(app.ctx, state, key, { day: app.day() });
      if (run) state.runs[key] = run;
      else delete state.runs[key];
    });
    hintCount = 0;
    app.rerender({ keepScroll: false });
    if (app.route.view === 'lesson') document.querySelector('#quiz-prompt')?.focus();
  },
  'q-prev': app => { const run = active(app); if (run) moveQuestion(app, run, -1); },
  'q-next': app => { const run = active(app); if (run) moveQuestion(app, run, 1); },
  'retry-example'(app) {
    const run = active(app);
    if (!run) return;
    const q = question(app, run);
    const id = run.grades[q.id] === false && retryQuestion(app.ctx, run, q);
    if (!id) return;
    (run.retryIds ||= []).push(id);
    run.ids.splice(run.position + 1, 0, id);
    moveQuestion(app, run, 1);
  },
  hint(app) {
    const run = active(app);
    if (!run) return;
    hintCount++;
    run.hinted[run.ids[run.position]] = true;
    save(app);
    app.rerender();
    document.querySelector('.quiz-help')?.focus({ preventScroll: true });
  },
  'add-piece': (app, target) => movePiece(app, target, true),
  'remove-piece': (app, target) => movePiece(app, target, false),
  'finish-test'(app) {
    const run = active(app);
    if (!run) return;
    const remaining = run.ids.filter(id => !answered(app.ctx.questions.get(id), run.answers[id])).length;
    document.querySelector('#test-summary').textContent = remaining ? t('unanswered', num(remaining)) : t('allAnswered');
    const confirmation = document.querySelector('#test-confirm');
    confirmation.hidden = false;
    confirmation.querySelector('button').focus();
  },
  'cancel-finish'() {
    document.querySelector('#test-confirm').hidden = true;
    document.querySelector('[data-action="finish-test"]').focus();
  },
  'confirm-test'(app) {
    const run = active(app);
    if (!run) return;
    submit(app, run);
    app.rerender({ keepScroll: false });
    document.querySelector('#main').focus({ preventScroll: true });
  },
  check(app) {
    const run = active(app);
    if (!run) return;
    const q = question(app, run);
    const answer = run.answers[q.id];
    if (!q.card && !answered(q, answer)) {
      const status = document.querySelector('#quiz-status');
      status.className = 'notice';
      status.textContent = t('finishFirst');
      return;
    }
    if (q.type === 'text') {
      run.grades[q.id] = 'shown';
      save(app);
      app.rerender();
      document.querySelector('#feedback')?.focus();
      return;
    }
    grade(app, run, q, isCorrect(q, answer));
  },
  'self-yes'(app) { const run = active(app); if (run) grade(app, run, question(app, run), true); },
  'self-no'(app) { const run = active(app); if (run) grade(app, run, question(app, run), false); }
};

function movePiece(app, target, add) {
  const run = active(app);
  if (!run) return;
  const q = question(app, run);
  const piece = Number(target.dataset.piece);
  const old = run.answers[q.id] || [];
  const value = add ? [...old, piece] : old.filter(i => i !== piece);
  changeAnswer(app, run, q, value);
  syncCheck(q, value);
  const ordering = document.querySelector('#ordering');
  ordering.innerHTML = orderMarkup(run, q, value, false);
  ordering.querySelector(`button[data-piece="${piece}"]`)?.focus({ preventScroll: true });
}

export function onInput(app, event) {
  const run = active(app);
  if (!run) return;
  const q = question(app, run);
  const target = event.target;
  if (target.name === 'choice') changeAnswer(app, run, q, Number(target.value));
  else if (target.id === 'written') {
    changeAnswer(app, run, q, target.value);
    if (q.writing) updateWritingMeter(target);
  }
  else if ('blank' in target.dataset) {
    const values = [...(run.answers[q.id] || [])];
    values[Number(target.dataset.blank)] = target.value;
    changeAnswer(app, run, q, values);
  }
  syncCheck(q, run.answers[q.id]);
  const status = document.querySelector('#quiz-status');
  if (status) {
    status.className = 'sr-only';
    status.textContent = '';
  }
}

export function onKey(app, event) {
  if (event.key !== 'Enter' || event.target.tagName !== 'INPUT' || !event.target.classList.contains('blank')) return;
  const check = document.querySelector('[data-action="check"]');
  if (check) {
    event.preventDefault();
    check.click();
  }
}
