// The games section, the same on every level: articles, plural and feminine
// forms, prepositions, comparatives, opposites and the Verben-Gym.
import { getLang, num, t } from '../i18n/index.js';
import { trainingLabel as g, trainingText } from '../i18n/training.js';
import { crumbs, button, link, de, ar, esc, prose, levelChip, meter, stars } from '../components/html.js';
import { bolt, flame, icons } from '../components/icons.js';
import { currentLevel } from '../engine/areas.js';
import { award } from '../engine/gamification.js';
import { pair, rememberMistake } from '../engine/mistakes.js';
import { FLASH_LEVELS } from '../engine/flashcards.js';
import { GAMES, GAME_MODES, GAME_LENGTHS, gameConfig, gamePool, gameQuestion, makeGameRound, gameCorrect } from '../engine/games.js';
import { gymCard } from './verb-gym.js';

const MARKS = { artikel: 'der', plural: '+e', feminin: '-in', praeposition: 'auf', komparativ: '-er', gegenteil: '↔' };
const home = 'spiele';
const path = game => `${home}/${game}`;

export const title = (app, route) => route?.key ? g(route.key) : g('games');

const configOf = app => app.state.games.config ?? gameConfig(undefined, currentLevel(app.state));

function gameCard(app, game) {
  const { level } = configOf(app);
  const round = app.state.games.round;
  const open = round?.game === game && round.position < round.steps.length;
  const best = app.state.games.best[game];
  return `<section class="training-banner game-banner panel">
    <span class="training-mark game-mark" aria-hidden="true" lang="de" dir="ltr">${MARKS[game]}</span><div><h2>${g(game)}</h2>
    <p>${g(game + 'Intro')}</p>
    <p class="muted">${g('gameWords', num(gamePool(app.ctx.games, game, level).length))} · ${g('upTo')} ${levelChip(level)}${best ? ` · ${icons.trophy} ${g('best')} ${num(best)}` : ''}</p></div>
    ${link(open ? path(game) : `${path(game)}/einstellungen`, `${g(open ? 'gymResume' : 'gymStart')} ${icons.arrow}`, 'primary')}
  </section>`;
}

function hub(app) {
  return `<section class="page-head"><h1>${g('games')}</h1><p>${g('gamesIntro')}</p></section>
    <div class="game-list">${GAMES.map(game => gameCard(app, game)).join('')}${gymCard(app)}</div>`;
}

function option(name, value, label, checked) {
  return `<label class="training-option"><input type="radio" name="${name}" value="${value}" ${checked ? 'checked' : ''}><span>${label}</span></label>`;
}

function setup(app, game) {
  const { level, mode, length } = configOf(app);
  const round = app.state.games.round;
  const open = round?.game === game && round.position < round.steps.length;
  return `<section class="training-banner game-banner panel"><span class="training-mark game-mark" aria-hidden="true" lang="de" dir="ltr">${MARKS[game]}</span><div>
      <h1>${g(game)}</h1><p>${g(game + 'Intro')}</p></div></section>
    <form class="panel training-config" data-game-setup>
      <fieldset><legend>${g('upTo')}</legend><div class="training-options">
        ${FLASH_LEVELS.map(code => option('level', code, `${de(code)} · ${g('gameWords', num(gamePool(app.ctx.games, game, code).length))}`, code === level)).join('')}
      </div></fieldset>
      ${game === 'artikel' ? '' : `<fieldset><legend>${g('answerMode')}</legend><div class="training-options">
        ${GAME_MODES.map(key => option('mode', key, g(key), key === mode)).join('')}
      </div><p class="muted">${g('typeHelp')}</p></fieldset>`}
      <fieldset><legend>${g('roundWords')}</legend><div class="training-options">
        ${GAME_LENGTHS.map(count => option('length', count, num(count), count === length)).join('')}
      </div></fieldset>
      <div class="actions"><button type="submit" class="btn primary">${g(open ? 'newRound' : 'gymStart')} ${icons.arrow}</button>
      ${open ? link(path(game), g('gymResume')) : ''}${link(home, g('allGames'), 'quiet')}</div>
    </form>`;
}

// The rule behind an answer, in both languages for the mistake log.
function ruleText(question) {
  if (question.game !== 'artikel') return trainingText(question.rule);
  if (!question.rule) return trainingText('articleNoRule');
  const text = trainingText('articleRule');
  return { de: text.de(question.rule.ending, question.rule.article), ar: text.ar(question.rule.ending, question.rule.article) };
}

function stats(round) {
  return `<div class="training-score">
    <span>${flame} ${g('combo')} · <strong>${num(round.combo)}</strong></span>
    <span>${bolt} <strong>${num(round.xp)} XP</strong></span></div>`;
}

function answerFields(question, mode) {
  if (mode === 'type') {
    return `<label class="training-field">${g('answerField')}<input type="text" name="answer" lang="de" dir="ltr" maxlength="80" autocomplete="off" autocapitalize="off" spellcheck="false" required></label>`;
  }
  return `<div class="training-answers game-answers">${question.choices.map(choice =>
    `<label class="training-option"><input type="radio" name="answer" value="${esc(choice)}" required><span lang="de" dir="ltr">${esc(choice)}</span></label>`).join('')}</div>`;
}

