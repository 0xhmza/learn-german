import test from 'node:test';
import assert from 'node:assert/strict';
import { context, freshState, raw, seeded } from './support/context.js';
import { GAMES, gameConfig, gamePool, gameQuestion, makeGameRound, gameCorrect, gamesState, pluralRule, feminineRule, umlaut } from '../src/js/engine/games.js';
import { exportBackup, importBackup } from '../src/js/engine/migrate.js';
import { parse } from '../src/js/router.js';

const day = '2026-12-17';

test('the games draw nouns from the flashcards and person nouns from games.json', () => {
  const { games } = context();
  assert.ok(games.nouns.size >= 200);
  assert.ok(gamePool(games, 'plural', 'C1').length >= 180);
  assert.equal(games.persons.size, raw.games.feminine.length);
  for (const [male, female, ar, level] of raw.games.feminine) {
    assert.match(male, /^der \S+$/);
    assert.match(female, /^die \S+$/);
    assert.match(ar, /\p{Script=Arabic}/u);
    assert.ok(['A1', 'A2', 'B1', 'B2', 'C1'].includes(level), male);
  }
  // Lower levels are part of higher ones.
  assert.ok(gamePool(games, 'artikel', 'A1').length < gamePool(games, 'artikel', 'B1').length);
});

test('every question has one right choice and stable distractors', () => {
  const { games } = context();
  for (const game of GAMES) {
    for (const item of gamePool(games, game, 'C1')) {
      const question = gameQuestion(games, game, item.id);
      assert.equal(new Set(question.choices).size, question.choices.length, question.key);
      assert.equal(question.choices.filter(choice => choice === question.answer).length, 1, question.key);
      assert.ok(question.choices.length >= 3, question.key);
      assert.deepEqual(gameQuestion(games, game, item.id).choices, question.choices);
      assert.ok(gameCorrect(question, question.answer), question.key);
    }
  }
});

test('plural and feminine patterns are named', () => {
  assert.equal(umlaut('Haus'), 'Häus');
  assert.equal(umlaut('Mutter'), 'Mütter');
  assert.equal(umlaut('Arzt'), 'Ärzt');
  assert.equal(umlaut('Baum'), 'Bäum');
  assert.equal(umlaut('Wohnung'), 'Wohnung');
  assert.equal(umlaut('Freund'), 'Freund');
  assert.equal(pluralRule('Tisch', 'Tische'), 'pluralE');
  assert.equal(pluralRule('Haus', 'Häuser'), 'pluralEr');
  assert.equal(pluralRule('Lehrer', 'Lehrer'), 'pluralSame');
  assert.equal(pluralRule('Mutter', 'Mütter'), 'pluralUmlaut');
  assert.equal(pluralRule('Auto', 'Autos'), 'pluralS');
  assert.equal(pluralRule('Museum', 'Museen'), 'pluralOther');
  assert.equal(feminineRule('der Lehrer', 'die Lehrerin'), 'femIn');
  assert.equal(feminineRule('der Kollege', 'die Kollegin'), 'femDropE');
  assert.equal(feminineRule('der Arzt', 'die Ärztin'), 'femUmlaut');
  assert.equal(feminineRule('der Deutsche', 'die Deutsche'), 'femAdjective');
  assert.equal(feminineRule('der Kaufmann', 'die Kauffrau'), 'femOther');
});

test('the preposition, comparative and opposite games ask from their lists', () => {
  const { games } = context();
  for (const [game, list] of [['praeposition', 'prepositions'], ['komparativ', 'comparative'], ['gegenteil', 'opposites']]) {
    assert.equal(gamePool(games, game, 'C1').length, raw.games[list].length, `${game}: no duplicate ids`);
    assert.ok(gamePool(games, game, 'B2').length >= 20, game);
  }
  const wait = gameQuestion(games, 'praeposition', 'warten');
  assert.equal(wait.answer, 'auf + Akkusativ');
  assert.ok(gameCorrect(wait, 'auf'));
  assert.equal(gameQuestion(games, 'komparativ', 'alt').rule, 'compUmlaut');
  assert.equal(gameQuestion(games, 'komparativ', 'teuer').rule, 'compDropE');
  assert.ok(gameCorrect(gameQuestion(games, 'gegenteil', 'der-vorteil'), 'Nachteil'));
});

test('typed answers count with or without the article, but umlauts must be right', () => {
  const { games } = context();
  const doctor = gameQuestion(games, 'feminin', 'arzt');
  assert.ok(gameCorrect(doctor, 'Ärztin'));
  assert.ok(gameCorrect(doctor, ' die  Ärztin '));
  assert.ok(!gameCorrect(doctor, 'Arztin'));
  const article = gameQuestion(games, 'artikel', [...games.nouns.keys()][0]);
  assert.ok(gameCorrect(article, article.answer.toUpperCase()));
});

test('a round follows the setup and survives a backup', () => {
  const ctx = context();
  const { games } = ctx;
  const config = gameConfig({ level: 'A2', mode: 'type', length: 20 });
  const round = makeGameRound(games, 'artikel', config, seeded(5));
  assert.equal(round.steps.length, 20);
  assert.equal(round.config.mode, 'choice', 'articles are always chosen');
  assert.ok(round.steps.every(id => ['A1', 'A2'].includes(games.nouns.get(id).level)));
  const state = freshState(ctx, day);
  state.games.round = makeGameRound(games, 'plural', config, seeded(9));
  state.games.round.results.push({ correct: true, actual: 'die Tische' });
  state.games.best.plural = 4;
  const restored = importBackup(exportBackup(state, ctx), ctx, day);
  assert.deepEqual(restored.games.round, state.games.round);
  assert.equal(restored.games.best.plural, 4);
  assert.equal(gamesState({ round: { ...state.games.round, steps: ['kein-wort'] } }, games, day).round, null);
});

test('the games section has its own routes and keeps the old Verben-Gym link', () => {
  const ctx = context();
  assert.equal(parse('#spiele', ctx).view, 'games');
  assert.deepEqual(parse('#spiele/plural/einstellungen', ctx), { view: 'games', key: 'plural', setup: true, hash: 'spiele/plural/einstellungen', tab: 'games' });
  assert.equal(parse('#spiele/schach', ctx).view, 'home');
  assert.equal(parse('#spiele/verben-gym', ctx).view, 'verb-gym');
  const moved = parse('#grammatik/verben-gym/einstellungen', ctx);
  assert.equal(moved.hash, 'spiele/verben-gym/einstellungen');
  assert.ok(moved.moved);
});
