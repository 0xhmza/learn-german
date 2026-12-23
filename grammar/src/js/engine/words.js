// The learner's own library: German words, sentences and other pieces of
// text picked anywhere on the platform, saved as the exact string with the
// day they were added (state.words). What the learner does with an entry –
// learned, buried, flashcard schedule – is kept in state.wordMeta, and so is
// the translation the learner typed when adding the entry by hand.
export const MAX_WORDS = 3000;
export const MAX_WORD_LENGTH = 60;
export const MAX_TEXT_LENGTH = 600;
export const LIBRARY_DECK = 'library';
const WORD = /^\p{L}[\p{L}\p{M}\p{N}'’-]*$/u;
const ARABIC = /\p{Script=Arabic}/u;
// Opening and closing marks; a mark without its partner is dropped.
const PAIRS = [['„', '“”"'], ['“', '”'], ['"', '"'], ['»', '«'], ['«', '»'], ['‚', '‘’'], ['(', ')']];

// Trims punctuation around a picked string. Returns null unless it is one
// German word (letters, with hyphens or apostrophes inside).
export function cleanWord(text) {
  const word = String(text ?? '').normalize('NFC').trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  if (!word || word.length > MAX_WORD_LENGTH || !WORD.test(word) || ARABIC.test(word)) return null;
  return word;
}

export const isWord = text => WORD.test(text);
export const tooLong = text => String(text ?? '').trim().length > MAX_TEXT_LENGTH;

// A word, or a longer piece on one line. Sentences keep their full stop;
// quotes and brackets stay only when both ends were selected.
export function cleanText(text) {
  const word = cleanWord(text);
  if (word) return word;
  let value = String(text ?? '').normalize('NFC').replace(/[\s­​-‏⁠-⁩]+/gu, gap => (/\s/.test(gap) ? ' ' : '')).trim();
  for (let before = ''; before !== value;) {
    before = value;
    value = value.replace(/^[^\p{L}\p{N}„“"«»‚(]+/u, '').replace(/[^\p{L}\p{N}.!?…“”"«»‘’)%€]+$/u, '');
    const opens = PAIRS.filter(([open]) => open === value[0]);
    if (opens.length && !opens.some(([, close]) => [...close].some(mark => value.indexOf(mark, 1) > 0))) value = value.slice(1);
    const closes = PAIRS.filter(([, close]) => value && close.includes(value.at(-1)));
    if (closes.length && !closes.some(([open]) => value.slice(0, -1).includes(open))) value = value.slice(0, -1);
  }
  if (!/\s/.test(value)) return cleanWord(value);
  if (value.length > MAX_TEXT_LENGTH || ARABIC.test(value) || !/\p{L}{2}/u.test(value)) return null;
  return value;
}

export const hasWord = (state, text) => Object.hasOwn(state.words, text);

// Adds a piece of text once. Returns the saved form, or null.
export function addWord(state, text, day) {
  const word = cleanText(text);
  if (!word) return null;
  if (!hasWord(state, word)) {
    state.words[word] = day;
    const keys = Object.keys(state.words);
    for (const old of keys.slice(0, Math.max(0, keys.length - MAX_WORDS))) removeWord(state, old);
  }
  return word;
}

// A translation typed by the learner: any language, one line.
export const cleanTranslation = text => String(text ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT_LENGTH).trim();

// Adds an entry typed by hand. Typing a saved text again replaces its
// translation and brings it back if it was buried. Returns null unless both
// the German text and the translation are usable.
export function addOwnWord(state, text, translation, day) {
  const word = cleanText(text);
  const own = cleanTranslation(translation);
  if (!word || !own) return null;
  const existed = hasWord(state, word);
  addWord(state, word, day);
  setMeta(state, word, { translation: own, buried: false });
  return { word, existed };
}

export function removeWord(state, word) {
  delete state.words[word];
  delete state.wordMeta[word];
}

// Newest first; words of the same day in the order they were added, newest first.
export function wordList(state) {
  return Object.entries(state.words).reverse().sort((a, b) => b[1].localeCompare(a[1]));
}

// ── Learned and buried ──────────────────────────────────────────────────

export const metaOf = (state, word) => (Object.hasOwn(state.wordMeta, word) ? state.wordMeta[word] : {});

function setMeta(state, word, change) {
  if (!hasWord(state, word)) return;
  const meta = { ...metaOf(state, word), ...change };
  for (const key of Object.keys(meta)) if (!meta[key] && key !== 'lapses') delete meta[key];
  if (Object.keys(meta).length) state.wordMeta[word] = meta;
  else delete state.wordMeta[word];
}

// Learned entries stay in the library until the learner buries them.
export const setLearned = (state, word, day) => setMeta(state, word, { learned: day, ...(day ? {} : { buried: false }) });
export const setBuried = (state, word, buried) => setMeta(state, word, { buried });
export const setCard = (state, word, card) => setMeta(state, word, { card });

export const FILTERS = ['all', 'words', 'sentences', 'learned', 'buried'];

// Every entry with its status. Buried entries show only under "buried".
export function library(state, filter = 'all') {
  return wordList(state).map(([text, day]) => {
    const { learned = null, buried = false, translation = null } = metaOf(state, text);
    return { text, day, learned, buried, translation, word: isWord(text) };
  }).filter(entry => (filter === 'buried' ? entry.buried : !entry.buried &&
    (filter === 'all' || (filter === 'learned' ? entry.learned : filter === 'words' ? entry.word : !entry.word))));
}

// A flashcard deck of the library in the shape of the other decks. Buried
// entries never appear; learned ones only when asked for.
export function libraryDeck(state, translate, title) {
  const cards = library(state).flatMap(entry => {
    const found = entry.translation ? { ar: entry.translation, exact: true } : translate(entry.text);
    if (!found) return [];
    const context = found.exact ? null : found.context;
    return [{
      id: entry.text, deck: LIBRARY_DECK, kind: LIBRARY_DECK, store: 'words', de: entry.text, ar: found.ar, extra: '',
      example: context?.de || '', exampleAr: context?.ar || '', learned: Boolean(entry.learned), sentence: !entry.word, own: Boolean(entry.translation)
    }];
  });
  return { id: LIBRARY_DECK, kind: LIBRARY_DECK, emoji: '📒', tone: 'sky', title, cards };
}

// ── Saved data ──────────────────────────────────────────────────────────

export function normalizeWords(raw, isDay) {
  const words = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return words;
  for (const [key, day] of Object.entries(raw).slice(-MAX_WORDS)) {
    const word = cleanText(key);
    if (word === key && isDay(day)) words[word] = day;
  }
  return words;
}

export function normalizeWordMeta(raw, words, isDay) {
  const meta = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return meta;
  const count = (value, max) => (Number.isFinite(value) ? Math.max(0, Math.min(max, Math.floor(value))) : 0);
  for (const [key, value] of Object.entries(raw)) {
    if (!Object.hasOwn(words, key) || !value || typeof value !== 'object') continue;
    const entry = {};
    if (isDay(value.learned)) entry.learned = value.learned;
    if (value.buried === true) entry.buried = true;
    const translation = typeof value.translation === 'string' ? cleanTranslation(value.translation) : '';
    if (translation) entry.translation = translation;
    const card = value.card;
    if (card && typeof card === 'object' && isDay(card.due)) {
      entry.card = { box: count(card.box, 5), due: card.due, reps: count(card.reps, 1e5), lapses: count(card.lapses, 1e5) };
    }
    if (Object.keys(entry).length) meta[key] = entry;
  }
  return meta;
}