function exercise(app, round) {
  const question = gameQuestion(app.ctx.games, round.game, round.steps[round.position]);
  const result = round.results[round.position];
  const progress = t('guidePosition', num(round.position + 1), num(round.steps.length));
  const lang = getLang();
  return `<section class="panel training-round" aria-labelledby="game-heading">
    <header class="training-round-top"><div>${levelChip(question.level)} <strong>${g(round.game)}</strong></div>${stats(round)}</header>
    <div class="training-progress">${meter(round.position + Number(Boolean(result)), round.steps.length, progress)}<span>${progress}</span></div>
    <h1 id="game-heading" tabindex="-1">${de(question.prompt)}</h1>
    <p class="muted">${ar(question.item.ar)}</p>
    <p id="game-instruction">${g(round.game + 'Prompt')}</p>
    ${!result ? `<form data-game-answer aria-describedby="game-instruction">
      ${answerFields(question, round.config.mode)}
      <p class="training-status" role="status"></p>
      <div class="actions"><button type="submit" class="btn primary">${t('check')}</button>
      ${link(`${path(round.game)}/einstellungen`, g('gameSetup'), 'quiet')}</div></form>`
    : `<div class="feedback ${result.correct ? 'correct' : 'incorrect'}" id="training-feedback" role="status" tabindex="-1">
      <strong>${t(result.correct ? 'correct' : 'incorrect')}</strong>
      <p>${de(round.game === 'artikel' ? `${question.answer} ${question.prompt}` : question.answer)}</p>
      ${result.correct ? '' : `<p>${t('yourAnswer')} · <bdi dir="auto">${esc(result.actual)}</bdi></p>`}
      <p>${prose(ruleText(question)[lang])}</p></div>
      <div class="actions">${button('game-advance', round.position + 1 === round.steps.length ? g('gymEnd') : t('forward'), 'primary')}${link(`${path(round.game)}/einstellungen`, g('gameSetup'), 'quiet')}</div>`}
  </section>`;
}

function results(round) {
  const correct = round.results.filter(item => item.correct).length;
  const earned = correct === round.steps.length ? 3 : correct / round.steps.length >= 0.7 ? 2 : 1;
  return `<section class="panel training-round training-finish">
    <span class="training-mark" aria-hidden="true">${icons.trophy}</span><h1 id="game-heading" tabindex="-1">${g('roundDone')}</h1>
    ${correct ? stars(earned, 24) : ''}
    <p>${g('score')} · <strong>${num(correct)} / ${num(round.steps.length)}</strong> · ${g('best')} <strong>${num(round.best)}</strong> · <strong>${num(round.xp)} XP</strong></p>
    <div class="actions">${link(`${path(round.game)}/einstellungen`, g('newRound'), 'primary')}${link(home, g('allGames'))}${link('fehler', g('mistakes'))}</div></section>`;
}

export function render(app, route = app.route) {
  const game = route.key;
  const round = app.state.games.round;
  const mine = round?.game === game ? round : null;
  const body = !game ? hub(app) : !mine || route.setup ? setup(app, game) : mine.position < mine.steps.length ? exercise(app, mine) : results(mine);
  return `<div class="training-page">${crumbs(game ? [[home, g('games')], [null, g(game)]] : [['home', t('tabHome')], [null, g('games')]])}${body}</div>`;
}

function commit(app, value) {
  const round = app.state.games.round;
  if (!round || round.results[round.position]) return;
  const question = gameQuestion(app.ctx.games, round.game, round.steps[round.position]);
  const day = app.day();
  const correct = gameCorrect(question, value);
  const notes = app.store.update(state => {
    round.results.push({ correct, actual: value });
    round.combo = correct ? round.combo + 1 : 0;
    round.best = Math.max(round.best, round.combo);
    state.games.best[round.game] = Math.max(state.games.best[round.game] ?? 0, round.best);
    rememberMistake(state, day, {
      source: 'games', id: question.key, topic: round.game, level: question.level, title: trainingText(round.game),
      prompt: pair(question.prompt), answer: pair(question.answer), actual: value,
      choices: round.config.mode === 'choice' ? question.choices.map(choice => pair(choice)) : undefined,
      explain: ruleText(question), href: path(round.game)
    }, correct);
    if (!correct) return [];
    if (state.games.earned.day !== day) state.games.earned = { day, ids: [] };
    if (state.games.earned.ids.includes(question.key)) return [];
    state.games.earned.ids.push(question.key);
    const xp = (round.config.mode === 'type' ? 3 : 2) + Number(round.combo % 5 === 0);
    round.xp += xp;
    return award(app.ctx, state, { kind: 'game', xp }, day);
  });
  app.toast(notes.filter(note => note.type !== 'xp'));
  app.rerender();
  document.querySelector('#training-feedback')?.focus();
}

function redraw(app) {
  app.rerender({ keepScroll: false });
  document.querySelector('#game-heading')?.focus();
}

export const actions = {
  'game-advance'(app) {
    app.store.update(state => { if (state.games.round.results[state.games.round.position]) state.games.round.position++; });
    redraw(app);
  }
};

export function mount(app, root, route) {
  const form = root.querySelector('[data-game-setup]');
  form?.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    const config = gameConfig({ level: data.get('level'), mode: data.get('mode') ?? configOf(app).mode, length: Number(data.get('length')) });
    const round = makeGameRound(app.ctx.games, route.key, config);
    if (!round.steps.length) return;
    app.store.update(state => { state.games.config = config; state.games.round = round; });
    if (route.setup) app.navigate(path(route.key));
    else redraw(app);
  });
  const answer = root.querySelector('[data-game-answer]');
  answer?.addEventListener('submit', event => {
    event.preventDefault();
    const value = String(new FormData(answer).get('answer') ?? '').trim();
    if (value) commit(app, value);
    else answer.querySelector('[role="status"]').textContent = t('finishFirst');
  });
}
