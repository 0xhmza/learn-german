export const isListening = section => section.id.startsWith('hoeren-');
// A part whose task has not been added yet. It keeps an empty item list.
export const isPlaceholder = section => section.placeholder === true;
// Where an exercise comes from, strongest first (see the exam-tag labels).
export const TAGS = ['telc-official', 'training-book', 'reported'];
export const B2_PACK = 'b2-model-tests';
export const modelTags = model => TAGS.filter(tag => model.sections.some(section => section.tag === tag));
export const readySections = model => model.sections.filter(section => !isPlaceholder(section));
export const isReading = section => section.id.startsWith('lesen-');

const defaultFormats = {
  'lesen-1': 'match',
  'lesen-3': 'match',
  'sprache-1': 'gap-choice',
  'sprache-2': 'gap-bank',
  'hoeren-1': 'true-false',
  'hoeren-2': 'true-false',
  'hoeren-3': 'true-false'
};

export const examFormat = section => section.format ?? defaultFormats[section.id] ?? 'choice';
export const isMatching = section => ['match', 'gap-bank'].includes(examFormat(section));
export const hasInlineGaps = section => !section.worksheet && ['gap-choice', 'gap-bank'].includes(examFormat(section));

export const objectiveParts = {
  'lesen-1': [1, 5, 'abcdefghij'],
  'lesen-2': [6, 10, 'abc'],
  'lesen-3': [11, 20, 'abcdefghijklx'],
  'sprache-1': [21, 30, 'abc'],
  'sprache-2': [31, 40, 'abcdefghijklmno'],
  'hoeren-1': [41, 45, '+-'],
  'hoeren-2': [46, 55, '+-'],
  'hoeren-3': [56, 60, '+-']
};

export const archiveRoute = id => `model-exams/archiv-${id}`;
export const archiveModelId = (part, label) => `b2-archiv-${part}-${label}`;

export function indexArchive(data, available, reviewed = {}) {
  const groups = new Map();
  const models = [];
  for (const group of data?.sections ?? []) {
    const entries = group.exercises.map(entry => {
      const id = archiveModelId(group.id, entry.label);
      const native = available && reviewed[`${group.id}/${entry.label}`];
      const result = { ...entry, id, title: native?.title };
      if (!available) return result;
      const [first, last, codes] = objectiveParts[group.id];
      const section = native?.section ?? {
        id: group.id,
        scanOnly: true,
        source: entry.pages,
        choices: Object.fromEntries([...codes].map(code => [code, ''])),
        items: entry.status === 'partial' ? [] : Array.from({ length: last - first + 1 }, (_, i) => ({ number: first + i }))
      };
      models.push({
        id, level: 'B2', archive: result,
        title: native ? { de: native.title, ar: native.title } : null,
        sections: [section]
      });
      return result;
    });
    groups.set(group.id, { ...group, exercises: entries });
  }
  return { groups, models };
}

export function examChoices(section, item) {
  if (examFormat(section) === 'true-false') return { '+': 'Richtig', '-': 'Falsch' };
  if (section.ads) return Object.fromEntries([...section.ads.map(ad => [ad.code, ad.title]), ['x', '']]);
  return item.choices ?? section.choices ?? {};
}

export function isAnswerable(section, item) {
  const choices = examChoices(section, item);
  if (section.scanOnly || section.worksheet) return Object.keys(choices).length > 1;
  if (!section.format && ['lesen-2', 'sprache-1'].includes(section.id) && Object.keys(choices).length !== 3) return false;
  if (hasInlineGaps(section) && !section.passage?.some(text => text.includes(`{${item.number}}`))) return false;
  if ((section.id.startsWith('lesen-') || isListening(section)) && !item.prompt) return false;
  return Object.keys(choices).length > 1;
}

export function isScorable(section, item) {
  return (!isListening(section) || Boolean(section.audio)) &&
    (!item.answerStatus || item.answerStatus === 'verified') &&
    Object.hasOwn(examChoices(section, item), item.answer);
}

export function examResult(section, responses) {
  const scorable = section.items.filter(item => isScorable(section, item));
  return {
    total: scorable.length,
    correct: scorable.filter(item => item.answer === responses[item.number]).length
  };
}

// Keep the last assessed response separate from a new practice draft.
export function lastReadingResult(section, draft) {
  if (!isReading(section) || !draft) return null;
  if (draft.checked === true) return examResult(section, draft.responses || {});
  const score = draft.readingResult;
  const total = examResult(section, {}).total;
  if (total && score?.total === total && Number.isInteger(score.correct) && score.correct >= 0 && score.correct <= total) {
    return { total, correct: score.correct };
  }
  return null;
}
