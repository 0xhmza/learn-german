// Word games shared by every level: the article of a noun, its plural, the
// feminine form of a person noun, the preposition of a verb, the comparative
// of an adjective and opposites. Nouns come from the flashcard decks, the
// rest from content/games.json.
import { FLASH_LEVELS } from './flashcards.js';

export const GAMES = ['artikel', 'plural', 'feminin', 'praeposition', 'komparativ', 'gegenteil'];
const CASES = { A: 'Akkusativ', D: 'Dativ' };
// The games that read one list of content/games.json.
const LISTS = { feminin: 'persons', praeposition: 'prepositions', komparativ: 'comparatives', gegenteil: 'opposites' };
export const GAME_MODES = ['choice', 'type'];
export const GAME_LENGTHS = [10, 20];
const ARTICLES = ['der', 'die', 'das'];

const slug = text => text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const hash = text => [...text].reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 7);
const bare = text => text.replace(/^(der|die|das) /, '');

// The last vowel of the stem takes an umlaut if it is a, o, u or au:
// Haus → Häus, Mutter → Mütter. Freund or Gespräch stay as they are.
export function umlaut(word) {
  if (/(ung|nis|ion|tät|ismus|(?<!a)um)$/.test(word)) return word;
  const stem = word.replace(/(e|el|en|er)$/, '');
  const vowels = [...stem.matchAll(/au|äu|eu|ei|ai|ie|[aeiouyäöü]/gi)];
  const last = vowels.at(-1);
  const swap = last && { au: 'äu', Au: 'Äu', a: 'ä', o: 'ö', u: 'ü', A: 'Ä', O: 'Ö', U: 'Ü' }[last[0]];
  return swap ? word.slice(0, last.index) + swap + word.slice(last.index + last[0].length) : word;
}

export function buildGameWords(flash, raw = {}) {
  const nouns = new Map();
  for (const deck of flash?.decks ?? []) {
    if (deck.kind !== 'vocab') continue;
    for (const card of deck.cards) {
      const match = /^(der|die|das) (\S+)$/.exec(card.de);
      if (!match || nouns.has(slug(match[2]))) continue;
      const plural = /^die \S+$/.test(card.extra) ? card.extra.slice(4) : null;
      nouns.set(slug(match[2]), { id: slug(match[2]), article: match[1], word: match[2], plural, ar: card.ar, level: deck.level });
    }
  }
  const persons = new Map();
  for (const [male, female, ar, level] of raw.feminine ?? []) {
    persons.set(slug(bare(male)), { id: slug(bare(male)), male, female, ar, level });
  }
  const list = (rows, build) => new Map((rows ?? []).map(row => build(...row)).map(item => [item.id, item]));
  const prepositions = list(raw.prepositions, (verb, preposition, kasus, ar, level) => ({ id: slug(verb), verb, preposition, kasus, ar, level }));
  const comparatives = list(raw.comparative, (adjective, comparative, superlative, ar, level) => ({ id: slug(adjective), adjective, comparative, superlative, ar, level }));
  const opposites = list(raw.opposites, (word, opposite, ar, level) => ({ id: slug(word), word, opposite, ar, level }));
  return { nouns, persons, prepositions, comparatives, opposites };
}

export function gameConfig(raw = {}, level = 'B1') {
  return {
    level: FLASH_LEVELS.includes(raw.level) ? raw.level : FLASH_LEVELS.includes(level) ? level : 'C1',
    mode: GAME_MODES.includes(raw.mode) ? raw.mode : 'choice',
    length: GAME_LENGTHS.includes(raw.length) ? raw.length : GAME_LENGTHS[0]
  };
}

// Every word up to the chosen level.
export function gamePool(words, game, level) {
  const top = FLASH_LEVELS.indexOf(level);
  const within = item => FLASH_LEVELS.indexOf(item.level) <= top;
  if (LISTS[game]) return [...words[LISTS[game]].values()].filter(within);
  return [...words.nouns.values()].filter(item => within(item) && (game === 'artikel' || item.plural));
}

