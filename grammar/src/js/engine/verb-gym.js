import { normalize } from './grading.js';

export const GYM_LEVELS = ['B1', 'B2'];
export const TASKS = ['meaning', 'forms', 'apply'];
export const TENSES = {
  B1: ['praesens', 'perfekt', 'praeteritum', 'plusquamperfekt', 'futur1'],
  B2: ['praesens', 'perfekt', 'praeteritum', 'plusquamperfekt', 'futur1', 'futur2']
};
export const DIFFICULTIES = ['starter', 'standard', 'expert'];
export const ROUND_LENGTHS = [3, 5, 8];
const subjects = ['ich', 'du', 'er', 'wir', 'ihr', 'sie (Plural)'];
const sein = ['bin', 'bist', 'ist', 'sind', 'seid', 'sind'];
const haben = ['habe', 'hast', 'hat', 'haben', 'habt', 'haben'];
const werden = ['werde', 'wirst', 'wird', 'werden', 'werdet', 'werden'];
const war = ['war', 'warst', 'war', 'waren', 'wart', 'waren'];
const hatte = ['hatte', 'hattest', 'hatte', 'hatten', 'hattet', 'hatten'];

// A plus marks a separable prefix and a trailing bang suppresses ge-.
// Blank inflections use weak-verb defaults. A written past or participle takes precedence.
export function indexVerbs(raw = {}) {
  return new Map(GYM_LEVELS.flatMap(level => (raw[level] ?? []).map(row => {
    const [encoded, subject, changed, past, participle, auxiliary, context, de, ar] = row.split('|');
    const [prefix, base] = encoded.includes('+') ? encoded.split('+') : ['', encoded];
    const inf = base.replace(/!$/, '');
    const root = /(?:eln|ern)$/.test(inf) ? inf.slice(0, -1) : inf.replace(/e?n$/, '');
    const linking = /(?:[dt]|[bdgkpt][mn]|ffn)$/.test(root) ? 'e' : '';
    const gram = {
      id: prefix + inf, inf, root, prefix, level, context, subject,
      meaning: { de, ar }, aux: auxiliary === 's' ? 'sein' : 'haben',
      presentOverrides: changed.split(','), past: past || `${root}${linking}te`,
      participle: participle || `${prefix}${base.endsWith('!') || inf.endsWith('ieren') ? '' : 'ge'}${root}${linking}t`,
      linking
    };
    return [gram.id, gram];
  })));
}

function presentOf(verb, person) {
  const { inf, root, linking, presentOverrides } = verb;
  if (inf === 'sein') return [sein[person]];
  if (inf === 'haben') return [haben[person]];
  if (inf === 'werden') return [werden[person]];
  if (inf === 'wissen' && (person === 0 || person === 2)) return ['weiß'];
  const override = person === 1 ? presentOverrides[0] : person === 2 ? presentOverrides[1] : '';
  if (override) return override.split('/');
  const first = inf.endsWith('eln') ? [root.replace(/el$/, 'le'), `${root}e`] : [`${root}e`];
  const second = /[sßxz]$/.test(root) ? 't' : `${linking}st`;
  return [first, [root + second], [`${root}${linking}t`], [inf], [`${root}${linking}t`], [inf]][person];
}

function pastOf({ past }, person) {
  if (past.endsWith('e')) return [past, past + 'st', past, past + 'n', past + 't', past + 'n'][person];
  const linking = /[dt]$/.test(past) ? 'e' : '';
  const second = /[sßxz]$/.test(past) ? 'est' : linking + 'st';
  return [past, past + second, past, past + 'en', past + linking + 't', past + 'en'][person];
}

export function predicate(verb, tense, person) {
  const { aux, participle, id, prefix } = verb;
  const compound = aux === 'sein' ? sein : haben;
  switch (tense) {
    case 'praesens': return [presentOf(verb, person), prefix];
    case 'praeteritum': return [[pastOf(verb, person)], prefix];
    case 'perfekt': return [[compound[person]], participle];
    case 'plusquamperfekt': return [[(aux === 'sein' ? war : hatte)[person]], participle];
    case 'futur1': return [[werden[person]], id];
    case 'futur2': return [[werden[person]], `${participle} ${aux}`];
    default: return [[], ''];
  }
}

// Meaning of every verb form in the trainer, for saved words.
export function verbMeanings(verbs) {
  const forms = new Map();
  const add = (form, ar) => { if (form && !forms.has(form)) forms.set(form, ar); };
  for (const verb of verbs.values()) {
    add(verb.id, verb.meaning.ar);
    add(verb.participle, verb.meaning.ar);
    if (verb.prefix) continue;
    for (let person = 0; person < 6; person++) {
      for (const form of presentOf(verb, person)) add(form, verb.meaning.ar);
      add(pastOf(verb, person), verb.meaning.ar);
    }
  }
  return forms;
}

const capitalize = text => text[0].toLocaleUpperCase('de') + text.slice(1);
const phrase = (parts, values) => parts.map((part, i) => part + (values[i] ?? '')).join('');
const usesThingSubject = (verb, task) => task === 'apply' && verb.subject === 'thing';
const shuffle = (items, random) => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

export function gymConfig(input, fallbackLevel = 'B1') {
  const raw = input && typeof input === 'object' ? input : {};
  const level = GYM_LEVELS.includes(raw.level) ? raw.level : (fallbackLevel === 'B2' ? 'B2' : 'B1');
  const difficulty = DIFFICULTIES.includes(raw.difficulty) ? raw.difficulty : 'standard';
  const tasks = TASKS.filter(task => Array.isArray(raw.tasks) && raw.tasks.includes(task));
  const tenses = TENSES[level].filter(tense => Array.isArray(raw.tenses) && raw.tenses.includes(tense));
  return {
    level, difficulty, tasks: tasks.length ? tasks : [...TASKS],
    tenses: tenses.length ? tenses : ['praesens', 'perfekt', 'praeteritum'],
    length: ROUND_LENGTHS.includes(raw.length) ? raw.length : ROUND_LENGTHS[0]
  };
}

