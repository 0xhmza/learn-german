import test from 'node:test';
import assert from 'node:assert/strict';
import { context, freshState, raw, seeded } from './support/context.js';
import { predicate, gymConfig, gymQuestion, makeGymRound, gymCorrect, TENSES } from '../src/js/engine/verb-gym.js';
import { mistakeKey, rememberMistake, questionMistake, summarizeMistakes } from '../src/js/engine/mistakes.js';
import { exportBackup, importBackup } from '../src/js/engine/migrate.js';
import { award } from '../src/js/engine/gamification.js';
import { resetLesson } from '../src/js/engine/progress.js';
import { parse } from '../src/js/router.js';

const day = '2026-12-02';

test('both verb banks contain unique bilingual entries with usable forms', () => {
  const { verbs } = context();
  const rows = Object.values(raw.verbGym).flat();
  assert.equal(verbs.size, rows.length);
  for (const [level, entries] of Object.entries(raw.verbGym)) {
    assert.ok(entries.length >= 100, level);
    for (const row of entries) assert.equal(row.split('|').length, 9);
  }
  for (const verb of verbs.values()) {
    assert.ok(verb.context && verb.meaning.de && verb.meaning.ar, verb.id);
    for (const tense of TENSES[verb.level]) {
      for (let person = 0; person < 6; person++) {
        const [finite, ending] = predicate(verb, tense, person);
        assert.ok(finite.length && finite.every(form => /^[\p{L}]+$/u.test(form)), `${verb.id} ${tense}`);
        assert.equal(typeof ending, 'string');
      }
    }
  }
  assert.deepEqual(predicate(verbs.get('werden'), 'praeteritum', 3), [['wurden'], '']);
  assert.deepEqual(predicate(verbs.get('öffnen'), 'perfekt', 1), [['hast'], 'geöffnet']);
  assert.deepEqual(predicate(verbs.get('umziehen'), 'perfekt', 4), [['seid'], 'umgezogen']);
  assert.deepEqual(predicate(verbs.get('vorbereiten'), 'perfekt', 0), [['habe'], 'vorbereitet']);
  assert.deepEqual(predicate(verbs.get('bewerten'), 'perfekt', 3), [['haben'], 'bewertet']);
  assert.deepEqual(predicate(verbs.get('studieren'), 'praeteritum', 1), [['studiertest'], '']);
});

test('round settings shape the tasks and the matching exercises at both levels', () => {
  const ctx = context();
  const config = gymConfig({ level: 'B2', difficulty: 'expert', tenses: ['praesens', 'futur2'], length: 5 });
  const round = makeGymRound(ctx.verbs, config, seeded(17));
  assert.equal(round.steps.length, 20);
  assert.equal(new Set(round.steps.map(step => step.verb)).size, 5);
  assert.ok(round.steps.every(step => ctx.verbs.get(step.verb).level === 'B2'));
  assert.deepEqual(round.steps.slice(0, 4).map(step => step.task), ['meaning', 'forms', 'forms', 'apply']);
  assert.ok(round.steps.filter(step => step.task === 'apply').every(step => step.subordinate));
  const meaning = gymQuestion(ctx.verbs, round.steps[0]);
  assert.equal(meaning.choices.length, 5);
  for (const lang of ['de', 'ar']) {
    assert.equal(new Set(meaning.choices.map(option => option[lang])).size, 5);
    assert.ok(gymCorrect(meaning, [meaning.answer[lang]], lang));
  }
  const main = gymQuestion(ctx.verbs, { verb: 'aufstehen', task: 'apply', tense: 'praesens', person: 2 });
  assert.equal(main.answer.de, 'Er steht um sieben Uhr auf.');
  assert.ok(gymCorrect(main, ['STEHT ', 'auf'], 'de'));
  assert.ok(!gymCorrect(main, ['aufsteht', ''], 'de'));
  const sub = gymQuestion(ctx.verbs, { verb: 'teilnehmen', task: 'apply', tense: 'praesens', person: 2, subordinate: true });
  assert.equal(sub.answer.de, 'Ich weiß, dass er an der Sitzung teilnimmt.');
  const future = gymQuestion(ctx.verbs, { verb: 'teilnehmen', task: 'apply', tense: 'futur2', person: 2, subordinate: true });
  assert.equal(future.answer.de, 'Ich weiß, dass er an der Sitzung teilgenommen haben wird.');
  assert.ok(!gymConfig({ level: 'B1', tenses: ['futur2'] }).tenses.includes('futur2'));
  assert.equal(parse('#grammatik/verben-gym/einstellungen', ctx).view, 'verb-gym');
  assert.equal(parse('#fehler', ctx).view, 'mistakes');
});

