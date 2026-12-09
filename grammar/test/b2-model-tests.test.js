// The 64 telc Deutsch B2 model tests: data rules, provenance tags, placeholders and pages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang } from '../src/js/i18n/index.js';
import { parse } from '../src/js/router.js';
import * as modelExams from '../src/js/views/model-exams.js';
import * as sprachbausteine from '../src/js/views/sprachbausteine.js';
import { B2_PACK, TAGS, isPlaceholder, modelTags, readySections } from '../src/js/engine/model-exams.js';
import { examResult } from '../src/js/engine/model-exams.js';
import { modelProgress } from '../src/js/engine/areas.js';
import { validateB2ModelTests } from '../scripts/validate-model-tests.js';
import { assembleContent } from '../scripts/assemble-content.js';
import { context, freshState } from './support/context.js';

const day = '2026-11-14';
const raw = await assembleContent();
const data = raw.b2ModelTests;

function appFor(ctx, state) {
  return { ctx, state, day: () => day, reduceMotion: () => true, route: null, store: { state, update(fn) { return fn(state); }, save() {} } };
}

test('the dataset has 64 valid tests in B1 order', () => {
  assert.deepEqual(validateB2ModelTests(data), []);
  assert.equal(data.models.length, 64);
  for (const model of data.models) {
    assert.equal(model.sections.map(part => part.id).join(), 'lesen-1,lesen-2,lesen-3,sprache-1,sprache-2,hoeren-1,hoeren-2,hoeren-3,schreiben');
    assert.ok(model.sections.find(part => part.id === 'schreiben').writing, `${model.id} has a writing task`);
  }
});

test('Sprachbausteine 2 is present where a complete source exists and every other part is a placeholder', () => {
  const filled = data.models.filter(model => !isPlaceholder(model.sections[4]));
  assert.ok(filled.length >= 45 && filled.length <= 64);
  for (const model of data.models) {
    for (const part of model.sections) {
      if (['sprache-2', 'schreiben'].includes(part.id)) continue;
      assert.ok(isPlaceholder(part), `${model.id}/${part.id}`);
      assert.deepEqual(part.items, []);
    }
  }
  const model = data.models.find(entry => !isPlaceholder(entry.sections[4]));
  assert.equal(readySections(model).length, 2);
  assert.deepEqual(modelProgress(model, { modelExams: {} }), { done: 0, total: 1 });
});

test('every filled part carries a provenance tag, the strongest evidence first', () => {
  const seen = new Set();
  for (const model of data.models) {
    for (const part of model.sections.filter(entry => !isPlaceholder(entry))) {
      assert.ok(TAGS.includes(part.tag), `${model.id}/${part.id}`);
      seen.add(part.tag);
      const rank = tag => TAGS.indexOf(tag);
      assert.equal(part.tag, [...part.origin.sources.map(source => source.tag), ...(part.origin.reported ? ['reported'] : [])].sort((a, b) => rank(a) - rank(b))[0]);
    }
  }
  assert.deepEqual([...seen].sort(), [...TAGS].sort());
  assert.ok(data.models.some(model => modelTags(model).includes('telc-official')));
});

test('the validator rejects broken tests', () => {
  const copy = () => structuredClone(data);
  const filled = model => model.sections.find(part => part.id === 'sprache-2' && !part.placeholder);
  let broken = copy();
  broken.models[0].sections[0] = { id: 'lesen-1', passage: ['x'], items: [] };
  assert.match(validateB2ModelTests(broken).join(), /must be a placeholder/);
  broken = copy();
  const target = broken.models.find(filled);
  filled(target).items[0].answer = filled(target).items[1].answer;
  assert.match(validateB2ModelTests(broken).join(), /unused answer/);
  broken = copy();
  delete broken.models[3].sections[8].tag;
  assert.match(validateB2ModelTests(broken).join(), /needs a tag and an origin/);
  broken = copy();
  broken.models[5].sections[8] = { id: 'schreiben', placeholder: true, items: [] };
  assert.match(validateB2ModelTests(broken).join(), /filled in every model test/);
});

