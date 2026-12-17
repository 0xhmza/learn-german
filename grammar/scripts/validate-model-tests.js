import { TAGS, examChoices, hasInlineGaps, isAnswerable, isListening, isMatching, isScorable, objectiveParts, partOf } from '../src/js/engine/model-exams.js';
import { examFeedback } from '../src/js/engine/exam-feedback.js';
import { CEFR } from '../src/js/cefr.js';

const sections = [
  ['lesen-1', 1, 5], ['lesen-2', 6, 10], ['lesen-3', 11, 20],
  ['sprache-1', 21, 30], ['sprache-2', 31, 40],
  ['hoeren-1', 41, 45], ['hoeren-2', 46, 55], ['hoeren-3', 56, 60], ['schreiben', 0, -1]
];
const hasText = value => typeof value === 'string' && value.trim().length > 0;
const hasLines = value => Array.isArray(value) && value.length > 0 && value.every(hasText);
const hasOnly = (object, fields) => Object.keys(object).every(field => fields.includes(field));
const numbered = (items, start, end) => Array.isArray(items)
  && items.length === end - start + 1 && items.every((item, index) => item.number === start + index);

function validateItems(errors, label, part, items) {
  const used = new Set();
  for (const item of items) {
    const question = `${label}/${item.number}`;
    const choices = examChoices(part, item);
    if (!hasOnly(item, ['number', 'prompt', 'choices', 'answer']) || !isAnswerable(part, item)
        || Object.entries(choices).some(([code, value]) => code !== 'x' && !hasText(value))) {
      errors.push(`${question} has incomplete exercise content`);
    }
    if (isListening(part)) {
      if (Object.hasOwn(item, 'answer')) errors.push(`${question} must be ungraded`);
      continue;
    }
    if (!isScorable(part, item)) errors.push(`${question} needs a valid answer`);
    if (isMatching(part) && item.answer !== 'x' && used.has(item.answer)) errors.push(`${question} reuses a matching answer`);
    used.add(item.answer);
  }
}

function validWriting(writing) {
  return writing && hasOnly(writing, ['intro', 'greeting', 'body', 'closing', 'instruction', 'points', 'notes'])
    && [writing.intro, writing.greeting, writing.instruction].every(hasText)
    && [writing.body, writing.closing, writing.points, writing.notes].every(hasLines)
    && writing.points.length === 4;
}

export function validateModelTests(data) {
  if (data?.schemaVersion !== 2 || !Array.isArray(data.models) || data.models.length !== 17
      || !hasOnly(data, ['schemaVersion', 'models'])) return ['Invalid telc model-test dataset'];
  const errors = [];
  const ids = new Set();
  const titles = { ar: new Set(), de: new Set() };
  for (const [index, model] of data.models.entries()) {
    if (!/^[a-z0-9-]+$/.test(model.id) || ids.has(model.id) || model.number !== index + 1
        || !hasOnly(model, ['id', 'number', 'title', 'sections'])) errors.push(`Invalid model entry ${model.id}`);
    ids.add(model.id);
    for (const [lang, names] of Object.entries(titles)) {
      const title = model.title?.[lang];
      if (!hasText(title) || names.has(title)) errors.push(`${model.id} has a missing or repeated ${lang} title`);
      names.add(title);
    }
    if (!Array.isArray(model.sections) || model.sections.map(part => part.id).join() !== sections.map(([id]) => id).join()) {
      errors.push(`${model.id} has invalid section order`);
      continue;
    }
    for (const [partIndex, part] of model.sections.entries()) {
      const label = `${model.id}/${part.id}`;
      const [, start, end] = sections[partIndex];
      const fields = part.id === 'schreiben' ? ['id', 'writing', 'items'] : ['id', 'passage', 'choices', 'ads', 'items', 'variants'];
      if (!hasOnly(part, fields)) errors.push(`${label} has unexpected metadata`);
      if (!numbered(part.items, start, end)) {
        errors.push(`${label} has unexpected question numbers`);
        continue;
      }
      if (['lesen-2', 'sprache-1', 'sprache-2'].includes(part.id)
          && !hasLines(part.passage)) errors.push(`${label} needs a passage`);
      if (part.id === 'schreiben' && !validWriting(part.writing)) errors.push(`${label} needs a complete writing prompt`);
      if (part.id.startsWith('sprache-')) {
        const gaps = [...(part.passage || []).join(' ').matchAll(/\{(\d+)\}/g)].map(match => Number(match[1]));
        if (gaps.length !== 10 || gaps.some((n, i) => n !== start + i)) errors.push(`${label} has invalid gap markers`);
      }
      if (part.id === 'lesen-3') {
        if (!Array.isArray(part.ads) || part.ads.map(ad => ad.code).join('') !== 'abcdefghijkl'
            || part.ads.some(ad => !hasOnly(ad, ['code', 'title', 'text']) || !hasText(ad.title) || !hasText(ad.text))) {
          errors.push(`${label} needs twelve ads with codes A to L`);
          continue;
        }
      }
      validateItems(errors, label, part, part.items);
      for (const variant of part.variants || []) {
        if (!hasOnly(variant, ['items']) || !numbered(variant.items, start, end)) errors.push(`${label} has an invalid extra exercise`);
        else validateItems(errors, `${label}/extra`, part, variant.items);
      }
    }
  }
  return errors;
}

