// Structural checks for all content. Grammar correctness still needs a
// human reviewer; this catches broken references and malformed data.
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { stat } from 'node:fs/promises';
import { assembleContent, SAMPLE_AUDIO_URL, sampleAudioFile } from './assemble-content.js';
import { readingWords } from '../src/js/reading-words.js';
import { validateAdditionalModels, validateB2ModelTests, validateExamLevels, validateExamArchive, validateExamFeedback, validateModelTests } from './validate-model-tests.js';
import { validateWriting } from './validate-writing.js';
import { validateListening } from './validate-listening.js';

const LANGS = ['ar', 'de'];
const FRAME_KINDS = new Set(['main', 'sub', 'rel', 'inf', 'np', 'example']);
const ROLES = new Set(['vf', 'v', 'mf', 've', 'c', 'n', 'hl']);
const TYPES = new Set(['cloze', 'mcq', 'order', 'text']);
const PALETTES = new Set(['lilac', 'peach', 'mint', 'blue', 'pink', 'yellow', 'sky', 'sand', 'coral', 'teal']);
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const isText = value => typeof value === 'string' && value.length > 0 && value === value.trim();
const ticksBalanced = value => (String(value).match(/`/g) || []).length % 2 === 0;

export function validateContent(content) {
  const errors = [];
  const fail = (where, message) => errors.push(`${where}: ${message}`);
  const text = (where, value) => {
    if (!isText(value)) fail(where, 'must be non-empty text without surrounding spaces');
    else if (!ticksBalanced(value)) fail(where, 'unbalanced backticks');
  };
  const textList = (where, list, min = 1, max = 99) => {
    if (!Array.isArray(list) || list.length < min || list.length > max) return fail(where, `needs ${min}–${max} entries`);
    list.forEach((value, i) => text(`${where}[${i}]`, value));
  };
  const bilingual = (where, value) => LANGS.forEach(lang => text(`${where}.${lang}`, value?.[lang]));
  const table = (where, rows) => {
    if (rows === undefined || rows === null) return;
    if (!Array.isArray(rows) || rows.length < 2) return fail(where, 'table needs a header and at least one row');
    const width = rows[0].length;
    rows.forEach((row, i) => {
      if (!Array.isArray(row) || row.length !== width) fail(`${where}[${i}]`, `row must have ${width} cells`);
      else row.forEach((cell, j) => { if (typeof cell !== 'string') fail(`${where}[${i}][${j}]`, 'cell must be text'); });
    });
  };

  const levels = new Map((content.levels || []).map(level => [level.id, level]));
  if (!levels.size) fail('levels', 'no levels');

  const islands = new Map();
  for (const island of content.islands || []) {
    const where = `island ${island.id}`;
    if (!ID.test(island.id || '')) fail(where, 'invalid id');
    if (islands.has(island.id)) fail(where, 'duplicate id');
    islands.set(island.id, island);
    if (!PALETTES.has(island.palette)) fail(where, `unknown palette ${island.palette}`);
    for (const field of ['name', 'nickname', 'blurb']) for (const lang of LANGS) text(`${where}.${field}.${lang}`, island[field]?.[lang]);
    if (/\p{Script=Arabic}|\p{Bidi_Control}/u.test(island.name?.de || '')) fail(where, 'German name must use left-to-right text');
    for (const layout of ['wide', 'tall']) {
      const point = island.pos?.[layout];
      if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) fail(where, `pos.${layout} must be [x, y]`);
    }
  }
  const orders = [...islands.values()].map(island => island.order).sort((a, b) => a - b);
  if (orders.some((order, i) => order !== i + 1)) fail('islands', 'order must run 1…n without gaps');

  for (const badge of content.badges || []) {
    for (const field of ['name', 'text']) for (const lang of LANGS) text(`badge ${badge.id}.${field}.${lang}`, badge[field]?.[lang]);
  }

  const lessons = new Map();
  const questionIds = new Set();
  const placeholders = (value, at, where) => {
    if (typeof value === 'string') {
      if (/\bTODO\b|example\.org/.test(value)) fail(where, `unfinished placeholder at ${at}`);
    } else if (value && typeof value === 'object') {
      for (const [key, item] of Object.entries(value)) placeholders(item, at ? `${at}.${key}` : key, where);
    }
  };

  for (const lesson of content.lessons || []) {
    const where = `lesson ${lesson.id}`;
    placeholders(lesson, '', where);
    if (!ID.test(lesson.id || '')) fail(where, 'invalid id');
    if (lesson.file && lesson.file !== `${lesson.id}.json`) fail(where, `file name ${lesson.file} does not match the id`);
    if (lessons.has(lesson.id)) fail(where, 'duplicate id');
    lessons.set(lesson.id, lesson);

    const level = levels.get(lesson.level);
    if (!level) fail(where, `unknown level ${lesson.level}`);
    if (!islands.has(lesson.island)) fail(where, `unknown island ${lesson.island}`);
    if (!Number.isInteger(lesson.order) || lesson.order < 1) fail(where, 'order must be a positive integer');
    if (!Array.isArray(lesson.prereqs)) fail(where, 'prereqs must be a list');
    const lektion = lesson.source?.lektion;
    if (!Number.isInteger(lektion) || (level && (lektion < level.lektionen[0] || lektion > level.lektionen[1]))) fail(where, `source.lektion ${lektion} does not fit ${lesson.level}`);
    if (!['toc', 'sample'].includes(lesson.source?.kind)) fail(where, 'source.kind must be toc or sample');
    text(`${where}.emoji`, lesson.emoji);
    text(`${where}.german`, lesson.german);
    text(`${where}.example`, lesson.example);
    if (!Array.isArray(lesson.pattern) || lesson.pattern.length < 2 || lesson.pattern.length > 12 || !lesson.pattern.every(isText)) fail(where, 'pattern needs 2–12 tokens');
    if (!Array.isArray(lesson.frames) || !lesson.frames.length) fail(where, 'frames missing');
    else lesson.frames.forEach((frame, i) => {
      if (!FRAME_KINDS.has(frame.k)) fail(`${where}.frames[${i}]`, `unknown kind ${frame.k}`);
      if (!Array.isArray(frame.parts) || !frame.parts.length) fail(`${where}.frames[${i}]`, 'parts missing');
      else frame.parts.forEach(([role, value], j) => {
        if (!ROLES.has(role)) fail(`${where}.frames[${i}].parts[${j}]`, `unknown role ${role}`);
        if (!isText(value)) fail(`${where}.frames[${i}].parts[${j}]`, 'empty text');
      });
    });
    if ((String(lesson.pitfallPair).match(/ → /g) || []).length !== 1) fail(where, 'pitfallPair needs exactly one " → "');
    if (!Array.isArray(lesson.links) || lesson.links.length < 1 || lesson.links.length > 4) fail(where, 'links needs 1–4 URLs');
    else lesson.links.forEach((url, i) => { if (!/^https:\/\/\S+$/.test(url)) fail(`${where}.links[${i}]`, 'must be an https URL'); });

    const stepCount = lesson.stepExamples?.length;
    if (!Array.isArray(lesson.stepExamples) || stepCount < 3 || stepCount > 6) fail(where, 'stepExamples needs 3–6 entries');
    else lesson.stepExamples.forEach((value, i) => text(`${where}.stepExamples[${i}]`, value));

    for (const lang of LANGS) {
      const t = lesson.i18n?.[lang];
      const at = `${where}.i18n.${lang}`;
      if (!t) { fail(at, 'missing'); continue; }
      for (const field of ['title', 'lead', 'pitfall']) text(`${at}.${field}`, t[field]);
      if (lang === 'de' && /\p{Script=Arabic}|\p{Bidi_Control}/u.test(t.title || '')) fail(at, 'German title must use left-to-right text');
      if (!Array.isArray(t.steps) || t.steps.length !== stepCount) fail(at, `steps must have ${stepCount} entries`);
      else t.steps.forEach((step, i) => { text(`${at}.steps[${i}].text`, step.text); text(`${at}.steps[${i}].why`, step.why); });
      textList(`${at}.explain`, t.explain, 1, 3);
      textList(`${at}.recall`, t.recall, 2, 2);
      if (!Array.isArray(t.linkTitles) || t.linkTitles.length !== lesson.links?.length) fail(at, 'linkTitles must match links');
      else t.linkTitles.forEach((value, i) => text(`${at}.linkTitles[${i}]`, value));
      table(`${at}.table`, t.table);
    }
    text(`${where}.i18n.ar.translation`, lesson.i18n?.ar?.translation);

    const questions = lesson.questions || [];
    if (questions.length < 9 || questions.length > 12) fail(where, `needs 9–12 questions, has ${questions.length}`);
    for (const difficulty of [1, 2, 3]) if (!questions.some(q => q.difficulty === difficulty)) fail(where, `no question of difficulty ${difficulty}`);
    questions.forEach((q, i) => {
      const at = `question ${q.id}`;
      if (q.id !== `${lesson.id}-${i + 1}`) fail(at, `id must be ${lesson.id}-${i + 1}`);
      if (questionIds.has(q.id)) fail(at, 'duplicate id');
      questionIds.add(q.id);
      if (!TYPES.has(q.type)) fail(at, `unknown type ${q.type}`);
      if (![1, 2, 3].includes(q.difficulty)) fail(at, 'difficulty must be 1, 2 or 3');
      for (const lang of LANGS) {
        const t = q.i18n?.[lang];
        if (!t) { fail(at, `i18n.${lang} missing`); continue; }
        text(`${at}.${lang}.prompt`, t.prompt);
        text(`${at}.${lang}.explain`, t.explain);
        textList(`${at}.${lang}.hints`, t.hints, 1, 3);
        if (q.type === 'cloze') {
          const source = t.text ?? q.text;
          const marks = [...String(source).matchAll(/\{\{(\d+)\}\}/g)].map(m => Number(m[1]));
          if (!Array.isArray(q.blanks) || !q.blanks.length) fail(at, 'blanks missing');
          else {
            if (marks.join() !== q.blanks.map((_, n) => n + 1).join()) fail(at, `${lang} text must contain {{1}}…{{${q.blanks.length}}} in order`);
            q.blanks.forEach((variants, n) => {
              if (!Array.isArray(variants) || !variants.length || !variants.every(isText)) fail(`${at}.blanks[${n}]`, 'needs accepted answers');
            });
          }
        }
        if (q.type === 'mcq') {
          const options = t.options ?? q.options;
          const answer = t.answer ?? q.answer;
          if (!Array.isArray(options) || options.length < 2 || options.length > 5 || !options.every(isText)) fail(at, `${lang} options need 2–5 entries`);
          else if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) fail(at, `${lang} answer index out of range`);
        }
      }
      if (q.type === 'order') {
        if (!Array.isArray(q.items) || q.items.length < 3 || q.items.length > 10 || !q.items.every(isText)) fail(at, 'order needs 3–10 items');
        else if (new Set(q.items).size !== q.items.length) fail(at, 'order items must be distinct');
      }
      if (q.type === 'text') {
        text(`${at}.answer`, q.answer);
        if (q.context !== undefined) text(`${at}.context`, q.context);
      }
    });
  }

  const bookOrder = new Set();
  const bookChapters = [...levels.values()].flatMap(({ id, lektionen: [first, last] }) =>
    Array.from({ length: last - first + 1 }, (_, i) => ({ number: first + i, level: id })));
  if (!Array.isArray(content.roadmap) || content.roadmap.length !== bookChapters.length) fail('roadmap', 'must list every book chapter');
  for (const [i, chapter] of (Array.isArray(content.roadmap) ? content.roadmap : []).entries()) {
    const where = `roadmap chapter ${chapter?.chapter}`;
    const expected = bookChapters[i];
    if (chapter?.chapter !== expected?.number) fail(where, 'chapter is out of order');
    text(`${where}.title`, chapter?.title);
    if (chapter.route === 'model-exams' && chapter.level === expected?.level && chapter.lessons?.length === 0) continue;
    if (!Array.isArray(chapter?.lessons) || !chapter.lessons.length) {
      fail(where, 'must list its lessons in book order');
      continue;
    }
    for (const id of chapter.lessons) {
      if (lessons.get(id)?.source?.lektion !== chapter.chapter || lessons.get(id)?.level !== expected?.level) fail(where, `${id} does not belong to this chapter`);
      if (bookOrder.has(id)) fail(where, `${id} already appears in the roadmap`);
      bookOrder.add(id);
    }
  }
  for (const id of lessons.keys()) if (!bookOrder.has(id)) fail('roadmap', `missing lesson ${id}`);

  const decks = content.flashcards || {};
  const cardIds = new Set();
  for (const id of Object.keys(decks)) if (!lessons.has(id)) fail('flashcards', `unknown lesson ${id}`);
  for (const id of lessons.keys()) {
    const deck = decks[id];
    const where = `flashcards ${id}`;
    if (!deck || typeof deck !== 'object' || Array.isArray(deck) || !Object.keys(deck).length) {
      fail(where, 'needs a deck of recall cards');
      continue;
    }
    for (const [key, card] of Object.entries(deck)) {
      const at = `${where}/${key}`;
      const cardId = `card-${id}-${key}`;
      if (!ID.test(key) || ['recall', 'apply'].includes(key)) fail(at, 'needs a unique concept key distinct from legacy card keys');
      if (cardIds.has(cardId) || questionIds.has(cardId)) fail(at, `duplicate question id ${cardId}`);
      cardIds.add(cardId);
      if (!Array.isArray(card) || card.length !== 3) {
        fail(at, 'needs a German prompt, an Arabic prompt and a short answer');
        continue;
      }
      const [de, ar, answer] = card;
      text(`${at}.prompt.de`, de);
      text(`${at}.prompt.ar`, ar);
      if (typeof answer === 'string') {
        text(`${at}.answer`, answer);
        if (/[\p{Script=Arabic}`]/u.test(answer)) fail(at, 'shared answers must be unformatted German text or formulas');
      } else bilingual(`${at}.answer`, answer);
    }
  }

  for (const island of islands.values()) {
    const own = [...lessons.values()].filter(lesson => lesson.island === island.id).map(lesson => lesson.order).sort((a, b) => a - b);
    if (!own.length) fail(`island ${island.id}`, 'has no lessons');
    if (own.some((order, i) => order !== i + 1)) fail(`island ${island.id}`, `lesson order must run 1…${own.length}, found ${own.join(',')}`);
  }
  for (const lesson of lessons.values()) {
    for (const id of lesson.prereqs || []) {
      if (id === lesson.id) fail(`lesson ${lesson.id}`, 'lists itself as prerequisite');
      else if (!lessons.has(id)) fail(`lesson ${lesson.id}`, `unknown prerequisite ${id}`);
    }
  }
  const state = new Map();
  const visit = (id, trail) => {
    if (state.get(id) === 'done') return;
    if (state.get(id) === 'open') return fail(`lesson ${id}`, `prerequisite cycle ${[...trail, id].join(' → ')}`);
    state.set(id, 'open');
    for (const next of lessons.get(id)?.prereqs || []) if (lessons.has(next)) visit(next, [...trail, id]);
    state.set(id, 'done');
  };
  for (const id of lessons.keys()) visit(id, []);

  const study = content.lessonStudy || {};
  for (const id of Object.keys(study)) if (!lessons.has(id)) fail('lessonStudy', `unknown lesson ${id}`);
  for (const id of lessons.keys()) {
    const where = `lessonStudy.${id}`;
    const entry = study[id];
    if (!entry) { fail(where, 'missing'); continue; }
    bilingual(where, entry);
    bilingual(`${where}.task`, entry.task);
    bilingual(`${where}.hint`, entry.hint);
    text(`${where}.correct`, entry.correct);
    text(`${where}.alternative`, entry.alternative);
    if (entry.correct === entry.alternative) fail(where, 'examples must be distinct');
  }

  const validateItem = (where, item, ids) => {
    if (!ID.test(item.id || '') || ids.has(item.id)) fail(where, 'invalid or duplicate id');
    ids.add(item.id);
    bilingual(`${where}.title`, item.title);
    bilingual(`${where}.summary`, item.summary);
  };
  const lessonRefs = (where, ids, min) => {
    if (!Array.isArray(ids) || ids.length < min || new Set(ids).size !== ids.length || ids.some(id => !lessons.has(id))) {
      fail(where, `needs at least ${min} distinct lesson ids`);
    }
  };

  const practiceSetIds = new Set();
  const setCoverage = new Set();
  for (const set of content.practiceSets || []) {
    const where = `practice set ${set.id}`;
    validateItem(where, set, practiceSetIds);
    if (!set.id?.startsWith('set-')) fail(where, 'id must start with set-');
    lessonRefs(`${where}.lessons`, set.lessons, 2);
    if (Array.isArray(set.lessons)) for (const id of set.lessons) setCoverage.add(id);
    if (!Array.isArray(set.additionalQuestions) || new Set(set.additionalQuestions).size !== set.additionalQuestions.length) {
      fail(where, 'additional questions must be a list of distinct ids');
    } else {
      for (const id of set.additionalQuestions) if (!questionIds.has(id)) fail(where, `unknown question ${id}`);
    }
  }
  for (const id of lessons.keys()) if (!setCoverage.has(id)) fail('practice sets', `no set covers ${id}`);

  const readingIds = new Set();
  const glossary = new Map(Object.entries(content.readings?.glossary || {}));
  for (const [word, gloss] of glossary) text(`glossary.${word}`, gloss);
  for (const reading of content.readings?.texts || []) {
    const where = `reading ${reading.id}`;
    validateItem(where, reading, readingIds);
    lessonRefs(`${where}.lessons`, reading.lessons, 2);
    let words = 0;
    const paragraphs = Array.isArray(reading.paragraphs) ? reading.paragraphs : [];
    for (const [i, paragraph] of paragraphs.entries()) {
      bilingual(`${where}.paragraphs[${i}]`, paragraph);
      if (!isText(paragraph.de)) continue;
      for (const part of readingWords(paragraph.de, glossary)) {
        if (part.gloss !== undefined) {
          words++;
          text(`${where} gloss for ${part.text}`, part.gloss);
          if (!/\p{Script=Arabic}/u.test(part.gloss)) fail(where, `missing Arabic meaning for ${part.text}`);
        } else if (/[{}]/.test(part.text)) fail(where, 'malformed word annotation');
      }
    }
    if (words < 190) fail(where, 'needs at least 190 German words');
    const checks = Array.isArray(reading.checks) ? reading.checks : [];
    if (checks.length < 2) fail(where, 'needs at least two comprehension checks');
    for (const [i, check] of checks.entries()) {
      bilingual(`${where}.checks[${i}].prompt`, check.prompt);
      bilingual(`${where}.checks[${i}].answer`, check.answer);
    }
  }
  if (readingIds.size < 3) fail('readings', 'needs at least three B1 texts');

  const sprachIds = new Set();
  const formats = new Map([[1, new Set()], [2, new Set()]]);
  for (const set of content.sprachbausteine || []) {
    const where = `Sprachbausteine ${set.id}`;
    validateItem(where, set, sprachIds);
    if (![1, 2, 3].includes(set.difficulty)) fail(where, 'unknown difficulty');
    formats.get(set.bank ? 2 : 1).add(set.difficulty);
    textList(`${where}.paragraphs`, set.paragraphs, 2);
    const paragraphs = Array.isArray(set.paragraphs) ? set.paragraphs : [];
    const marks = [...paragraphs.join('\n').matchAll(/\{(\d+)\}/g)].map(match => Number(match[1]));
    if (marks.join() !== '1,2,3,4,5,6,7,8,9,10') fail(where, 'must use {1} through {10} once, in order');
    if (!Array.isArray(set.gaps) || set.gaps.length !== 10) { fail(where, 'needs exactly ten gaps'); continue; }
    if (set.bank) {
      textList(`${where}.bank`, set.bank, 15, 15);
      if (!Array.isArray(set.bank) || new Set(set.bank).size !== 15 || new Set(set.gaps.map(gap => gap.answer)).size !== 10) fail(where, 'bank entries and answers must be distinct');
    }
    for (const [i, gap] of set.gaps.entries()) {
      const at = `${where}.gaps[${i}]`;
      text(`${at}.answer`, gap.answer);
      bilingual(`${at}.explain`, gap.explain);
      if (gap.lesson && !lessons.has(gap.lesson)) fail(at, `unknown lesson ${gap.lesson}`);
      const options = set.bank || gap.options;
      if (!set.bank) {
        textList(`${at}.options`, options, 3, 3);
        if (Array.isArray(options) && new Set(options).size !== 3) fail(at, 'choices must be distinct');
      }
      if (!Array.isArray(options) || !options.includes(gap.answer)) fail(at, 'answer is missing from choices');
    }
  }
  for (const [part, difficulties] of formats) if (difficulties.size < 2) fail('Sprachbausteine', `part ${part} needs multiple difficulties`);
  const learning = content.learning || {};
  for (const id of lessons.keys()) bilingual(`learning.outcomes.${id}`, learning.outcomes?.[id]);
  for (const id of islands.keys()) {
    const task = learning.islands?.[id];
    const where = `learning.islands.${id}`;
    bilingual(where, task);
    text(`${where}.model`, task?.model);
    if (lessons.get(task?.lesson)?.island !== id) fail(where, 'needs a lesson from this island');
    if (task?.reading && !readingIds.has(task.reading)) fail(where, 'unknown contextual reading');
  }
  for (const [id, entry] of Object.entries(learning.pilot || {})) {
    const where = `learning.pilot.${id}`;
    if (!lessons.get(id)?.questions.slice(2).some(q => q.id === entry.retry)) fail(where, 'retry must differ from the opening questions');
    const q = entry.transfer;
    const marks = [...(q?.text || '').matchAll(/\{\{(\d+)\}\}/g)].map(match => Number(match[1]));
    if (q?.type !== 'cloze' || !marks.length || marks.join() !== q.blanks?.map((_, i) => i + 1).join()) fail(where, 'invalid delayed cloze');
    for (const blank of q?.blanks || []) textList(where, blank);
    for (const lang of LANGS) {
      text(where, q?.i18n?.[lang]?.prompt);
      text(where, q?.i18n?.[lang]?.explain);
      textList(where, q?.i18n?.[lang]?.hints);
    }
  }
  const sample = learning.examSample;
  if (!content.modelTests?.models?.some(model => model.id === sample?.model)) fail('exam sample', 'unknown model');
  textList('exam sample writing', sample?.writingReply);
  textList('exam sample speaking', sample?.speaking, 3, 3);
  const listening = sample?.listening;
  text('exam sample transcript', listening?.transcript);
  if (listening?.audio !== SAMPLE_AUDIO_URL && !listening?.audio?.startsWith('data:audio/mpeg;base64,')) {
    fail('exam sample', 'needs the packaged or embedded MP3 recording');
  }
  if (!Array.isArray(listening?.items) || !listening.items.length) fail('exam sample', 'needs listening items');
  for (const item of listening?.items || []) {
    text('exam sample listening item', item.prompt);
    if (!['true', 'false'].includes(item.answer) || !listening.transcript?.includes(item.quote)) {
      fail('exam sample listening item', 'needs a key and a quote from the transcript');
    }
  }
  validateTrainer(content.listenTrainer, content.learning, fail, text, textList, bilingual);
  validateFlash(content.flashDecks, fail, text, bilingual);
  // More examples per lesson (content/lesson-examples/).
  const lessonIds = new Set(content.lessons.map(lesson => lesson.id));
  for (const [id, extra] of Object.entries(content.lessonExamples || {})) {
    const where = `lesson examples ${id}`;
    const lesson = content.lessons.find(item => item.id === id);
    if (!lessonIds.has(id)) { fail(where, 'unknown lesson'); continue; }
    if (!Array.isArray(extra.steps) || extra.steps.length !== lesson.stepExamples.length) fail(where, 'needs one translation per step example ("" for word lists)');
    else extra.steps.forEach((value, i) => { if (typeof value !== 'string' || value !== value.trim()) fail(`${where}.steps[${i}]`, 'must be text'); });
    if (!Array.isArray(extra.examples) || extra.examples.length < 4 || extra.examples.length > 10) fail(where, 'needs 4–10 examples');
    for (const [i, pair] of (extra.examples || []).entries()) {
      if (!Array.isArray(pair) || pair.length !== 2) { fail(`${where}.examples[${i}]`, 'is [German, Arabic]'); continue; }
      text(`${where}.examples[${i}]`, pair[0]);
      text(`${where}.examples[${i}]`, pair[1]);
      if ((pair[0].match(/\*/g) || []).length % 2 || !pair[0].includes('*')) fail(`${where}.examples[${i}]`, 'needs balanced *marks* around the rule');
    }
    if (extra.table) {
      if (lesson.i18n.de.table || lesson.i18n.ar.table) fail(where, 'the lesson already has a table');
      for (const lang of LANGS) table(`${where}.table.${lang}`, extra.table[lang]);
    }
  }
  for (const id of lessonIds) if (!content.lessonExamples?.[id]) fail(`lesson ${id}`, 'has no extra examples in content/lesson-examples/');
  return errors.concat(validateModelTests(content.modelTests), validateExamFeedback(content.examFeedback, content.modelTests, content.lessons),
    validateAdditionalModels(content.additionalModelTests, content.modelTests?.models.map(model => model.id)),
    validateB2ModelTests(content.b2ModelTests, [...(content.modelTests?.models ?? []), ...(content.additionalModelTests ?? [])].map(model => model.id), content.examArchive),
    validateExamLevels(content.examLevels, ['B1', 'B2']),
    validateExamArchive(content.examArchive, content.examArchiveReviews), validateWriting(content.writingCourse),
    validateListening(content.listeningCourse, content.listeningTimings),
    validateListening(content.listeningB2Course, content.listeningB2Timings, { level: 'B2' }));
}

