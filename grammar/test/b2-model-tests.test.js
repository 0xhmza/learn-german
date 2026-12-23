// The telc Deutsch B2 model tests, merged from 64 partial ones into 32: data
// rules, provenance tags, moved answers and links, placeholders and pages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang } from '../src/js/i18n/index.js';
import { parse } from '../src/js/router.js';
import * as modelExams from '../src/js/views/model-exams.js';
import * as sprachbausteine from '../src/js/views/sprachbausteine.js';
import { B2_PACK, TAGS, examAliases, isPlaceholder, linkSections, modelTags, partOf, readyParts, savedDraft } from '../src/js/engine/model-exams.js';
import { examResult } from '../src/js/engine/model-exams.js';
import { modelProgress } from '../src/js/engine/areas.js';
import { rememberMistake } from '../src/js/engine/mistakes.js';
import { normalizeState } from '../src/js/engine/migrate.js';
import { validateB2ModelTests } from '../scripts/validate-model-tests.js';
import { assembleContent } from '../scripts/assemble-content.js';
import { context, freshState } from './support/context.js';

const day = '2026-11-14';
const raw = await assembleContent();
const data = raw.b2ModelTests;

function appFor(ctx, state) {
  return { ctx, state, day: () => day, reduceMotion: () => true, route: null, store: { state, update(fn) { return fn(state); }, save() {} } };
}

const section = (model, id) => model.sections.find(part => part.id === id);

test('the dataset has 32 valid exams in B1 order and keeps every old task', () => {
  assert.deepEqual(validateB2ModelTests(data, [], raw.examArchive), []);
  assert.equal(data.models.length, 32);
  const from = id => data.models.flatMap(model => model.sections.filter(part => partOf(part) === id).map(part => part.from)).filter(Boolean);
  assert.equal(new Set(from('schreiben')).size, 64);
  assert.equal(new Set(from('sprache-2')).size, 48);
  for (const model of data.models) {
    assert.equal(model.sections.filter(part => !part.part).map(part => part.id).join(), 'lesen-1,lesen-2,lesen-3,sprache-1,sprache-2,hoeren-1,hoeren-2,hoeren-3,schreiben');
    assert.equal(model.sections.filter(part => part.writing).length, 2, `${model.id} offers two writing tasks`);
    assert.ok(section(model, 'sprache-2').items.length, `${model.id} has Sprachbausteine 2`);
  }
});

// Every exam has original Lesen and Sprachbausteine 1 tasks.
const ORIGINAL = data.models.map(model => model.id);

test('reading and Sprachbausteine 1 are original in every exam, listening parts are placeholders', () => {
  for (const model of data.models) {
    for (const part of model.sections) {
      if (['sprache-2', 'schreiben'].includes(partOf(part))) continue;
      if (!part.id.startsWith('hoeren-')) {
        assert.equal(part.tag, 'original', `${model.id}/${part.id}`);
        continue;
      }
      assert.ok(isPlaceholder(part), `${model.id}/${part.id}`);
      assert.deepEqual(part.items, []);
    }
    assert.equal(readyParts(model).length, 6, model.id);
  }
  const single = data.models.find(entry => !section(entry, 'sprache-2-b'));
  const double = data.models.find(entry => section(entry, 'sprache-2-b'));
  assert.deepEqual(modelProgress(single, { modelExams: {} }), { done: 0, total: 5 });
  assert.deepEqual(modelProgress(double, { modelExams: {} }), { done: 0, total: 6 });
});

test('every filled part carries a provenance tag, the strongest evidence first', () => {
  const seen = new Set();
  for (const model of data.models) {
    for (const part of model.sections.filter(entry => !isPlaceholder(entry))) {
      assert.ok(TAGS.includes(part.tag), `${model.id}/${part.id}`);
      if (part.tag === 'original') continue;
      seen.add(part.tag);
      const rank = tag => TAGS.indexOf(tag);
      assert.equal(part.tag, [...part.origin.sources.map(source => source.tag), ...(part.origin.reported ? ['reported'] : [])].sort((a, b) => rank(a) - rank(b))[0]);
    }
  }
  assert.deepEqual([...seen].sort(), TAGS.filter(tag => tag !== 'original').sort());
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
  section(broken.models.find(model => model.id === ORIGINAL[0]), 'lesen-1').items[0].answer = 'z';
  assert.match(validateB2ModelTests(broken).join(), /invalid or repeated answer/);
  broken = copy();
  section(broken.models.find(model => model.id === ORIGINAL[0]), 'lesen-3').items.pop();
  assert.match(validateB2ModelTests(broken).join(), /not a complete original part/);
  broken = copy();
  delete section(broken.models[3], 'schreiben').tag;
  assert.match(validateB2ModelTests(broken).join(), /needs a tag and an origin/);
  broken = copy();
  broken.models[5].sections = broken.models[5].sections.map(part => part.id === 'schreiben' ? { id: 'schreiben', placeholder: true, items: [] } : part);
  assert.match(validateB2ModelTests(broken).join(), /filled in every model test/);
  broken = copy();
  section(broken.models[1], 'schreiben').from = section(broken.models[2], 'schreiben').from;
  assert.match(validateB2ModelTests(broken).join(), /came from/);
  broken = copy();
  section(broken.models[5], 'hoeren-1').sheet = section(broken.models[6], 'hoeren-1').sheet;
  assert.match(validateB2ModelTests(broken).join(), /own complete archive sheet/);
});