test('the exam list filters by origin and shows the tags in both languages', () => {
  for (const lang of ['de', 'ar']) {
    setLang(lang);
    const ctx = context();
    const state = freshState(ctx, day);
    state.settings.level = 'B2';
    const app = appFor(ctx, state);
    const all = modelExams.render(app, parse('#model-exams', ctx));
    assert.equal((all.match(/href="#model-exams\/b2-test-\d\d"/g) ?? []).length, 64, lang);
    assert.match(all, /exam-tag-telc-official/);
    const route = parse('#model-exams/tag-training-book', ctx);
    assert.equal(route.tag, 'training-book');
    const shown = modelExams.render(app, route);
    const expected = [...ctx.modelTests.values()].filter(model => model.pack === B2_PACK && modelTags(model).includes('training-book')).length;
    assert.ok(expected > 0 && expected < 64);
    assert.equal((shown.match(/href="#model-exams\/b2-test-\d\d"/g) ?? []).length, expected, lang);
    assert.match(shown, /aria-current="page"/);
    assert.doesNotMatch(shown, /undefined|NaN|\[object|\$\{/);
  }
  assert.equal(parse('#model-exams/tag-unknown', context()).view, 'home');
});

test('a part without a task is not remembered as the last stop', async () => {
  const { areaOf } = await import('../src/js/engine/areas.js');
  const ctx = context();
  assert.equal(areaOf(parse('#model-exams/b2-test-01/lesen-1', ctx)), null);
  assert.equal(parse('#model-exams/b2-test-01/lesen-1', ctx).placeholder, true);
  assert.equal(areaOf(parse('#model-exams/b2-test-01/sprache-2', ctx)), 'tests');
  assert.equal(areaOf(parse('#model-exams/b2-test-01/schreiben', ctx)), 'writing');
});

test('every part of every test renders in both languages, placeholders explain themselves', () => {
  for (const lang of ['de', 'ar']) {
    setLang(lang);
    const ctx = context();
    const state = freshState(ctx, day);
    state.settings.level = 'B2';
    const app = appFor(ctx, state);
    for (const model of data.models) {
      const overview = parse(`#model-exams/${model.id}`, ctx);
      app.route = overview;
      assert.match(modelExams.render(app, overview), /exam-tag /, `${model.id} overview`);
      for (const part of model.sections) {
        const route = parse(`#model-exams/${model.id}/${part.id}`, ctx);
        app.route = route;
        const html = modelExams.render(app, route);
        assert.ok(html.length > 200, `${model.id}/${part.id}`);
        assert.doesNotMatch(html, /undefined|NaN|\[object|\$\{/, `${model.id}/${part.id}: template holes`);
        if (isPlaceholder(part)) assert.match(html, /exam-placeholder/);
        else assert.match(html, /exam-origin/, `${model.id}/${part.id}: shows where it comes from`);
      }
    }
  }
});

test('answers of a filled part are scored and a part outside the score is left out', () => {
  const ctx = context();
  const model = [...ctx.modelTests.values()].find(entry => entry.pack === B2_PACK && entry.sections[4].items.some(item => item.answerStatus === 'disputed'));
  const part = model.sections[4];
  const right = Object.fromEntries(part.items.filter(item => item.answer).map(item => [item.number, item.answer]));
  assert.deepEqual(examResult(part, right), { total: 9, correct: 9 });
  assert.equal(part.items.find(item => item.answerStatus === 'disputed').answer, undefined);
});

test('the B2 Sprachbausteine page lists only parts that exist', () => {
  setLang('de');
  const ctx = context();
  const state = freshState(ctx, day);
  state.settings.level = 'B2';
  const html = sprachbausteine.render(appFor(ctx, state), parse('#sprachbausteine', ctx));
  const real = [...ctx.modelTests.values()].filter(model => model.level === 'B2' && !model.archive)
    .flatMap(model => model.sections.filter(part => part.id.startsWith('sprache-') && !isPlaceholder(part))).length;
  assert.equal((html.match(/class="panel study-tile"/g) ?? []).length, real);
});
