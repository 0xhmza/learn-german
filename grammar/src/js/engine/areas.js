// The four learning areas shown on the dashboard (grammar, vocabulary,
// writing, exams): progress per area for the current level, and where the
// learner stopped last time in each area.
import { isScorable, lastReadingResult } from './model-exams.js';
import { library } from './words.js';
import { CEFR } from '../cefr.js';
import { inFilter } from '../content.js';

export const AREAS = ['grammar', 'vocab', 'listening', 'writing', 'tests'];
export const LEVELS = CEFR.map(level => level.id);
export const DEFAULT_LEVEL = 'B1';

export const currentLevel = state => (LEVELS.includes(state.settings.level) ? state.settings.level : DEFAULT_LEVEL);
export const levelStops = (state, level = currentLevel(state)) => level === DEFAULT_LEVEL ? state.last : state.lastByLevel?.[level];
export const levelHasContent = level => CEFR.some(info => info.id === level && info.grammar);
export const examLevel = model => model?.level ?? 'B1';
export const modelsFor = (ctx, state) => [...ctx.modelTests.values()].filter(model => examLevel(model) === currentLevel(state));

// Which area a route belongs to, for remembering where the learner stopped.
export function areaOf(route) {
  if (route.view === 'lesson') return 'grammar';
  if (route.view === 'writing' && route.task) return 'writing';
  if (route.view === 'listening-trainer') return route.key && !['methode', 'texte'].includes(route.key) ? 'listening' : null;
  // A part that has no task yet is not a place to come back to.
  if (route.view === 'model-exams' && route.key && route.section) return route.placeholder ? null : route.section === 'schreiben' ? 'writing' : 'tests';
  if (route.view === 'quiz') {
    if (/^write-/.test(route.key)) return 'writing';
    if (/^exam-/.test(route.key) || /^(b2-)?test$/.test(route.key)) return 'tests';
  }
  return null;
}

export function recordVisit(state, route, day) {
  const area = areaOf(route);
  if (!area) return false;
  const level = currentLevel(state);
  const stops = level === DEFAULT_LEVEL ? state.last : ((state.lastByLevel ||= {})[level] ||= {});
  const last = stops[area];
  if (last?.hash === route.hash && last.day === day) return false;
  stops[area] = { hash: route.hash, day };
  return true;
}

export function normalizeLast(raw, isDay) {
  const last = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return last;
  for (const area of ['grammar', 'listening', 'writing', 'tests']) {
    const entry = raw[area];
    if (entry && typeof entry.hash === 'string' && /^[a-z0-9/-]{1,120}$/i.test(entry.hash) && isDay(entry.day)) last[area] = { hash: entry.hash, day: entry.day };
  }
  return last;
}

export function grammarProgress(ctx, state) {
  const lessons = ctx.route.filter(lesson => inFilter(lesson, currentLevel(state)));
  return { done: lessons.filter(lesson => state.completed[lesson.id]).length, total: lessons.length };
}

// Writing tasks: the writing part of every mock exam and the everyday
// writing task of every grammar island.
export function writingTasks(ctx, state) {
  const exams = modelsFor(ctx, state).filter(model => model.sections.some(section => section.id === 'schreiben')).map(model => ({
    kind: 'exam', id: model.id, model, hash: `model-exams/${model.id}/schreiben`,
    done: Boolean(state.modelExams[model.id]?.schreiben?.writing?.trim())
  }));
  const everyday = [];
  for (const [id, task] of Object.entries(ctx.learning.islands || {})) {
    const key = `write-${task.lesson}`;
    if (!ctx.questions.has(key) || !inFilter(ctx.lessons.get(task.lesson), currentLevel(state))) continue;
    const run = state.runs[key];
    const answer = run?.answers?.[key];
    everyday.push({ kind: 'everyday', id, task, key, hash: `practice/${key}`,
      done: Boolean(state.results[key]), draft: !run?.finished && typeof answer === 'string' && Boolean(answer.trim()) });
  }
  return { exams, everyday };
}

export function writingProgress(ctx, state) {
  const { exams, everyday } = writingTasks(ctx, state);
  const all = [...exams, ...everyday];
  return { done: all.filter(task => task.done).length, total: all.length };
}

// Exam parts that can be checked (reading and Sprachbausteine).
export function modelProgress(model, state) {
  let done = 0;
  let total = 0;
  for (const section of model.sections) {
    if (!section.items.some(item => isScorable(section, item))) continue;
    total += 1;
    const draft = state.modelExams[model.id]?.[section.id];
    if (draft?.checked || draft?.previouslyChecked || lastReadingResult(section, draft)) done += 1;
  }
  return { done, total };
}

export function testsProgress(ctx, state) {
  let done = 0;
  let total = 0;
  for (const model of modelsFor(ctx, state)) {
    const progress = modelProgress(model, state);
    done += progress.done;
    total += progress.total;
  }
  return { done, total };
}

export function vocabProgress(state) {
  const entries = library(state);
  const [last] = entries;
  return { words: entries.length, last: last ? { word: last.text, day: last.day } : null };
}