// Listening trainer: unique ids, levels, every option and quote in place.
const LISTEN_LEVELS = new Set(['A2', 'B1', 'B2']);
const LISTEN_TAGS = new Set(['zahl', 'frage', 'trennbar', 'kompositum', 'perfekt', 'nebensatz', 'passiv', 'konjunktiv']);
const TEXT_KINDS = new Set(['announcement', 'phone', 'dialogue', 'voicemail', 'radio', 'podcast', 'discussion']);

function validateTrainer(listening, learning, fail, text, textList, bilingual) {
  if (!listening) return fail('listening trainer', 'missing content/listening-trainer.json');
  const ids = new Set();
  const unique = (where, id) => {
    if (!ID.test(id || '')) fail(where, 'needs a lowercase id');
    else if (ids.has(id)) fail(where, `duplicate id ${id}`);
    ids.add(id);
  };
  const level = (where, value) => { if (!LISTEN_LEVELS.has(value)) fail(where, 'level must be A2, B1 or B2'); };
  for (const clip of listening.clips || []) {
    const where = `listening clip ${clip.id}`;
    unique(where, clip.id);
    level(where, clip.level);
    text(where, clip.de);
    text(where, clip.ar);
    if (!Array.isArray(clip.tags) || clip.tags.some(tag => !LISTEN_TAGS.has(tag))) fail(where, 'unknown tag');
  }
  for (const contrast of listening.contrasts || []) {
    const where = `listening contrast ${contrast.id}`;
    unique(where, contrast.id);
    for (const lang of LANGS) { text(where, contrast[lang]?.title); text(where, contrast[lang]?.tip); }
    if (!Array.isArray(contrast.pairs) || contrast.pairs.length < 3) fail(where, 'needs at least three pairs');
    for (const pair of contrast.pairs || []) {
      if (!Array.isArray(pair) || pair.length !== 2 || pair[0] === pair[1]) fail(where, 'each pair needs two different words');
      else textList(where, pair, 2, 2);
    }
  }
  for (const item of listening.predict || []) {
    const where = `listening ending ${item.id}`;
    unique(where, item.id);
    level(where, item.level);
    text(where, item.start);
    textList(where, item.options, 3, 3);
    if (!Number.isInteger(item.answer) || !item.options?.[item.answer]) fail(where, 'answer must point to an option');
    bilingual(where, item);
  }
  for (const [key, rule] of Object.entries(listening.rules || {})) bilingual(`listening rule ${key}`, rule);
  for (const item of listening.casual || []) {
    const where = `listening casual ${item.id}`;
    unique(where, item.id);
    level(where, item.level);
    text(where, item.spoken);
    textList(where, item.options, 3, 3);
    if (!listening.rules?.[item.rule]) fail(where, 'unknown rule');
  }
  for (const item of listening.texts || []) {
    const where = `listening text ${item.id}`;
    unique(where, item.id);
    level(where, item.level);
    if (!TEXT_KINDS.has(item.kind)) fail(where, 'unknown kind');
    bilingual(`${where} title`, item.title);
    bilingual(`${where} situation`, item.situation);
    if (item.recording && item.recording !== 'examSample') fail(where, 'unknown recording');
    if (item.recording && !learning?.examSample?.listening?.audio) fail(where, 'recording is missing');
    if (!Array.isArray(item.lines) || !item.lines.length) fail(where, 'needs lines');
    for (const line of item.lines || []) {
      if (!Array.isArray(line) || line.length !== 2 || !/^[A-D]$/.test(line[0])) fail(where, 'each line is [speaker A–D, text]');
      else text(where, line[1]);
    }
    textList(`${where} gist`, item.gist?.options, 3, 3);
    if (!Number.isInteger(item.gist?.answer) || !item.gist.options?.[item.gist.answer]) fail(where, 'gist answer must point to an option');
    if (!Array.isArray(item.items) || item.items.length < 3) fail(where, 'needs at least three statements');
    for (const statement of item.items || []) {
      text(where, statement.prompt);
      if (!['true', 'false'].includes(statement.answer)) fail(where, 'answer must be true or false');
      if (!item.lines?.some(([, line]) => line.includes(statement.quote))) fail(where, `quote not in the text: ${statement.quote}`);
    }
    for (const [word, meaning] of Object.entries(item.words || {})) { text(where, word); text(where, meaning); }
  }
  if ((listening.clips || []).length < 30) fail('listening', 'needs at least 30 dictation clips');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const content = await assembleContent();
  const errors = validateContent(content);
  const recording = await stat(sampleAudioFile).catch(() => null);
  if (!recording?.isFile() || !recording.size) errors.push('exam sample: listening-petra.mp3 is missing or empty');
  const questionCount = content.lessons.reduce((sum, lesson) => sum + lesson.questions.length, 0);
  if (errors.length) {
    for (const error of errors) console.error(`✗ ${error}`);
    console.error(`\n${errors.length} problem(s) in ${content.lessons.length} lessons.`);
    process.exitCode = 1;
  } else {
    const cardCount = Object.values(content.flashcards).reduce((sum, deck) => sum + Object.keys(deck).length, 0);
    console.log(`✓ ${content.islands.length} islands, ${content.lessons.length} lessons, ${cardCount} recall cards, ${questionCount} core questions and ${Object.keys(content.lessonStudy).length} extra questions, ${content.practiceSets.length} practice sets, ${content.readings.texts.length} readings, ${content.sprachbausteine.length} Sprachbausteine sets. Content version ${content.version}.`);
  }
}

