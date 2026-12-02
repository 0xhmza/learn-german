import { getLang, num, t } from '../i18n/index.js';
import { trainingLabel as g, trainingText } from '../i18n/training.js';
import { crumbs, button, link, de, esc, levelChip, meter, stars } from '../components/html.js';
import { bolt, flame, icons } from '../components/icons.js';
import { currentLevel } from '../engine/areas.js';
import { award } from '../engine/gamification.js';
import { pair, rememberMistake } from '../engine/mistakes.js';
import { GYM_LEVELS, TASKS, TENSES, DIFFICULTIES, ROUND_LENGTHS, gymConfig, gymQuestion, makeGymRound, gymCorrect } from '../engine/verb-gym.js';

export const title = () => g('gym');
const path = 'grammatik/verben-gym';

export function gymCard(app) {
  if (!app.ctx.verbs.size) return '';
  const round = app.state.gym.round;
  const inProgress = round && round.position < round.steps.length;
  const destination = round && !inProgress ? path + '/einstellungen' : path;
  return `<section class="training-banner gym-banner panel">
    <span class="training-mark" aria-hidden="true">${bolt}</span><div><h2>${g('gym')}</h2>
    <p>${levelChip('B1')} ${levelChip('B2')} · ${g('verbs', num(app.ctx.verbs.size))}</p></div>
    ${link(destination, `${g(inProgress ? 'gymResume' : 'gymSetup')} ${icons.arrow}`, 'primary')}
  </section>`;
}

function option(name, value, label, checked, unavailable = false) {
  return `<label class="training-option"${unavailable ? ' hidden' : ''}>
    <input type="${['tenses', 'tasks'].includes(name) ? 'checkbox' : 'radio'}" name="${name}" value="${value}" ${checked ? 'checked' : ''} ${unavailable ? 'disabled' : ''}>
    <span>${label}</span></label>`;
}

function setup(app) {
  const config = app.state.gym.config ?? gymConfig(undefined, currentLevel(app.state));
  const { level, difficulty, length, tasks, tenses } = config;
  return `<section class="training-banner gym-banner panel"><span class="training-mark" aria-hidden="true">${bolt}</span><div>
      <h1>${g('gym')}</h1><p>${g('gymIntro')}</p></div></section>
    <form class="panel training-config" data-gym-setup>
      <fieldset><legend>${g('levelFilter')}</legend><div class="training-options">
        ${GYM_LEVELS.map(code => option('level', code, `${de(code)} · ${g('verbs', num([...app.ctx.verbs.values()].filter(verb => verb.level === code).length))}`, code === level)).join('')}
      </div></fieldset>
      <fieldset><legend>${g('difficulty')}</legend><div class="training-options">
        ${DIFFICULTIES.map(key => option('difficulty', key, g(key), key === difficulty)).join('')}
      </div><p class="muted">${g('difficultyHelp')}</p></fieldset>
      <fieldset><legend>${g('tasks')}</legend><div class="training-options">
        ${TASKS.map(key => option('tasks', key, g(key), tasks.includes(key))).join('')}
      </div></fieldset>
      <fieldset data-gym-tenses ${tasks.some(task => task !== 'meaning') ? '' : 'hidden'}><legend>${g('tenses')}</legend><div class="training-options">
        ${TENSES.B2.map(key => option('tenses', key, g(key), tenses.includes(key), !TENSES[level].includes(key))).join('')}
      </div></fieldset>
      <fieldset><legend>${g('length')}</legend><div class="training-options">
        ${ROUND_LENGTHS.map(count => option('length', count, num(count), count === length)).join('')}
      </div></fieldset>
      <p class="training-status" role="status"></p><div class="actions"><button type="submit" class="btn primary">${g(app.state.gym.round ? 'newRound' : 'gymStart')} ${icons.arrow}</button>
      ${app.state.gym.round && app.state.gym.round.position < app.state.gym.round.steps.length ? link(path, g('gymResume')) : ''}
      ${app.state.gym.best ? `<span class="training-combo">${icons.trophy} ${g('best')} · ${num(app.state.gym.best)}</span>` : ''}</div>
    </form>`;
}

