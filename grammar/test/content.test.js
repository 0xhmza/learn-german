import test from 'node:test';
import assert from 'node:assert/strict';
import { validateContent } from '../scripts/validate-content.js';
import { archiveModelId, examChoices, examResult } from '../src/js/engine/model-exams.js';
import { indexContent } from '../src/js/content.js';
import { parse } from '../src/js/router.js';
import { raw, context } from './support/context.js';
import ar from '../src/js/i18n/ar.js';
import de from '../src/js/i18n/de.js';

// The learning route of docs/grammar-platform-plan.md §3.2.
const ROUTE = {
  'nomen-kasus': ['genitiv', 'genitiv-praep', 'lokale-praep', 'n-deklination', 'diminutiv', 'verben-als-nomen', 'nominalisierte-adjektive'],
  'adjektive': ['komparativ', 'superlativ', 'genitiv-adjektiv', 'partizip1', 'partizip-adjektiv', 'gradpartikeln'],
  'pronomen': ['irgendein', 'indefinitpronomen', 'irgend-pronomen', 'pronominaladverbien'],
  'relativsaetze': ['relativ-dativ', 'relativ-praep', 'relativ-einschub', 'relativ-genitiv', 'relativ-ort', 'relativ-was'],
  'infinitiv-verben': ['infinitiv-zu', 'statt-zu', 'ohne-zu', 'brauchen', 'lassen'],
  'passiv': ['passiv-perfekt', 'passiv-modal', 'subjektlos', 'erststellen-es'],
  'zeiten': ['plusquamperfekt', 'nachdem', 'bevor-bis', 'seit-waehrend', 'futur1'],
  'grund-folge': ['kausal-da-weil', 'deshalb-daher', 'sodass', 'indem'],
  'gegensatz-vergleich': ['obwohl', 'trotzdem', 'waehrend-adversativ', 'je-desto', 'doppelkonjunktionen'],
  'konjunktiv-bedingung': ['falls', 'sonst', 'irreale-bedingung', 'konjunktiv2-vergangenheit', 'konjunktiv2-vergangenheit-modal']
};

test('the content passes every structural check', () => {
  assert.deepEqual(validateContent(raw), []);
});

test('mock exams score the reviewed reading and grammar answers and omit listening keys', () => {
  const ctx = context();
  const section = (id, part) => ctx.modelTests.get(id).sections.find(section => section.id === part);
  const ads = section('nicole', 'lesen-3');
  assert.deepEqual(examResult(ads, { 16: 'f', 17: 'a', 18: 'x', 19: 'j' }), { correct: 4, total: 10 });
  assert.deepEqual(examResult(ads, { 16: 'j', 17: 'x', 18: 'b', 19: 'x' }), { correct: 0, total: 10 });
  const cloze = section('jennifer', 'sprache-2');
  assert.deepEqual(examResult(cloze, { 36: 'o', 37: 'i', 38: 'a' }), { correct: 3, total: 10 });
  assert.deepEqual(['o', 'i', 'a'].map(code => examChoices(cloze, cloze.items[0])[code]), ['WEIL', 'SUCHEN', 'AUCH']);
  const listening = section('nicole', 'hoeren-1');
  assert.deepEqual(examResult(listening, { 41: '+' }), { correct: 0, total: 0 });
  assert.ok(listening.items.every(item => !Object.hasOwn(item, 'answer')));
});

test('the B2 archive preserves numbered variants and scores independently reviewed choices', () => {
  const content = structuredClone(raw);
  content.examArchiveAvailable = true;
  content.examArchiveReviews = {
    'lesen-2/1': { title: 'Reviewed exercise', section: {
      id: 'lesen-2', source: [113, 114], choices: { a: 'Choice A', b: 'Choice B' },
      items: [{ number: 6, answer: 'a', answerStatus: 'verified' },
        { number: 7, answer: 'b', answerStatus: 'disputed' }]
    } }
  };
  const ctx = indexContent(content);
  assert.equal([...ctx.examArchive.groups.values()].flatMap(group => group.exercises).length, 410);
  const id = archiveModelId('lesen-2', '1');
  const route = parse(`#model-exams/${id}/lesen-2`, ctx);
  assert.equal(route.section, 'lesen-2');
  assert.deepEqual(examResult(ctx.modelTests.get(id).sections[0], { 6: 'a', 7: 'b' }), { correct: 1, total: 1 });
  const scan = ctx.modelTests.get(archiveModelId('lesen-2', '2')).sections[0];
  assert.deepEqual(scan.source, [116, 117]);
  assert.deepEqual(examResult(scan, { 6: 'a' }), { correct: 0, total: 0 });
  assert.equal(parse('#model-exams/archiv-lesen-2', ctx).archive, 'lesen-2');
});

test('the ten B1 islands hold the planned 51 lessons in order', () => {
  const ctx = context();
  assert.deepEqual(ctx.islands.filter(island => !island.chapter).map(island => island.id), Object.keys(ROUTE));
  for (const [island, ids] of Object.entries(ROUTE)) {
    assert.deepEqual(ctx.islandLessons(island).map(lesson => lesson.id), ids, island);
  }
  const b1 = ctx.route.filter(lesson => lesson.level.startsWith('B1.'));
  assert.equal(b1.length, 51);
  const levels = b1.reduce((count, lesson) => ({ ...count, [lesson.level]: (count[lesson.level] || 0) + 1 }), {});
  assert.deepEqual(levels, { 'B1.1': 28, 'B1.2': 23 });
});

test('the original B1.1 course is carried over unchanged in size', () => {
  const ctx = context();
  const b11 = [...ctx.lessons.values()].filter(lesson => lesson.level === 'B1.1');
  const types = {};
  for (const q of b11.flatMap(lesson => lesson.questions)) types[q.type] = (types[q.type] || 0) + 1;
  assert.equal(b11.flatMap(lesson => lesson.questions).length, 253);
  assert.deepEqual(types, { cloze: 89, mcq: 58, order: 22, text: 84 });
});

test('every B1.2 lesson starts with the nine-question template', () => {
  const ctx = context();
  for (const lesson of [...ctx.lessons.values()].filter(l => l.level === 'B1.2')) {
    assert.deepEqual(lesson.questions.slice(0, 9).map(q => q.difficulty), [1, 1, 1, 2, 2, 2, 3, 3, 2], lesson.id);
    assert.equal(lesson.questions[7].type, 'text', `${lesson.id}: question 8 corrects the pitfall`);
    assert.equal(lesson.questions[7].context, lesson.pitfallPair.split(' → ')[0], `${lesson.id}: question 8 uses the pitfall sentence`);
    assert.ok(lesson.source.lektion >= 7 && lesson.source.lektion <= 12);
  }
});

test('Arabic and German interface strings have the same keys and arguments', () => {
  assert.deepEqual(Object.keys(ar).sort(), Object.keys(de).sort());
  for (const key of Object.keys(ar)) {
    assert.equal(typeof ar[key], typeof de[key], key);
    if (typeof ar[key] === 'function') assert.equal(ar[key].length, de[key].length, `${key} arity`);
    if (Array.isArray(ar[key])) assert.equal(ar[key].length, de[key].length, key);
    if (ar[key] && typeof ar[key] === 'object' && !Array.isArray(ar[key])) assert.deepEqual(Object.keys(ar[key]).sort(), Object.keys(de[key]).sort(), key);
  }
});