// Karteikarten: one file per level, unique deck and card ids, every card
// with German, Arabic and the fields its kind needs.
function validateFlash(files, fail, text, bilingual) {
  const FLASH_KINDS = new Set(['vocab', 'verbs', 'grammar', 'phrases']);
  const FLASH_TONES = new Set(['rose', 'lime', 'amber', 'sky', 'violet', 'teal', 'indigo', 'orange', 'pink', 'slate']);
  if (!Array.isArray(files) || files.length !== 5) return fail('flashcards', 'needs content/karten/a1.json … c1.json');
  const decks = new Set();
  const cardIds = new Set();
  const slug = value => String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
  files.forEach((file, i) => {
    if (file.level !== ['A1', 'A2', 'B1', 'B2', 'C1'][i]) fail(`flashcards ${i}`, 'files must be A1, A2, B1, B2, C1 in order');
    for (const deck of file.decks || []) {
      const where = `flashcard deck ${deck.id}`;
      if (!ID.test(deck.id || '') || decks.has(deck.id) || deck.id.startsWith('b1-insel-')) fail(where, 'needs a unique lowercase id');
      decks.add(deck.id);
      if (!FLASH_KINDS.has(deck.kind)) fail(where, 'unknown kind');
      if (!FLASH_TONES.has(deck.tone)) fail(where, 'unknown tone');
      text(where, deck.emoji);
      bilingual(`${where} title`, deck.title);
      if (!Array.isArray(deck.cards) || deck.cards.length < 8) fail(where, 'needs at least eight cards');
      for (const card of deck.cards || []) {
        if (!Array.isArray(card) || card.length !== 4) { fail(where, 'each card is [German, Arabic, extra, example]'); continue; }
        const [de, ar, extra, example] = card;
        text(where, de);
        text(where, ar);
        if (deck.kind === 'grammar') text(`${where} answer`, extra);
        if (typeof extra !== 'string' || typeof example !== 'string') fail(where, `${de}: extra and example must be text`);
        if (deck.kind === 'vocab' && example && !example.trim()) fail(where, `${de}: empty example`);
        const id = `${deck.id}~${slug(de)}`;
        if (cardIds.has(id)) fail(where, `duplicate card ${de}`);
        cardIds.add(id);
      }
    }
  });
}
