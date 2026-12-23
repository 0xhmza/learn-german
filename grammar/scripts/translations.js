// Every German text a learner can select needs an Arabic translation.
// `node scripts/translations.js` lists what is missing in
// content/translations/; `--export <dir>` writes the missing items as
// numbered batches and `--import <dir>` reads the translated batches back.
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { assembleContent } from './assemble-content.js';
import { readTranslations, translationDir } from './translation-files.js';
import { readSeriesPack, seriesDirectory } from './series-pack.js';
import { textKey, wordTokens } from '../src/js/engine/translate.js';
import { indexVerbs, verbMeanings } from '../src/js/engine/verb-gym.js';
import ui from '../src/js/i18n/de.js';
import uiAr from '../src/js/i18n/ar.js';

const SKIP = new Set(['id', 'lesson', 'lessons', 'island', 'kind', 'palette', 'tone', 'type', 'links', 'sample', 'additionalQuestions',
  'recording', 'audio', 'rule', 'tags', 'emoji', 'icon', 'k', 'key', 'speaker', 'number', 'version', 'passages', 'listeningTimings',
  'timings', 'verbGym', 'badge', 'nickname', 'url', 'model_id', 'level', 'segments', 'hash', 'episode', 'linkTitles', 'frames',
  'from', 'scene', 'sheet', 'part', 'official', 'mock', 'same', 'copy', 'view', 'related']);
