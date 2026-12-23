// An exam part can hold two versions of a task. The second one has its own id
// (`sprache-2-b`) and names its exam part in `part`.
export const partOf = section => section.part ?? section.id;
export const isListening = section => partOf(section).startsWith('hoeren-');
export const isReading = section => partOf(section).startsWith('lesen-');
export const isWriting = section => partOf(section) === 'schreiben';
// A part whose sheet (`sheet`) is only on the local server. Its item list is empty.
export const isPlaceholder = section => section.placeholder === true;
// Where an exercise comes from, strongest first (see the exam-tag labels).
export const TAGS = ['telc-official', 'training-book', 'reported', 'original'];
export const B2_PACK = 'b2-model-tests';
// The sheets linked from the local archive do not count for an exam's own tags.
export const modelTags = model => TAGS.filter(tag => model.sections.some(section => section.tag === tag && !section.sheet));

// The parts of an exam in order, each with its versions.
export function examParts(model) {
  const parts = new Map();
  for (const section of model.sections) {
    const id = partOf(section);
    if (!parts.has(id)) parts.set(id, { id, sections: [] });
    parts.get(id).sections.push(section);
  }
  return [...parts.values()];
}
export const readyParts = model => examParts(model).filter(part => part.sections.some(section => !isPlaceholder(section)));

// Answers are saved per exam and section. A sheet linked from the archive
// shares the answers saved for that sheet.
export const draftOwner = (model, section) => section.draft ?? model.id;
export const savedDraft = (state, model, section) => state.modelExams[draftOwner(model, section)]?.[section.id];
export const examMistakeId = (model, section, number) =>
  `${draftOwner(model, section)}-${section.part ? `${section.id}-` : ''}${number}`;

const defaultFormats = {
  'lesen-1': 'match',
  'lesen-3': 'match',
  'sprache-1': 'gap-choice',
  'sprache-2': 'gap-bank',
  'hoeren-1': 'true-false',
  'hoeren-2': 'true-false',
  'hoeren-3': 'true-false'
};

export const examFormat = section => section.format ?? defaultFormats[partOf(section)] ?? 'choice';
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

// Fills the parts that point to an archive sheet (local server only) or to a
// recorded listening scene.
export function linkSections(models, archiveModels, scenes) {
  const sheets = new Map(archiveModels.map(model => [model.id, model]));
  return models.map(model => ({ ...model, sections: model.sections.map(section => {
    const source = section.sheet && sheets.get(archiveModelId(section.id, section.sheet));
    if (source) return { ...source.sections[0], tag: section.tag, sheet: section.sheet, draft: source.id };
    const scene = section.scene && scenes.get(section.scene);
    if (!scene) return section;
    const [first] = objectiveParts[section.id];
    return { ...section, items: scene.tasks.map((task, i) => ({
      number: first + i, prompt: task.prompt, answer: task.answer === 0 ? '+' : '-', explain: task.note
    })) };
  }) }));
}

// Merged exams remember the test a task came from (`from`), so that old links
// and saved answers still find it: old id → { part: 'exam/section' }.
export function examAliases(models) {
  const aliases = new Map();
  for (const model of models) {
    for (const section of model.sections) {
      if (!section.from) continue;
      if (!aliases.has(section.from)) aliases.set(section.from, {});
      aliases.get(section.from)[partOf(section)] = `${model.id}/${section.id}`;
    }
  }
  return aliases;
}

export function currentExamHash(aliases, hash) {
  const [, id, part] = /^model-exams\/([^/]+)(?:\/(.+))?$/.exec(hash) ?? [];
  const parts = aliases?.get(id);
  if (!parts) return hash;
  const [exam] = (parts['sprache-2'] ?? parts.schreiben).split('/');
  return `model-exams/${part ? parts[part] ?? `${exam}/${part}` : exam}`;
}

export function examChoices(section, item) {
  if (examFormat(section) === 'true-false') return { '+': 'Richtig', '-': 'Falsch' };
  if (section.ads) return Object.fromEntries([...section.ads.map(ad => [ad.code, ad.title]), ['x', '']]);
  return item.choices ?? section.choices ?? {};
}

export function isAnswerable(section, item) {
  const choices = examChoices(section, item);
  if (section.scanOnly || section.worksheet) return Object.keys(choices).length > 1;
  if (!section.format && ['lesen-2', 'sprache-1'].includes(partOf(section)) && Object.keys(choices).length !== 3) return false;
  if (hasInlineGaps(section) && !section.passage?.some(text => text.includes(`{${item.number}}`))) return false;
  if ((isReading(section) || isListening(section)) && !item.prompt) return false;
  return Object.keys(choices).length > 1;
}

export function isScorable(section, item) {
  return (!isListening(section) || Boolean(section.audio || section.scene)) &&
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

export const hasWork = draft => Boolean(draft.checked || draft.previouslyChecked || draft.reviewed || draft.writing?.trim() || Object.keys(draft.responses || {}).length);
export const isFinished = (section, draft) => Boolean(draft.checked || draft.previouslyChecked || draft.reviewed || lastReadingResult(section, draft));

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