export function answerFields(item) {
  const lang = getLang();
  if (item.choices) return `<div class="training-answers">${item.choices.map((choice, i) =>
    `<label class="training-option"><input type="radio" name="choice" value="${i}" required><span dir="auto">${esc(choice[lang])}</span></label>`).join('')}</div>`;
  if (item.parts) return `<div class="training-sentence" lang="de" dir="ltr">${item.parts.map((part, i) => esc(part) + (i < item.solutions.length
    ? `<input type="text" name="answer" aria-label="${esc(g('blankField', num(i + 1)))}" maxlength="160" autocomplete="off" spellcheck="false" required>` : '')).join('')}</div>`;
  return `<label class="training-field">${g('answerField')}<input type="text" name="answer" dir="auto" maxlength="600" autocomplete="off" required></label>`;
}

export function answersFrom(form, item) {
  const data = new FormData(form);
  return item.choices ? [item.choices[Number(data.get('choice'))][getLang()]] : data.getAll('answer').map(value => value.trim());
}

function stats(round) {
  return `<div class="training-score">
    <span>${flame} ${g('combo')} · <strong>${num(round.combo)}</strong></span>
    <span>${bolt} <strong>${num(round.xp)} XP</strong></span></div>`;
}

function tip(question, step) {
  if (question.task === 'meaning') return '';
  if (step.subordinate) return 'endTip';
  if (!['praesens', 'praeteritum'].includes(question.tense)) return 'compoundTip';
  return question.verb.prefix ? 'prefixTip' : '';
}

function exercise(app, round) {
  const step = round.steps[round.position];
  const question = gymQuestion(app.ctx.verbs, step);
  const result = round.results[round.position];
  const lang = getLang();
  const progress = t('guidePosition', num(round.position + 1), num(round.steps.length));
  const hint = tip(question, step);
  const fields = question.task === 'forms' ? { ...question, parts: ['', ''] } : question;
  return `<section class="panel training-round" aria-labelledby="gym-heading">
    <header class="training-round-top"><div>${levelChip(round.config.level)} <strong>${g(question.task)}</strong></div>${stats(round)}</header>
    <div class="training-progress">${meter(round.position + Number(Boolean(result)), round.steps.length, progress)}<span>${progress}</span></div>
    <h1 id="gym-heading" tabindex="-1">${de(question.verb.id)}</h1>
    <p id="gym-instruction">${g(question.task + 'Prompt')}</p>
    ${question.tense ? `<p class="gym-cue" id="gym-cue"><strong>${g(question.tense)}</strong><span aria-hidden="true">·</span>${de(question.subject)}</p>` : ''}
    ${!result ? `<form data-gym-answer aria-describedby="gym-instruction${question.tense ? ' gym-cue' : ''}">
      ${answerFields(fields)}
      ${hint && round.config.difficulty === 'starter' ? `<p class="muted">${g(hint)}</p>` : ''}
      <p class="training-status" role="status"></p>
      <div class="actions"><button type="submit" class="btn primary">${t('check')}</button>
      ${link(path + '/einstellungen', g('gymSetup'), 'quiet')}</div></form>`
    : `<div class="feedback ${result.correct ? 'correct' : 'incorrect'}" id="training-feedback" role="status" tabindex="-1">
      <strong>${t(result.correct ? 'correct' : 'incorrect')}</strong>
      <p>${question.task === 'meaning' && lang === 'ar' ? esc(question.answer.ar) : de(question.answer[lang])}</p>
      ${result.correct ? '' : `<p>${t('yourAnswer')} · <bdi dir="auto">${esc(result.actual)}</bdi></p>`}
      ${hint ? `<p>${g(hint)}</p>` : ''}</div>
      <div class="actions">${button('gym-advance', round.position + 1 === round.steps.length ? g('gymEnd') : t('forward'), 'primary')}${link(path + '/einstellungen', g('gymSetup'), 'quiet')}</div>`}
  </section>`;
}

function results(round) {
  const correct = round.results.filter(item => item.correct).length;
  const earned = correct === round.steps.length ? 3 : correct / round.steps.length >= 0.7 ? 2 : 1;
  return `<section class="panel training-round training-finish">
    <span class="training-mark" aria-hidden="true">${icons.trophy}</span><h1 id="gym-heading" tabindex="-1">${g('roundDone')}</h1>
    ${correct ? stars(earned, 24) : ''}
    <p>${g('score')} · <strong>${num(correct)} / ${num(round.steps.length)}</strong> · ${g('best')} <strong>${num(round.best)}</strong> · <strong>${num(round.xp)} XP</strong></p>
    <div class="actions">${link(path + '/einstellungen', g('newRound'), 'primary')}${link('fehler', g('mistakes'))}</div></section>`;
}