test('the exam list filters by origin and shows the tags in both languages', () => {
  for (const lang of ['de', 'ar']) {
    setLang(lang);
    const ctx = context();
    const state = freshState(ctx, day);
    state.settings.level = 'B2';
    const app = appFor(ctx, state);
    const all = modelExams.render(app, parse('#model-exams/pruefungen', ctx));
    assert.equal((all.match(/href="#model-exams\/b2-telc-\d\d" class="panel exam-card"/g) ?? []).length, 32, lang);
    assert.match(all, /exam-tag-telc-official/);
    const route = parse('#model-exams/tag-training-book', ctx);
    assert.equal(route.tag, 'training-book');
    const shown = modelExams.render(app, route);
    const expected = [...ctx.modelTests.values()].filter(model => model.pack === B2_PACK && modelTags(model).includes('training-book')).length;
    assert.ok(expected > 0 && expected < 32);
    assert.equal((shown.match(/href="#model-exams\/b2-telc-\d\d" class="panel exam-card"/g) ?? []).length, expected, lang);
    assert.match(shown, /aria-current="page"/);
    assert.doesNotMatch(shown, /undefined|NaN|\[object|\$\{/);
  }
  assert.equal(parse('#model-exams/tag-unknown', context()).view, 'home');
});

test('a part without a task is not remembered as the last stop', async () => {
  const { areaOf } = await import('../src/js/engine/areas.js');
  const ctx = context();
  assert.equal(areaOf(parse('#model-exams/b2-telc-06/hoeren-1', ctx)), null);
  assert.equal(parse('#model-exams/b2-telc-06/hoeren-1', ctx).placeholder, true);
  assert.equal(areaOf(parse('#model-exams/b2-telc-06/lesen-1', ctx)), 'tests');
  assert.equal(areaOf(parse('#model-exams/b2-telc-03/sprache-2', ctx)), 'tests');
  assert.equal(areaOf(parse('#model-exams/b2-telc-03/schreiben', ctx)), 'writing');
  assert.equal(areaOf(parse('#model-exams/b2-telc-03/schreiben-b', ctx)), 'writing');
});

test('old links lead to the exam that holds the task now', () => {
  const ctx = context();
  assert.equal(ctx.examAliases.size, 64);
  for (const [old, parts] of ctx.examAliases) {
    for (const [part, target] of Object.entries(parts)) {
      const route = parse(`#model-exams/${old}/${part}`, ctx);
      assert.equal(route.hash, `model-exams/${target}`);
      assert.equal(section(ctx.modelTests.get(route.key), route.section).from, old);
    }
    assert.equal(parse(`#model-exams/${old}`, ctx).view, 'model-exams');
    assert.ok(parse(`#model-exams/${old}/lesen-1`, ctx).key);
  }
});

test('answers, drafts, mistakes and stops of the 64 old tests move to the merged exams', () => {
  const ctx = context();
  const old = freshState(ctx, day);
  for (const [id, parts] of ctx.examAliases) {
    old.modelExams[id] = {};
    if (parts.schreiben) old.modelExams[id].schreiben = { writing: `Text aus ${id}` };
    if (parts['sprache-2']) {
      const [exam, part] = parts['sprache-2'].split('/');
      const item = section(ctx.modelTests.get(exam), part).items.find(entry => entry.answer);
      old.modelExams[id]['sprache-2'] = { responses: { [item.number]: item.answer }, checked: true };
      rememberMistake(old, day, { source: 'exam', topic: 'sprache-2', id: `${id}-${item.number}`, href: `model-exams/${id}/sprache-2`,
        title: 'a', prompt: 'b', answer: 'c', actual: 'd' }, false);
    }
  }
  old.last = { tests: { hash: 'model-exams/b2-test-02/sprache-2', day } };
  const mistakes = Object.keys(normalizeState(structuredClone({ ...old, modelExams: {} }), { ...ctx, examAliases: new Map() }, day).mistakes).length;
  const state = normalizeState(structuredClone(old), ctx, day);
  for (const [id, parts] of ctx.examAliases) {
    assert.equal(state.modelExams[id], undefined);
    for (const [part, target] of Object.entries(parts)) {
      const [exam, key] = target.split('/');
      const saved = state.modelExams[exam][key];
      if (part === 'schreiben') assert.equal(saved.writing, `Text aus ${id}`);
      else { assert.equal(saved.checked, true); assert.equal(Object.keys(saved.responses).length, 1); }
    }
  }
  assert.equal(state.last.tests.hash, `model-exams/${ctx.examAliases.get('b2-test-02')['sprache-2']}`);
  assert.ok(mistakes > 0, 'the sample mistakes are valid');
  assert.equal(Object.keys(state.mistakes).length, mistakes, 'no mistake is lost or merged with another');
  for (const item of Object.values(state.mistakes)) assert.equal(parse(`#${item.href}`, ctx).hash, item.href);
  assert.deepEqual(normalizeState(structuredClone(state), ctx, day).modelExams, state.modelExams, 'loading again changes nothing');
});

test('newer answers in a merged exam win over an old entry', () => {
  const ctx = context();
  const [exam, key] = ctx.examAliases.get('b2-test-01').schreiben.split('/');
  const state = freshState(ctx, day);
  state.modelExams = { 'b2-test-01': { schreiben: { writing: 'alt' } }, [exam]: { [key]: { writing: 'neu' } } };
  assert.equal(normalizeState(state, ctx, day).modelExams[exam][key].writing, 'neu');
});

test('on the local server a part shows its archive sheet and shares its answers', () => {
  const placeholder = section(data.models[0], 'hoeren-1');
  const sheet = { id: `b2-archiv-hoeren-1-${placeholder.sheet}`, sections: [{ id: 'hoeren-1', scanOnly: true, source: {}, items: [{ number: 41, choices: { a: 'a', b: 'b' } }] }] };
  const [linked] = linkSections([data.models[0]], [sheet], new Map());
  const part = section(linked, 'hoeren-1');
  assert.ok(!isPlaceholder(part));
  assert.equal(part.draft, sheet.id);
  const state = { modelExams: { [sheet.id]: { 'hoeren-1': { responses: { 41: 'a' } } } } };
  assert.deepEqual(savedDraft(state, linked, part), { responses: { 41: 'a' } });
  assert.deepEqual(modelTags(linked), modelTags(data.models[0]), 'a linked sheet does not change the tags of the exam');
  assert.equal(examAliases([linked]).size, examAliases([data.models[0]]).size);
});

test('the practice set is complete: its listening parts use recorded scenes', () => {
  const ctx = context();
  const own = ctx.modelTests.get('b2-stadt-und-alltag');
  assert.equal(readyParts(own).length, own.sections.length);
  for (const [id, count] of [['hoeren-1', 5], ['hoeren-2', 10], ['hoeren-3', 5]]) {
    const part = section(own, id);
    assert.equal(part.items.length, count);
    const right = Object.fromEntries(part.items.map(item => [item.number, item.answer]));
    assert.deepEqual(examResult(part, right), { total: count, correct: count });
  }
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
        if (isPlaceholder(part)) assert.match(html, /class="panel exam-placeholder"/);
        else assert.match(html, /exam-origin/, `${model.id}/${part.id}: shows where it comes from`);
      }
    }
  }
});

