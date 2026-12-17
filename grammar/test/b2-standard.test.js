import test from 'node:test';
import assert from 'node:assert/strict';
import { raw } from './support/context.js';

// See docs/b2-grammar-standard.md.
const DEEP = new Set(['b2-passiv', 'b2-indirekte-rede', 'b2-partizip-attribute', 'b2-nominalisierung', 'b2-modale-vermutungen',
  'b2-modalpartikeln', 'b2-relativsaetze', 'b2-n-deklination', 'b2-konjunktiv-ii', 'b2-modalverben-vergangenheit', 'b2-futur']);
const lessons = raw.lessons.filter(lesson => lesson.level.startsWith('B2'));
const count = (list, type) => list.filter(q => q.type === type).length;

test('the deeper version covers existing B2 lessons only', () => {
  const ids = new Set(lessons.map(lesson => lesson.id));
  for (const id of DEEP) assert.ok(ids.has(id), id);
  assert.equal(lessons.length, 24);
});

for (const lesson of lessons) {
  const deep = DEEP.has(lesson.id);
  test(`${lesson.id} meets the ${deep ? 'deeper' : 'B2'} standard`, () => {
    const { questions } = lesson;
    const steps = lesson.stepExamples.length;
    if (deep) assert.ok(steps >= 5 && steps <= 6, `steps: ${steps}`);
    else assert.equal(steps, 4, 'steps');
    for (const lang of ['de', 'ar']) {
      const text = lesson.i18n[lang];
      assert.equal(text.explain.length, deep ? 3 : 2, `${lang} explanation paragraphs`);
      if (deep) assert.ok(Array.isArray(text.table) && text.table.length >= 3, `${lang} table`);
    }
    assert.equal(questions.length, 12);
    for (const difficulty of [1, 2, 3]) assert.equal(questions.filter(q => q.difficulty === difficulty).length, 4, `difficulty ${difficulty}`);
    assert.ok(count(questions, 'cloze') >= 5, 'cloze');
    assert.ok(count(questions, 'mcq') >= 3, 'multiple choice');
    assert.ok(count(questions, 'order') >= 1, 'ordering');
    assert.ok(count(questions, 'text') >= (deep ? 3 : 2), 'written transformations');
    // A gap asks for a form, not for a whole example sentence.
    for (const q of questions.filter(item => item.type === 'cloze')) {
      assert.ok(!lesson.stepExamples.includes(q.text.replace(/\{\{\d+\}\}/, q.blanks[0][0])) || q.blanks[0][0].split(' ').length <= 3, q.id);
      assert.ok(!/Vervollständige das Beispiel/.test(q.i18n.de.prompt), q.id);
    }
    const examples = raw.lessonExamples[lesson.id].examples.length;
    if (deep) assert.equal(examples, 8, 'examples');
    else assert.ok(examples >= 6 && examples <= 8, `examples: ${examples}`);
  });
}