const ABBREVIATION = /(?:^|[\s(„"])(?:z|B|d|h|u|a|o|ä|s|S|v|Chr|bzw|ca|usw|evtl|ggf|inkl|max|min|Min|Mo|Di|Mi|Do|Fr|Sa|So|Dr|Prof|Nr|Str|Tel|St|Std|Mio|Mrd|vgl|etc|Hbf|Abs|Art|Bd|Jh|geb|jährl|mtl|tgl|zzgl|Abt|Hr|Fr|Dipl|Ing|\d{1,2}|[A-ZÄÖÜ])\.$/;
const segmenter = new Intl.Segmenter('de', { granularity: 'sentence' });
const LATIN = /[A-Za-zÄÖÜäöüß]{2}/;
const ARABIC = /\p{Script=Arabic}/u;

// Plain text as it appears on the page.
const clean = text => text.normalize('NFC').replaceAll('`', '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();

export function splitSentences(text) {
  const result = [];
  for (const line of text.split(/\n+/)) {
    let pending = '';
    for (const { segment } of segmenter.segment(line)) {
      pending += segment;
      if (ABBREVIATION.test(pending.trim())) continue;
      result.push(clean(pending));
      pending = '';
    }
    if (pending.trim()) result.push(clean(pending));
  }
  return result.filter(Boolean);
}

const fillGaps = (text, answer) => text.replace(/\{\{?(\d+)\}?\}/g, (_, n) => answer(Number(n)) ?? '…');

// Puts the right answers into gap texts, so whole sentences can be matched.
function solved(content) {
  const copy = structuredClone(content);
  for (const set of copy.sprachbausteine) set.paragraphs = set.paragraphs.map(text => fillGaps(text, n => set.gaps[n - 1]?.answer));
  for (const model of [...copy.modelTests.models, ...copy.b2ModelTests.models]) {
    for (const section of model.sections) {
      const answer = n => {
        const item = section.items?.find(entry => entry.number === n);
        return item && (item.choices ?? section.choices)?.[item.answer];
      };
      if (Array.isArray(section.passage)) section.passage = section.passage.map(text => fillGaps(text, answer));
    }
  }
  for (const lesson of copy.lessons) {
    lesson.joined = [];
    for (const frame of lesson.frames || []) lesson.joined.push((frame.parts || []).map(part => part[1]).join(' '));
    for (const question of lesson.questions) {
      if (question.text && question.blanks) question.text = fillGaps(question.text, n => question.blanks[n - 1]?.[0]);
      if (question.type === 'order') lesson.joined.push(question.items.join(' '));
    }
  }
  copy.predicted = (copy.listenTrainer.predict || []).map(item => `${item.start} ${item.options?.[item.answer] ?? ''}`);
  return copy;
}

// German inside Arabic text: `terms`, and runs of Latin letters, which the
// page shows as German (see prose() in components/html.js).
function germanIn(text) {
  const parts = text.split('`');
  return parts.flatMap((part, i) => (i % 2 ? [part]
    : part.match(/[A-Za-zÄÖÜäöüẞß][A-Za-zÄÖÜäöüẞß0-9 .,:;!?…/„“’'()–—-]*[A-Za-zÄÖÜäöüẞß0-9]|[A-Za-zÄÖÜäöüẞß]/g) || []))
    .filter(piece => LATIN.test(piece));
}

function collect(value, key, add, ids) {
  if (typeof value === 'string') {
    // Readings mark word glosses as Wort{معنى}.
    const text = value.replace(/\{[^{}]*\}/g, '');
    if (ARABIC.test(text)) germanIn(text).forEach(add);
    else if (LATIN.test(text) && !/^https?:/.test(text) && !ids.has(text)) add(text);
  } else if (Array.isArray(value)) value.forEach(item => collect(item, key, add, ids));
  else if (value && typeof value === 'object') {
    for (const [name, item] of Object.entries(value)) if (!SKIP.has(name)) collect(item, name, add, ids);
  }
}

// Pairs that are already translated in the content.
function knownPairs(content) {
  const pairs = [];
  for (const file of content.flashDecks) for (const deck of file.decks) {
    if (deck.kind === 'grammar') continue;
    for (const [de, ar] of deck.cards) pairs.push([de, ar]);
  }
  for (const lesson of Object.values(content.lessonExamples)) pairs.push(...(lesson.examples || []));
  for (const reading of content.readings.texts) for (const { de, ar } of reading.paragraphs) {
    const german = splitSentences(de.replace(/\{[^{}]*\}/g, ''));
    const arabic = ar.split(/(?<=[.!?؟])\s+/).filter(Boolean);
    if (german.length === arabic.length) german.forEach((sentence, i) => pairs.push([sentence, arabic[i]]));
  }
  for (const clip of content.listenTrainer.clips) pairs.push([clip.de, clip.ar]);
  for (const [word, ar] of Object.entries(content.readings.glossary)) if (typeof ar === 'string') pairs.push([word, ar]);
  const walk = (de, ar) => {
    if (typeof de === 'string' && typeof ar === 'string' && ARABIC.test(ar) && !de.includes('`') && splitSentences(de).length === 1) pairs.push([de, ar]);
    else if (de && typeof de === 'object' && ar && typeof ar === 'object') for (const key of Object.keys(de)) walk(de[key], ar[key]);
  };
  walk(ui, uiAr);
  return pairs;
}

export async function selectable() {
  const content = solved(await assembleContent());
  content.listeningSeries = await readSeriesPack(seriesDirectory);
  const ids = new Set([...content.lessons, ...content.islands, ...content.practiceSets].map(item => item.id)
    .concat(Object.keys(content.examFeedback.guides || {})));
  const texts = new Map();
  const seen = new Map();
  const add = raw => {
    for (const sentence of splitSentences(raw)) {
      const tokens = wordTokens(sentence);
      tokens.forEach((token, i) => {
        const entry = seen.get(token) || { inside: 0, example: sentence };
        if (i) entry.inside += 1;
        if (i && !entry.inside) entry.example = sentence;
        seen.set(token, entry);
      });
      if (textKey(sentence).includes(' ') && tokens.some(token => token.length > 1) && !texts.has(textKey(sentence))) texts.set(textKey(sentence), sentence);
    }
  };
  collect(content, '', add, ids);
  collect(ui, '', add, ids);
  // Words in interface texts built by functions.
  const called = value => {
    if (typeof value === 'function') { try { const out = value('1', '2', '3'); if (typeof out === 'string') add(out); } catch { /* needs real data */ } }
    else if (value && typeof value === 'object') Object.values(value).forEach(called);
  };
  called(ui);
  for (const rows of Object.values(content.verbGym)) for (const row of rows) { const cells = row.split('|'); add(cells[6]); add(cells[7]); }
  const words = new Map();
  for (const [token, { inside, example }] of seen) {
    if (token.length < 2 && token !== 'à') continue;
    const lower = token.toLocaleLowerCase('de');
    // "Heute" at the start of a sentence is the same word as "heute".
    if (token !== lower && !inside && seen.has(lower)) continue;
    words.set(token, example);
  }
  return { texts, words, known: knownPairs(content), forms: verbMeanings(indexVerbs(content.verbGym)) };
}

export async function missingTranslations() {
  const [{ texts, words, known, forms }, data] = await Promise.all([selectable(), readTranslations()]);
  const done = new Set(Object.keys(data.texts).map(textKey));
  const own = word => [word, word.toLocaleLowerCase('de'), word[0].toLocaleUpperCase('de') + word.slice(1)].some(form => Object.hasOwn(data.words, form) || forms.has(form));
  return {
    data, known, total: { texts: texts.size, words: words.size },
    texts: [...texts].filter(([key]) => !done.has(key)).map(([, text]) => text),
    words: [...words].filter(([word]) => !own(word))
  };
}

export async function saveTranslations(data) {
  const size = { texts: 4000, words: 6000 };
  for (const kind of ['texts', 'words']) {
    const entries = Object.entries(data[kind]);
    for (let i = 0, n = 1; i < entries.length; i += size[kind], n++) {
      const body = entries.slice(i, i + size[kind]).map(([de, ar]) => `${JSON.stringify(de)}: ${JSON.stringify(ar)}`).join(',\n');
      await writeFile(path.join(translationDir, `${kind}-${String(n).padStart(2, '0')}.json`), `{\n${body}\n}\n`);
    }
  }
}

// Adds the pairs that the content already holds.
function addKnown(result) {
  const open = new Map(result.texts.map(text => [textKey(text), text]));
  const openWords = new Map(result.words);
  for (const [de, ar] of result.known) {
    const text = clean(de);
    if (open.has(textKey(text))) { result.data.texts[open.get(textKey(text))] = clean(ar); open.delete(textKey(text)); }
    else if (openWords.has(text)) { result.data.words[text] = clean(ar); openWords.delete(text); }
  }
  result.texts = [...open.values()];
  result.words = [...openWords];
}

async function exportBatches(dir, result) {
  await mkdir(dir, { recursive: true });
  const batch = async (kind, lines, limit) => {
    let part = [], size = 0, n = 0;
    const flush = async () => { if (part.length) await writeFile(path.join(dir, `${kind}-${String(++n).padStart(2, '0')}.in.txt`), part.join('\n') + '\n'); part = []; size = 0; };
    for (const [i, line] of lines.entries()) {
      if (size + line.length > limit) await flush();
      part.push(`${i + 1}\t${line}`);
      size += line.length;
    }
    await flush();
    return n;
  };
  const texts = await batch('texts', result.texts, 18000);
  const words = await batch('words', result.words.map(([word]) => word), 7500);
  await writeFile(path.join(dir, 'index.json'), JSON.stringify({ texts: result.texts, words: result.words.map(([word]) => word) }));
  console.log(`${texts} text batches, ${words} word batches in ${dir}`);
}

async function importBatches(dir, data) {
  const index = JSON.parse(await readFile(path.join(dir, 'index.json'), 'utf8'));
  for (const name of (await readdir(dir)).filter(file => file.endsWith('.out.txt')).sort()) {
    const kind = name.split('-')[0];
    for (const line of (await readFile(path.join(dir, name), 'utf8')).split(/\r?\n/)) {
      const [, number, ar] = /^(\d+)\t+(.+)$/.exec(line) || [];
      const de = index[kind][number - 1];
      if (de && ar?.trim()) data[kind][de] = ar.trim();
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [flag, dir] = process.argv.slice(2);
  await mkdir(translationDir, { recursive: true });
  const result = await missingTranslations();
  addKnown(result);
  if (flag === '--import') {
    await importBatches(path.resolve(dir), result.data);
    await saveTranslations(result.data);
  } else if (flag === '--export') {
    await saveTranslations(result.data);
    await exportBatches(path.resolve(dir), result);
  }
  const left = flag === '--import' ? await missingTranslations() : result;
  console.log(`${result.total.texts} texts and ${result.total.words} words can be selected; without a translation: ${left.texts.length} texts, ${left.words.length} words.`);
  for (const item of left.texts.slice(0, 10)) console.log(`  ${item}`);
  for (const [item] of left.words.slice(0, 10)) console.log(`  ${item}`);
}