test('misses aggregate by topic and retain history after two correct answers', () => {
  const state = { mistakes: {} };
  const item = { source: 'gym', topic: 'perfekt', id: 'one', level: 'B2', answer: 'hat gelernt' };
  const other = { ...item, id: 'two', level: 'B1' };
  rememberMistake(state, day, item, true);
  assert.equal(Object.keys(state.mistakes).length, 0);
  for (const correct of [false, true, false, true]) rememberMistake(state, day, item, correct);
  rememberMistake(state, day, other, false);
  assert.equal(summarizeMistakes(state.mistakes).total, 3);
  assert.equal(summarizeMistakes(state.mistakes, 'B2').open, 1);
  rememberMistake(state, day, item, true);
  assert.equal(summarizeMistakes(state.mistakes, 'B2').open, 0);
  assert.equal(summarizeMistakes(state.mistakes).groups[0].total, 3);
});

test('new rounds vary the pronoun between tenses and exercises even with repeated random draws', () => {
  const { verbs } = context();
  for (const level of ['B1', 'B2']) {
    for (const difficulty of ['starter', 'standard', 'expert']) {
      const config = gymConfig({ level, difficulty, tasks: ['forms', 'apply'] });
      const pool = new Map([...verbs].filter(([, verb]) => verb.level === level && verb.subject !== 'thing'));
      const expected = difficulty === 'starter' ? [0, 2, 3] : [0, 1, 2, 3, 4, 5];
      for (const rng of [() => 0.55, seeded(12), seeded(33)]) {
        const { steps } = makeGymRound(pool, config, rng);
        const people = steps.map(step => step.person);
        assert.equal(new Set(people.slice(0, config.tenses.length)).size, config.tenses.length);
        for (let start = 0; start < people.length; start += expected.length) {
          assert.deepEqual(people.slice(start, start + expected.length).sort(), expected);
          if (start) assert.notEqual(people[start - 1], people[start]);
        }
      }
    }
  }
  const config = gymConfig({ level: 'B1', tasks: ['apply'] });
  const pool = new Map([['kosten', verbs.get('kosten')]]);
  const { steps } = makeGymRound(pool, config, seeded(9));
  assert.equal(gymQuestion(pool, steps[0]).subject, 'das');
});

test('existing pending grammar errors and resumable rounds survive backups', () => {
  const ctx = context();
  const state = freshState(ctx, day);
  const q = [...ctx.questions.values()].find(question => question.type === 'mcq');
  const key = mistakeKey(questionMistake(ctx, q));
  award(ctx, state, { kind: 'answer', q, correct: false, input: 0, lang: 'de' }, day);
  award(ctx, state, { kind: 'answer', q, correct: true }, day);
  state.gym.config = gymConfig();
  state.gym.round = makeGymRound(ctx.verbs, state.gym.config, seeded(31));
  state.gym.round.results.push({ correct: false, actual: 'Test' });
  const backup = structuredClone(exportBackup(state, ctx));
  delete backup.state.mistakes;
  const restored = importBackup(backup, ctx, day);
  assert.equal(restored.mistakes[key].streak, 1);
  assert.deepEqual(restored.gym.round, state.gym.round);
  award(ctx, restored, { kind: 'answer', q, correct: true }, day);
  assert.equal(restored.mistakes[key].streak, 2);
  assert.equal(restored.results[q.id].needsReview, false);
  resetLesson(ctx, restored, q.lesson);
  assert.equal(restored.mistakes[key], undefined);
});