export function validateExamFeedback(data, models, lessons) {
  const errors = [];
  const known = new Set(lessons.map(lesson => lesson.id));
  for (const [id, guide] of Object.entries(data?.guides ?? {})) {
    if (known.has(id) || !/^[a-z-]+$/.test(id) || !hasLines(guide.title) || guide.title.length !== 2 ||
        !Array.isArray(guide.steps) || guide.steps.length < 2 || guide.steps.some(step => !hasLines(step) || step.length !== 3)) {
      errors.push(`Invalid short grammar lesson ${id}`);
    }
    known.add(id);
  }
  for (const model of models?.models ?? []) {
    for (const section of model.sections.filter(part => ['sprache-1', 'sprache-2'].includes(part.id))) {
      for (const item of section.items) {
        const reason = examFeedback(data, model.id, section.id, item.number);
        if (!reason || !known.has(reason.lesson) || !hasText(reason.de) || !hasText(reason.ar)) {
          errors.push(`${model.id}/${section.id}/${item.number} needs a bilingual explanation and a lesson`);
        }
      }
    }
  }
  return errors;
}

function validateObjectiveSection(errors, label, section, { audited = false } = {}) {
  // Recorded scenes are checked with the listening course.
  if (section.scene) {
    if (!isListening(section) || !/^b2-hoercheck-[a-z]+$/.test(section.scene) || section.items) errors.push(`${label} has an invalid listening scene`);
    return;
  }
  const first = section.items?.[0]?.number;
  const [start, end, codes] = audited ? objectiveParts[section.id] : [first, first + (section.items?.length ?? 0) - 1];
  if (!Number.isInteger(start) || start < 1 || !numbered(section.items, start, end)) return errors.push(`${label} has invalid question numbers`);
  if (section.format && !['choice', 'match', 'gap-choice', 'gap-bank', 'true-false'].includes(section.format)) errors.push(`${label} has an unknown format`);
  if (hasInlineGaps(section)) {
    const gaps = [...(section.passage ?? []).join(' ').matchAll(/\{(\d+)\}/g)].map(match => Number(match[1]));
    if (gaps.join() !== section.items.map(item => item.number).join()) errors.push(`${label} has invalid text gaps`);
  }
  if (!section.worksheet && ['lesen-1', 'lesen-2'].includes(section.id) && !hasLines(section.passage)) errors.push(`${label} is missing a reading passage`);
  if (section.ads && (section.ads.some(ad => !hasText(ad.code) || !hasText(ad.title) || !hasText(ad.text)) ||
    new Set(section.ads.map(ad => ad.code)).size !== section.ads.length)) errors.push(`${label} has an incomplete listing bank`);
  const used = new Set();
  for (const item of section.items) {
    const id = `${label}/${item.number}`;
    const choices = examChoices(section, item);
    if ((codes && Object.keys(choices).join('') !== codes) || !isAnswerable(section, item) ||
        (!section.worksheet && Object.entries(choices).some(([code, value]) => code !== 'x' && !hasText(value)))) errors.push(`${id} has invalid choices or text`);
    if (audited && !['verified', 'disputed'].includes(item.answerStatus)) errors.push(`${id} is missing an audit status`);
    if (!hasText(item.explain)) errors.push(`${id} needs an explanation`);
    if (item.printedAnswer && !Object.hasOwn(choices, item.printedAnswer)) errors.push(`${id} has an invalid printed answer`);
    if (item.answerStatus === 'disputed') {
      if (item.answer != null || !item.printedAnswer) errors.push(`${id} must remain outside the score`);
      continue;
    }
    if (!isScorable(section, item) || (isMatching(section) && item.answer !== 'x' && used.has(item.answer))) errors.push(`${id} has an invalid or repeated answer`);
    used.add(item.answer);
  }
}

