import test from 'node:test';
import assert from 'node:assert/strict';
import { context, freshState, raw } from './support/context.js';
import { exerciseCatalog, findExercise } from '../src/js/engine/exercises.js';
import { indexArchive, linkSections } from '../src/js/engine/model-exams.js';
import { normalizeState, defaultState } from '../src/js/engine/migrate.js';
import { parse } from '../src/js/router.js';
import { setLang } from '../src/js/i18n/index.js';
import * as modelExams from '../src/js/views/model-exams.js';

const ofLevel = (ctx, level) => [...ctx.modelTests.values()].filter(model => (model.level ?? 'B1') === level);
const appFor = (ctx, state) => ({ ctx, state, store: { update: change => change(state) }, day: () => '2026-11-14' });

test('copies of a task are listed once and no section is lost', () => {
  const ctx = context();
  for (const level of ['B1', 'B2']) {
    const models = ofLevel(ctx, level);
    for (const [part, { tasks, missing }] of exerciseCatalog(models)) {
      const sections = models.flatMap(model => model.sections.filter(section => (section.part ?? section.id) === part));
      assert.equal(tasks.reduce((n, task) => n + task.copies.length, 0) + missing, sections.length, `${level} ${part}`);
    }
  }
  const b1 = exerciseCatalog(ofLevel(ctx, 'B1'));
  const together = (part, a, b) => b1.get(part).tasks.some(task => [a, b].every(id => task.copies.some(copy => copy.model.id === id)));
  assert.ok(together('lesen-1', 'petra', 'jennifer'), 'the same texts');
  assert.ok(together('lesen-1', 'vera', 'jan'), 'the same texts with other headings order');
  assert.ok(!together('sprache-1', 'thomas', 'tamara'), 'similar letters with different text stay apart');
  assert.equal(b1.get('schreiben').tasks.length, 17);
});

test('archive sheets that repeat a sheet or a typed task are left out', () => {
  const archive = indexArchive(raw.examArchive, true, {});
  const models = linkSections([...raw.b2ModelTests.models, ...archive.models.slice(0, 0)], archive.models, new Map());
  const catalog = exerciseCatalog([...structuredClone(models), ...structuredClone(archive.models)]);
  const labels = part => catalog.get(part).scans.map(exercise => exercise.copies.map(copy => copy.model.archive.label));
  assert.equal(labels('lesen-1').length, 42);
  assert.deepEqual(labels('lesen-1')[0], ['1', '1a', '1b']);
  assert.deepEqual(labels('sprache-2').map(group => group[0]), ['24'], 'the other sheets are typed in the model tests');
  for (const [part, label] of [['hoeren-1', '5b'], ['hoeren-2', '13b'], ['hoeren-3', '4a']]) assert.ok(labels(part).some(group => group.join() === label), `${part}/${label} asks other statements`);
  const used = catalog.get('hoeren-1').scans.filter(exercise => exercise.exams.length);
  assert.equal(used.length, 32, 'every sheet of a model test is listed once');
});

test('the exam page switches between exams and exercise types', () => {
  setLang('de');
  const ctx = context();
  const state = freshState(ctx);
  const app = appFor(ctx, state);
  const b1 = modelExams.render(app, parse('#model-exams', ctx));
  assert.match(b1, /class="panel exam-card"/);
  const parts = modelExams.render(app, parse('#model-exams/teil-lesen-1', ctx));
  assert.equal((parts.match(/class="panel exercise-card/g) ?? []).length, 12);
  state.settings.level = 'B2';
  const b2 = modelExams.render(app, parse('#model-exams', ctx));
  assert.match(b2, /class="panel exercise-card/);
  assert.match(b2, /href="#model-exams\/teil-sprache-2"/);
  assert.doesNotMatch(b2, /undefined|NaN|\[object|\$\{/);
  assert.equal(parse('#model-exams/teil-unknown', ctx).view, 'home');
});

test('an exercise counts the work done in any of its copies and leads to the next one', () => {
  setLang('de');
  const ctx = context();
  const state = freshState(ctx);
  state.settings.examView = { B1: 'parts' };
  state.modelExams.jennifer = { 'lesen-1': { checked: true, responses: { 1: 'a' } } };
  const app = appFor(ctx, state);
  const list = modelExams.render(app, parse('#model-exams', ctx));
  assert.match(list, /href="#model-exams\/jennifer\/lesen-1" class="panel exercise-card done"/);
  const found = findExercise(exerciseCatalog(ofLevel(ctx, 'B1')), 'jennifer', 'lesen-1');
  assert.equal(found.at, 0);
  app.route = parse('#model-exams/jennifer/lesen-1', ctx);
  const open = modelExams.render(app, app.route);
  assert.match(open, /href="#model-exams\/teil-lesen-1"/);
  assert.match(open, /Nächste Aufgabe/);
  assert.doesNotMatch(open, /id="exam-index"/);
});

test('the chosen view of a level is kept through a backup', () => {
  const ctx = context();
  const saved = defaultState('2026-11-14');
  saved.settings.examView = { B1: 'parts', B2: 'exams', X9: 'parts', B3: 'nothing' };
  assert.deepEqual(normalizeState(saved, ctx, '2026-11-14').settings.examView, { B1: 'parts', B2: 'exams' });
});