export function makeGameRound(words, game, config, random = Math.random) {
  const pool = gamePool(words, game, config.level);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const mode = game === 'artikel' ? 'choice' : config.mode;
  return { game, config: { ...config, mode }, steps: pool.slice(0, config.length).map(item => item.id), position: 0, results: [], combo: 0, best: 0, xp: 0 };
}

// The pattern a plural or feminine form follows, for the feedback.
export function pluralRule(word, plural) {
  const changed = umlaut(word);
  if (plural === word) return 'pluralSame';
  if (plural === changed) return 'pluralUmlaut';
  if (plural === word + 'e') return 'pluralE';
  if (plural === changed + 'e') return 'pluralUmlautE';
  if (plural === word + 'er' || plural === changed + 'er') return 'pluralEr';
  if (plural === word + 'nen') return 'pluralNen';
  if (plural === word + 'n' || plural === word + 'en') return 'pluralEn';
  if (plural === word + 's') return 'pluralS';
  return 'pluralOther';
}

export function feminineRule(male, female) {
  const word = bare(male);
  const form = bare(female);
  if (form === word) return 'femAdjective';
  if (form === word + 'in') return 'femIn';
  if (form === word.replace(/e$/, '') + 'in') return 'femDropE';
  if (form === umlaut(word).replace(/e$/, '') + 'in') return 'femUmlaut';
  return 'femOther';
}

// Endings that tell the article. Only shown when the noun follows them.
const SUFFIXES = [
  ['die', /(ung|heit|keit|schaft|ion|tät|ik|ur|enz|anz|ei|ie)$/],
  ['das', /(chen|lein|ment|um)$/],
  ['der', /(ling|ismus|ist)$/]
];
export function articleRule(noun) {
  const match = SUFFIXES.find(([article, ending]) => article === noun.article && ending.test(noun.word));
  return match ? { article: match[0], ending: '-' + match[1].exec(noun.word)[1] } : null;
}

// Wrong plural or feminine forms that follow other patterns.
function wrongForms(word, right) {
  const changed = umlaut(word);
  const stem = word.replace(/e$/, '');
  const vowelEnd = /[aeiouy]$/.test(word);
  const options = right.feminine
    ? [word + 'in', changed + 'in', stem + 'in', umlaut(stem) + 'in', word, stem + 'innen']
    : [...(vowelEnd ? [] : [word + 'e', changed + 'e', word + 'er', changed + 'er']), word + (/e[lr]?$/.test(word) ? 'n' : 'en'), word + 's', word, changed];
  return [...new Set(options)].filter(option => option !== right.form);
}

export function comparativeRule(adjective, comparative) {
  if (comparative === adjective + 'er') return 'compRegular';
  if (comparative === umlaut(adjective) + 'er') return 'compUmlaut';
  if (comparative === adjective.replace(/e([lr])$/, '$1') + 'er') return 'compDropE';
  return 'compSpecial';
}

const withCase = (preposition, kasus) => `${preposition} + ${CASES[kasus]}`;

function listQuestion(words, game, id) {
  const item = words[LISTS[game]].get(id);
  if (!item) return null;
  const base = { game, key: `${game}:${id}`, item, level: item.level };
  if (game === 'praeposition') {
    const answer = withCase(item.preposition, item.kasus);
    const wrong = ['auf A', 'an A', 'an D', 'über A', 'für A', 'um A', 'mit D', 'von D', 'nach D', 'zu D', 'vor D', 'unter D']
      .map(entry => entry.split(' ')).filter(([preposition]) => preposition !== item.preposition).map(entry => withCase(...entry));
    return { ...base, prompt: item.verb, answer, accept: item.preposition, choices: choicesFor(id, answer, wrong), rule: 'prepRule' };
  }
  if (game === 'komparativ') {
    const { adjective, comparative } = item;
    const wrong = [adjective + 'er', umlaut(adjective) + 'er', 'mehr ' + adjective, adjective + 'ere', umlaut(adjective) + 'ste']
      .filter(option => option !== comparative);
    return { ...base, prompt: adjective, answer: comparative, accept: comparative,
      choices: choicesFor(id, comparative, [...new Set(wrong)]), rule: comparativeRule(adjective, comparative) };
  }
  // Wrong opposites are answers of the same kind of word.
  const kind = text => (/^(der|die|das) /.test(text) ? 'noun' : /en$/.test(text) && !/(trocken|offen)$/.test(text) ? 'verb' : 'other');
  const wrong = [...words.opposites.values()].map(entry => entry.opposite)
    .filter(option => option !== item.opposite && option !== item.word && kind(option) === kind(item.opposite));
  return { ...base, prompt: item.word, answer: item.opposite, accept: bare(item.opposite), choices: choicesFor(id, item.opposite, wrong), rule: 'oppRule' };
}