export function validateAdditionalModels(models = [], reserved = []) {
  const errors = [];
  const ids = new Set(reserved);
  for (const model of models) {
    const label = model.id;
    if (!/^[a-z0-9-]+$/.test(label) || ids.has(label) || !CEFR.some(level => level.id === model.level) ||
      !Number.isSafeInteger(model.number) || model.number < 1 || !hasText(model.title?.de) || !hasText(model.title?.ar)) errors.push(`Invalid exam ${label}`);
    ids.add(label);
    const parts = new Set();
    for (const section of model.sections ?? []) {
      const part = `${label}/${section.id}`;
      if (parts.has(section.id)) errors.push(`Duplicate section ${part}`);
      parts.add(section.id);
      if (!TAGS.includes(section.tag)) errors.push(`${part} needs a tag`);
      if (Object.hasOwn(objectiveParts, section.id)) validateObjectiveSection(errors, part, section);
      else if (section.id === 'schreiben') {
        const { words, example, ...prompt } = section.writing ?? {};
        if (!validWriting(prompt, null) || !Number.isSafeInteger(words) || words < 1 || !hasLines(example)) errors.push(`Incomplete writing prompt ${part}`);
      } else if (section.id === 'sprechen') {
        if (!section.speaking?.length || section.speaking.some(task => !hasText(task.title) || !hasText(task.prompt))) errors.push(`Incomplete speaking prompt ${part}`);
      } else errors.push(`Unknown section ${part}`);
    }
    if (!parts.size) errors.push(`Exam ${label} needs sections`);
  }
  return errors;
}

export function validateExamArchive(archive, reviews = {}) {
  if (!Number.isSafeInteger(archive?.sourcePages) || !Array.isArray(archive.sections)) return ['Invalid exam archive'];
  const errors = [];
  const seen = new Set();
  const versions = new Map();
  const addPage = page => {
    if (!Number.isInteger(page) || page < 1 || page > archive.sourcePages || seen.has(page)) errors.push(`Invalid or repeated PDF page ${page}`);
    seen.add(page);
  };
  addPage(archive.indexPage);
  if (archive.sections.map(group => group.id).join() !== Object.keys(objectiveParts).join()) errors.push('Archive sections are out of order');
  for (const group of archive.sections) {
    addPage(group.overview);
    for (const entry of group.exercises ?? []) {
      const key = `${group.id}/${entry.label}`;
      if (!/^\d+[a-z]?$/.test(entry.label) || versions.has(key) || !entry.pages?.length) errors.push(`Invalid archive entry ${key}`);
      versions.set(key, entry);
      for (const page of entry.pages ?? []) addPage(page);
    }
    for (const entry of group.exercises ?? []) {
      if (entry.related && (!versions.has(`${group.id}/${entry.related}`) || entry.related === entry.label)) errors.push(`Invalid related variant for ${group.id}/${entry.label}`);
    }
  }
  if (seen.size !== archive.sourcePages) errors.push('Archive index does not cover all PDF pages');
  for (const [key, review] of Object.entries(reviews)) {
    const section = review.section;
    if (!versions.has(key) || !hasText(review.title) || section?.id !== key.split('/')[0] ||
        !Object.hasOwn(objectiveParts, section.id) || !section.source?.length ||
        section.source.some(page => !seen.has(page)) || !versions.get(key).pages.every(page => section.source.includes(page))) {
      errors.push(`Invalid reviewed archive entry ${key}`);
      continue;
    }
    if (section.worksheet && (!section.worksheet.pages?.length ||
      section.worksheet.pages.some(page => !Number.isInteger(page) || page < 1 ||
        (section.worksheet.edition === 'official' ? page < 8 || page > 16 : !section.source.includes(page))))) {
      errors.push(`Invalid worksheet pages for ${key}`);
    }
    if (section.audio && (!isListening(section) || section.audio !== `/exam-archive/audio/${section.id}.mp3`)) errors.push(`Invalid audio source for ${key}`);
    validateObjectiveSection(errors, key, section, { audited: true });
  }
  return errors;
}