export function render(app, route = app.route) {
  const round = app.state.gym.round;
  return `<div class="training-page">${crumbs([['grammatik', t('courseGrammar')], [null, title()]])}
    ${!round || route.key ? setup(app) : round.position < round.steps.length ? exercise(app, round) : results(round)}</div>`;
}

function commit(app, values) {
  const round = app.state.gym.round;
  if (!round || round.results[round.position]) return;
  const step = round.steps[round.position];
  const question = gymQuestion(app.ctx.verbs, step);
  const day = app.day();
  const correct = gymCorrect(question, values, getLang());
  const actual = values.join(' · ');
  const topic = question.tense || question.task;
  const hint = tip(question, step);
  const notes = app.store.update(state => {
    round.results.push({ correct, actual });
    round.combo = correct ? round.combo + 1 : 0;
    round.best = Math.max(round.best, round.combo);
    state.gym.best = Math.max(state.gym.best, round.best);
    rememberMistake(state, day, {
      source: 'gym', id: question.key, topic, level: question.verb.level,
      title: trainingText(topic), prompt: pair(question.verb.id), answer: question.answer, actual,
      choices: question.choices, parts: question.parts, solutions: question.solutions,
      explain: hint ? trainingText(hint) : undefined, href: path
    }, correct);
    if (!correct) return [];
    if (state.gym.earned.day !== day) state.gym.earned = { day, ids: [] };
    if (state.gym.earned.ids.includes(question.key)) return [];
    state.gym.earned.ids.push(question.key);
    const xp = DIFFICULTIES.indexOf(round.config.difficulty) + 2 + Number(round.combo % 3 === 0);
    round.xp += xp;
    return award(app.ctx, state, { kind: 'gym', xp }, day);
  });
  app.toast(notes.filter(note => note.type !== 'xp'));
  app.rerender();
  document.querySelector('#training-feedback')?.focus();
}

function start(app, form) {
  const data = new FormData(form);
  const tasks = data.getAll('tasks');
  const tenses = data.getAll('tenses');
  if (!tasks.length || (tasks.some(task => task !== 'meaning') && !tenses.length)) {
    form.querySelector('[role="status"]').textContent = g('choose');
    return;
  }
  const config = gymConfig({ level: data.get('level'), difficulty: data.get('difficulty'), tasks, tenses, length: Number(data.get('length')) });
  const round = makeGymRound(app.ctx.verbs, config);
  if (!round.steps.length) return;
  app.store.update(state => { state.gym.config = config; state.gym.round = round; });
  if (app.route.key) app.navigate(path);
  else redraw(app, '#gym-heading');
}

function redraw(app, selector) {
  app.rerender({ keepScroll: false });
  document.querySelector(selector)?.focus();
}

export const actions = {
  'gym-advance'(app) {
    app.store.update(state => { if (state.gym.round.results[state.gym.round.position]) state.gym.round.position++; });
    redraw(app, '#gym-heading');
  }
};

export function mount(app, root) {
  const setup = root.querySelector('[data-gym-setup]');
  setup?.addEventListener('change', () => {
    const data = new FormData(setup);
    const future = setup.querySelector('[value="futur2"]');
    future.disabled = data.get('level') === 'B1';
    future.closest('label').hidden = future.disabled;
    setup.querySelector('[data-gym-tenses]').hidden = !data.getAll('tasks').some(task => task !== 'meaning');
    setup.querySelector('[role="status"]').textContent = '';
  });
  setup?.addEventListener('submit', event => { event.preventDefault(); start(app, setup); });
  const form = root.querySelector('[data-gym-answer]');
  form?.addEventListener('submit', event => {
    event.preventDefault();
    const round = app.state.gym.round;
    const question = gymQuestion(app.ctx.verbs, round.steps[round.position]);
    const values = answersFrom(form, question);
    if (values.every(Boolean)) commit(app, values);
    else form.querySelector('[role="status"]').textContent = t('finishFirst');
  });
}