test('a checked original part explains every answer, also in the gaps', () => {
  setLang('de');
  const ctx = context();
  const state = freshState(ctx, day);
  state.settings.level = 'B2';
  const app = appFor(ctx, state);
  for (const id of [...ORIGINAL, 'b2-stadt-und-alltag']) {
    const parts = ctx.modelTests.get(id).sections.filter(part => ['original', undefined].includes(part.tag) && /^(lesen|sprache)-/.test(part.id));
    assert.ok(parts.length >= 4, id);
    state.modelExams[id] = Object.fromEntries(parts.map(part => [part.id, { checked: true, responses: {} }]));
    for (const part of parts) {
      app.route = parse(`#model-exams/${id}/${part.id}`, ctx);
      const html = modelExams.render(app, app.route);
      for (const item of part.items) assert.ok(html.includes(`>${item.explain}</p>`), `${id}/${part.id}/${item.number}`);
    }
  }
});

test('answers of a filled part are scored and a part outside the score is left out', () => {
  const ctx = context();
  const part = structuredClone([...ctx.modelTests.values()].find(entry => entry.pack === B2_PACK).sections.find(entry => entry.id === 'sprache-2'));
  part.items[9] = { number: part.items[9].number, answerStatus: 'disputed' };
  const right = Object.fromEntries(part.items.filter(item => item.answer).map(item => [item.number, item.answer]));
  assert.deepEqual(examResult(part, right), { total: 9, correct: 9 });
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