export function validateExamLevels(levels, available) {
  const errors = [];
  for (const level of available) {
    const info = levels?.[level];
    if (!hasText(info?.title) || ![info.official, info.mock].every(url => /^https:\/\/www\.telc\.net\//.test(url)) ||
        !['read', 'hear', 'write', 'speak', 'prepare'].every(key => Number.isSafeInteger(info.minutes?.[key]))) errors.push(`Exam level ${level} is incomplete`);
  }
  return errors;
}

// The telc Deutsch B2 model tests, merged from 64 partial ones (`from`):
// Sprachbausteine 2 and Schreiben, some of them with a second version, and a
// pointer to a sheet of the local archive for every other part.
const B2_EXAMS = 32;
const B2_SOURCES = 64;
const B2_PARTS = ['lesen-1', 'lesen-2', 'lesen-3', 'sprache-1', 'sprache-2', 'hoeren-1', 'hoeren-2', 'hoeren-3', 'schreiben'];
const B2_TAGS = TAGS.filter(tag => tag !== 'original');
const B2_WHY = ['telc-design', 'telc-footer', 'klett-book', 'klett-imprint', 'langenscheidt', 'sutor', 'brieftraining', 'teacher', 'b1-book', 'candidates'];

function validateOrigin(errors, label, section) {
  const origin = section.origin;
  if (!B2_TAGS.includes(section.tag) || !origin || !hasOnly(origin, ['sources', 'reported'])) return errors.push(`${label} needs a tag and an origin`);
  for (const source of origin.sources ?? []) {
    if (!hasOnly(source, ['tag', 'publisher', 'why', 'pages']) || !B2_TAGS.includes(source.tag) || !hasText(source.publisher) || !B2_WHY.includes(source.why)
        || !Array.isArray(source.pages) || source.pages.some(page => !Number.isInteger(page))) errors.push(`${label} has an invalid origin source`);
  }
  const { reported } = origin;
  if (reported && (!hasOnly(reported, ['count', 'years', 'files']) || !Number.isInteger(reported.count) || reported.count < 1
      || !Array.isArray(reported.years) || !hasLines(reported.files))) errors.push(`${label} has an invalid list of collections`);
  if (!origin.sources?.length && !reported) errors.push(`${label} has no origin`);
}

export function validateB2ModelTests(data, reserved = [], archive = null) {
  if (data?.schemaVersion !== 4 || data.level !== 'B2' || !Array.isArray(data.models) || data.models.length !== B2_EXAMS
      || !hasOnly(data, ['schemaVersion', 'level', 'models'])) return ['Invalid telc B2 model-test dataset'];
  const errors = [];
  const ids = new Set(reserved);
  const sheets = new Set();
  const origins = { 'sprache-2': new Set(), schreiben: new Set() };
  for (const [index, model] of data.models.entries()) {
    const label = model.id;
    // Number 1 is the original practice set.
    if (label !== `b2-telc-${String(index + 2).padStart(2, '0')}` || ids.has(label) || model.number !== index + 2 || model.level !== 'B2' || model.pack !== 'b2-model-tests'
        || !hasOnly(model, ['id', 'number', 'level', 'pack', 'title', 'sections']) || !hasText(model.title?.de) || !hasText(model.title?.ar)) {
      errors.push(`Invalid model entry ${label}`);
    }
    ids.add(label);
    const order = model.sections?.filter(part => !part.part).map(part => part.id).join();
    if (order !== B2_PARTS.join() || model.sections.some((part, i) => part.part && (part.id !== `${part.part}-b` || model.sections[i - 1]?.id !== part.part))) {
      errors.push(`${label} has invalid section order`);
      continue;
    }
    for (const part of model.sections) {
      const where = `${label}/${part.id}`;
      const kind = partOf(part);
      if (part.placeholder) {
        const sheet = `${part.id}/${part.sheet}`;
        if (!hasOnly(part, ['id', 'placeholder', 'sheet', 'tag', 'items']) || part.placeholder !== true || part.items?.length !== 0 || !B2_TAGS.includes(part.tag)) errors.push(`${where} is an invalid placeholder`);
        if (origins[kind]) errors.push(`${where} must be filled in every model test`);
        const entry = archive?.sections.find(group => group.id === part.id)?.exercises.find(exercise => exercise.label === part.sheet);
        if (sheets.has(sheet) || (archive && (!entry || entry.status === 'partial'))) errors.push(`${where} needs its own complete archive sheet`);
        sheets.add(sheet);
        continue;
      }
      // Written for this platform: the same rules as the practice set.
      if (!origins[kind] && part.tag === 'original' && Object.hasOwn(objectiveParts, part.id) && !isListening(part)) {
        const [first, last] = objectiveParts[part.id];
        if (!hasOnly(part, ['id', 'tag', 'passage', 'choices', 'ads', 'items']) || !numbered(part.items, first, last)) errors.push(`${where} is not a complete original part`);
        else validateObjectiveSection(errors, where, part);
        continue;
      }
      if (!origins[kind]) {
        errors.push(`${where} is not available yet and must be a placeholder`);
        continue;
      }
      if (!/^b2-test-\d{2}$/.test(part.from) || origins[kind].has(part.from)) errors.push(`${where} needs the id of the test it came from`);
      origins[kind].add(part.from);
      if (kind === 'schreiben') {
        const { words, ...writing } = part.writing ?? {};
        const fields = ['intro', 'greeting', 'body', 'closing', 'instruction', 'points', 'notes'];
        if (!hasOnly(part, ['id', 'part', 'from', 'writing', 'items', 'tag', 'origin']) || part.items?.length !== 0
            || !hasOnly(writing, fields) || !hasText(writing.intro) || !hasText(writing.instruction) || typeof writing.greeting !== 'string'
            || !hasLines(writing.body) || !Array.isArray(writing.closing) || writing.closing.some(line => !hasText(line))
            || !hasLines(writing.points) || writing.points.length < 3 || writing.points.length > 5 || !hasLines(writing.notes)
            || !Number.isSafeInteger(words) || words < 50) errors.push(`${where} needs a complete writing prompt`);
        validateOrigin(errors, where, part);
        continue;
      }
      if (!hasOnly(part, ['id', 'part', 'from', 'passage', 'choices', 'items', 'tag', 'origin', 'partialBank'])) errors.push(`${where} has unexpected metadata`);
      const codes = Object.keys(part.choices ?? {});
      const full = codes.length === 15 && codes.join('') === 'abcdefghijklmno';
      if (!hasLines(part.passage) || codes.some(code => !/^[a-o]$/.test(code) || !hasText(part.choices[code]))
          || codes.length < 8 || (part.partialBank === true ? full : !full)) errors.push(`${where} has an invalid text or word list`);
      const gaps = [...(part.passage ?? []).join(' ').matchAll(/\{(\d+)\}/g)].map(match => Number(match[1]));
      if (gaps.length !== 10 || gaps.some((n, i) => n !== 31 + i)) errors.push(`${where} has invalid gap markers`);
      if (!numbered(part.items, 31, 40)) errors.push(`${where} has unexpected question numbers`);
      const used = new Set();
      let scored = 0;
      for (const item of part.items ?? []) {
        if (item.answerStatus === 'disputed') {
          if (!hasOnly(item, ['number', 'answerStatus']) || isScorable(part, item)) errors.push(`${where}/${item.number} must stay outside the score`);
          continue;
        }
        if (!hasOnly(item, ['number', 'answer']) || !isScorable(part, item) || used.has(item.answer)) errors.push(`${where}/${item.number} needs a valid, unused answer`);
        used.add(item.answer);
        scored += 1;
      }
      if (scored < 9) errors.push(`${where} has too many questions outside the score`);
      validateOrigin(errors, where, part);
    }
  }
  if (origins.schreiben.size !== B2_SOURCES) errors.push('A writing task of the merged tests is missing');
  return errors;
}
