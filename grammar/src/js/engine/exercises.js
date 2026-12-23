// The exams sorted by exercise type: every task of one exam part across all
// model tests, with copies of the same task shown once.
import { isPlaceholder, partOf } from './model-exams.js';

export const PART_ORDER = ['lesen-1', 'lesen-2', 'lesen-3', 'sprache-1', 'sprache-2', 'hoeren-1', 'hoeren-2', 'hoeren-3', 'schreiben', 'sprechen'];

// Two tasks are copies when this share of their five-word runs is common. The
// copies in the content score 0.59 and more, different tasks 0.36 and less.
const SAME = 0.55;
const RUN = 5;

function textOf(section) {
  const bits = [
    ...(section.passage ?? []),
    ...(section.ads ?? []).map(ad => ad.text),
    ...(section.items ?? []).map(item => item.prompt ?? ''),
    ...(section.writing ? [...section.writing.body, section.writing.instruction] : []),
    ...(section.speaking ?? []).map(task => task.prompt)
  ];
  return bits.join(' ').toLowerCase().replace(/\{\d+\}/g, ' ').split(/[^a-z0-9äöüß]+/).filter(Boolean);
}

const runsOf = words => {
  if (words.length < RUN) return new Set(words.length ? [words.join(' ')] : []);
  return new Set(Array.from({ length: words.length - RUN + 1 }, (_, i) => words.slice(i, i + RUN).join(' ')));
};

function similarity(a, b) {
  let shared = 0;
  for (const run of a) if (b.has(run)) shared++;
  return shared / (a.size + b.size - shared || 1);
}

const numberOf = model => model.number ?? 0;

// Copies of the same text, in the order of their first exam.
function groupByText(entries) {
  const groups = [];
  for (const entry of entries) {
    const runs = runsOf(textOf(entry.section));
    const found = runs.size && groups.find(group => similarity(group.runs, runs) >= SAME);
    if (found) found.copies.push(entry);
    else groups.push({ runs, copies: [entry] });
  }
  return groups.map(group => ({ copies: group.copies }));
}

// Sheets of the local archive: the index says which scans repeat a sheet
// (`same`) or a task that a model test already holds as text (`copy`).
function groupSheets(models, part, linked) {
  const sheets = models.filter(model => model.archive && model.sections[0].id === part);
  const byLabel = new Map();
  for (const model of sheets) {
    const label = model.archive.same ?? model.archive.label;
    if (!byLabel.has(label)) byLabel.set(label, []);
    byLabel.get(label).push({ model, section: model.sections[0] });
  }
  return [...byLabel.values()]
    .filter(copies => !copies.some(({ model }) => model.archive.copy))
    // The sheet with a checked text first, then complete scans.
    .map(copies => ({ scan: true, copies: copies.sort((a, b) => rank(a) - rank(b)) }))
    // A model test that uses this sheet counts as one of its places.
    .map(group => ({ ...group, exams: group.copies.flatMap(({ model }) => linked.get(model.id) ?? []) }));
}

const rank = ({ model }) => model.archive.title || model.title ? 0 : model.archive.status === 'partial' ? 2 : 1;

// Every exercise of the models, by exam part:
// Map part → { tasks, scans, missing }.
export function exerciseCatalog(models) {
  const exams = models.filter(model => !model.archive).sort((a, b) => numberOf(a) - numberOf(b));
  const catalog = new Map();
  for (const part of PART_ORDER) {
    const native = [];
    const linked = new Map();
    let missing = 0;
    for (const model of exams) {
      for (const section of model.sections) {
        if (partOf(section) !== part) continue;
        if (section.sheet) {
          // A sheet from the local archive: listed with the scans.
          if (isPlaceholder(section)) missing++;
          else {
            if (!linked.has(section.draft)) linked.set(section.draft, []);
            linked.get(section.draft).push(model);
          }
        } else if (!isPlaceholder(section)) native.push({ model, section });
      }
    }
    const tasks = groupByText(native).map(group => ({ ...group, exams: [...new Set(group.copies.map(copy => copy.model))] }));
    const scans = groupSheets(models, part, linked);
    if (tasks.length || scans.length || missing) catalog.set(part, { tasks, scans, missing });
  }
  return catalog;
}

const cache = new WeakMap();

// Grouping compares all texts, so it runs once per loaded content.
export function catalogFor(ctx, level, examLevel) {
  let levels = cache.get(ctx);
  if (!levels) cache.set(ctx, levels = new Map());
  if (!levels.has(level)) levels.set(level, exerciseCatalog([...ctx.modelTests.values()].filter(model => examLevel(model) === level)));
  return levels.get(level);
}

// Where an exercise stands in the catalog, for the buttons around an open task.
export function findExercise(catalog, modelId, sectionId) {
  for (const [part, entry] of catalog) {
    const list = [...entry.tasks, ...entry.scans];
    const at = list.findIndex(exercise => exercise.copies.some(copy => copy.model.id === modelId && copy.section.id === sectionId));
    if (at >= 0) return { part, list, at };
  }
  return null;
}