export function makeGymRound(verbs, config, random = Math.random) {
  const pool = shuffle([...verbs.values()].filter(verb => verb.level === config.level), random);
  const steps = [];
  const people = config.difficulty === 'starter' ? [0, 2, 3] : subjects.map((_, person) => person);
  let remaining = [];
  let previous;
  const nextPerson = () => {
    if (!remaining.length) {
      remaining = shuffle(people, random);
      // Use each person before reshuffling and avoid a repeat at the boundary.
      if (remaining.at(-1) === previous) remaining.unshift(remaining.pop());
    }
    previous = remaining.pop();
    return previous;
  };
  for (const [index, verb] of pool.slice(0, config.length).entries()) {
    for (const task of config.tasks) {
      if (task === 'meaning') {
        const distinct = new Set([verb.meaning.de, verb.meaning.ar]);
        const options = [verb.id];
        for (const peer of shuffle(pool, random)) {
          if (distinct.has(peer.meaning.de) || distinct.has(peer.meaning.ar)) continue;
          options.push(peer.id);
          distinct.add(peer.meaning.de);
          distinct.add(peer.meaning.ar);
          if (options.length === DIFFICULTIES.indexOf(config.difficulty) + 3) break;
        }
        steps.push({ verb: verb.id, task, options: shuffle(options, random) });
      } else {
        const tenses = task === 'forms' ? config.tenses : [config.tenses[index % config.tenses.length]];
        for (const tense of tenses) steps.push({ verb: verb.id, task, tense,
          person: usesThingSubject(verb, task) ? 2 : nextPerson(),
          subordinate: task === 'apply' && (config.difficulty === 'expert' ||
            (config.level === 'B2' && config.difficulty === 'standard' && index % 2 === 0)) });
      }
    }
  }
  return { config, steps, position: 0, results: [], combo: 0, best: 0, xp: 0 };
}

export function gymQuestion(verbs, step) {
  const verb = verbs.get(step.verb);
  if (!verb) return null;
  const { task, tense } = step;
  const key = `${verb.id}-${task}${tense ? '-' + tense : ''}`;
  if (task === 'meaning') {
    if (!Array.isArray(step.options) || step.options.length < 2 || step.options.length > 5 || !step.options.includes(verb.id)) return null;
    const choices = step.options.map(id => verbs.get(id)?.meaning);
    if (!choices.every(Boolean)) return null;
    return { key, verb, task, choices, answer: verb.meaning };
  }
  const thing = usesThingSubject(verb, task);
  const person = thing ? 2 : step.person;
  if (!TASKS.includes(task) || !TENSES[verb.level].includes(tense) || !subjects[person]) return null;
  const subject = thing ? 'das' : subjects[person];
  const [finite, ending] = predicate(verb, tense, person);
  const context = verb.context;
  let parts;
  let solutions;
  if (task === 'forms') {
    parts = [`${subject} → `, ''];
    solutions = [finite.map(form => [form, ending].filter(Boolean).join(' '))];
  } else if (step.subordinate) {
    parts = [`Ich weiß, dass ${subject.replace(' (Plural)', '')} ${context} `, '.'];
    solutions = [finite.map(form => ending && ['praesens', 'praeteritum'].includes(tense) ? ending + form : [ending, form].filter(Boolean).join(' '))];
  } else {
    const start = `${capitalize(subject.replace(' (Plural)', ''))} `;
    parts = ending ? [start, ` ${context} `, '.'] : [start, ` ${context}.`];
    solutions = ending ? [finite, [ending]] : [finite];
  }
  const answer = phrase(parts, solutions.map(variants => variants[0]));
  return { key, verb, task, tense, subject, parts, solutions, answer: { de: answer, ar: answer } };
}

export function gymCorrect(question, values, lang) {
  if (question.choices) return values[0] === question.answer[lang];
  return question.solutions.every((variants, i) => variants.some(variant => normalize(variant) === normalize(values[i])));
}

export function gymState(raw, verbs, day) {
  const result = { config: null, round: null, earned: {}, best: 0 };
  if (!raw || typeof raw !== 'object') return result;
  if (raw.config) result.config = gymConfig(raw.config);
  if (raw.earned?.day === day && Array.isArray(raw.earned.ids)) {
    result.earned = { day, ids: raw.earned.ids.filter(id => typeof id === 'string').slice(0, 3500) };
  }
  if (Number.isSafeInteger(raw.best) && raw.best > 0) result.best = raw.best;
  const round = raw.round;
  if (!Array.isArray(round?.steps) || !Array.isArray(round.results) || !round.steps.length || round.steps.length > 64 ||
      !round.steps.every(step => step && gymQuestion(verbs, step)) ||
      !Number.isInteger(round.position) || round.position < 0 || round.position > round.steps.length ||
      round.results.length < round.position || round.results.length > Math.min(round.position + 1, round.steps.length) ||
      !round.results.every(item => typeof item?.correct === 'boolean' && typeof item.actual === 'string')) return result;
  result.round = {
    config: gymConfig(round.config), steps: round.steps, position: round.position, results: round.results,
    ...Object.fromEntries(['combo', 'best', 'xp'].map(key => [key, Number.isSafeInteger(round[key]) && round[key] >= 0 ? round[key] : 0]))
  };
  return result;
}