function choicesFor(id, right, wrong) {
  const seed = hash(id);
  const picked = wrong.sort((a, b) => hash(id + a) - hash(id + b)).slice(0, 3);
  const all = [right, ...picked];
  const at = seed % all.length;
  [all[0], all[at]] = [all[at], all[0]];
  return all;
}

export function gameQuestion(words, game, id) {
  if (LISTS[game] && game !== 'feminin') return listQuestion(words, game, id);
  if (game === 'feminin') {
    const person = words.persons.get(id);
    if (!person) return null;
    const form = bare(person.female);
    return { game, key: `feminin:${id}`, item: person, level: person.level, prompt: person.male, answer: person.female, accept: form,
      choices: choicesFor(id, person.female, wrongForms(bare(person.male), { form, feminine: true }).map(option => 'die ' + option)),
      rule: feminineRule(person.male, person.female) };
  }
  const noun = words.nouns.get(id);
  if (!noun || (game === 'plural' && !noun.plural)) return null;
  if (game === 'artikel') {
    return { game, key: `artikel:${id}`, item: noun, level: noun.level, prompt: noun.word, answer: noun.article, accept: noun.article,
      choices: ARTICLES, rule: articleRule(noun) };
  }
  return { game, key: `plural:${id}`, item: noun, level: noun.level, prompt: `${noun.article} ${noun.word}`, answer: `die ${noun.plural}`,
    accept: noun.plural, choices: choicesFor(id, `die ${noun.plural}`, wrongForms(noun.word, { form: noun.plural }).map(option => 'die ' + option)),
    rule: pluralRule(noun.word, noun.plural) };
}

// A typed answer counts with or without the article; letters must match exactly.
export function gameCorrect(question, value) {
  const typed = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (question.game === 'artikel') return typed.toLowerCase() === question.answer;
  return typed === question.answer || bare(typed) === question.accept;
}

export function gamesState(raw, words, day) {
  const result = { config: null, round: null, earned: {}, best: {} };
  if (!raw || typeof raw !== 'object') return result;
  if (raw.config) result.config = gameConfig(raw.config);
  for (const game of GAMES) if (Number.isSafeInteger(raw.best?.[game]) && raw.best[game] > 0) result.best[game] = raw.best[game];
  if (raw.earned?.day === day && Array.isArray(raw.earned.ids)) {
    result.earned = { day, ids: raw.earned.ids.filter(id => typeof id === 'string').slice(0, 2000) };
  }
  const round = raw.round;
  if (!GAMES.includes(round?.game) || !Array.isArray(round.steps) || !Array.isArray(round.results) || !round.steps.length || round.steps.length > 40 ||
      !round.steps.every(id => typeof id === 'string' && gameQuestion(words, round.game, id)) ||
      !Number.isInteger(round.position) || round.position < 0 || round.position > round.steps.length ||
      round.results.length < round.position || round.results.length > Math.min(round.position + 1, round.steps.length) ||
      !round.results.every(item => typeof item?.correct === 'boolean' && typeof item.actual === 'string')) return result;
  result.round = {
    game: round.game, config: gameConfig(round.config), steps: round.steps, position: round.position, results: round.results,
    ...Object.fromEntries(['combo', 'best', 'xp'].map(key => [key, Number.isSafeInteger(round[key]) && round[key] >= 0 ? round[key] : 0]))
  };
  return result;
}
