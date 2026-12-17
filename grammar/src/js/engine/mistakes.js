import { localizeQuestion } from '../content.js';
import { isDay } from '../dates.js';
import { model, normalize } from './grading.js';

export const SOURCES = ['gym', 'games', 'grammar', 'writing', 'sprach', 'exam', 'listening', 'cards', 'reading'];
export const pair = (de, ar = de) => ({ de, ar });
export const eachLanguage = callback => pair(callback('de'), callback('ar'));
export const mistakeKey = item => `${item.source}:${item.topic}:${item.id}`;

const text = (value, limit = 900) => typeof value === 'string' ? value.slice(0, limit) : '';
const local = value => typeof value === 'string' ? pair(text(value)) : pair(text(value?.de), text(value?.ar ?? value?.de));
const keyPart = value => text(value, 180).trim();
const safeRoute = route => /^[a-z\d][a-z\d/-]*$/i.test(route ?? '') ? route : '';

function snapshot(item) {
  const { source } = item;
  const topic = keyPart(item.topic);
  const id = keyPart(item.id);
  if (!SOURCES.includes(source) || !topic || !id) return null;
  const entry = {
    source, topic, id, level: text(item.level, 12), title: local(item.title), prompt: local(item.prompt),
    answer: local(item.answer), explain: local(item.explain), actual: local(item.actual), href: safeRoute(item.href)
  };
  if (Array.isArray(item.choices)) entry.choices = item.choices.slice(0, 24).map(local);
  if (Array.isArray(item.parts) && Array.isArray(item.solutions) && item.parts.length === item.solutions.length + 1 &&
      item.solutions.length > 0 && item.solutions.length <= 12 && item.solutions.every(list => Array.isArray(list) && list.length > 0)) {
    entry.parts = item.parts.map(part => text(part));
    entry.solutions = item.solutions.map(list => list.slice(0, 12).map(value => text(value)));
  }
  if (item.self === true) entry.self = true;
  if (item.sourceOnly === true) entry.sourceOnly = true;
  if (item.audio) {
    const episode = text(item.audio.episode, 64);
    const scene = text(item.audio.scene, 80);
    const { start, end } = item.audio;
    if (/^(simpsons|spongebob)\.s\d{2}e\d{2}$/.test(episode) && Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end > start) {
      entry.audio = { episode, start, end };
    } else if (scene && /^[a-z\d-]+$/i.test(scene)) {
      entry.audio = { scene, ...(Number.isInteger(item.audio.segment) && item.audio.segment >= 0 ? { segment: item.audio.segment } : {}) };
    }
    else if (item.audio.sample === true) entry.audio = { sample: true };
    else if (item.audio.speech) entry.audio = { speech: text(item.audio.speech, 4500) };
  }
  if (['preis', 'uhrzeit', 'datum', 'jahr', 'telefon', 'zahl'].includes(item.number?.kind)) {
    entry.number = { kind: item.number.kind, answer: text(item.number.answer, 32) };
  }
  if (typeof item.flashCard === 'string') entry.flashCard = text(item.flashCard, 150);
  return entry;
}

export function rememberMistake(state, day, item, correct) {
  const key = mistakeKey(item);
  const log = state.mistakes ??= {};
  const old = log[key];
  if (correct) {
    if (old) old.streak = Math.min(2, old.streak + 1);
    return;
  }
  const entry = snapshot(item);
  if (entry) log[key] = { ...entry, misses: (old?.misses ?? 0) + 1, streak: 0, last: day };
}

export function normalizeMistakes(raw) {
  const log = {};
  for (const item of Object.values(raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {})) {
    if (!item || !Number.isSafeInteger(item.misses) || item.misses < 1 || !isDay(item.last)) continue;
    const entry = snapshot(item);
    if (entry) log[mistakeKey(entry)] = { ...entry, misses: item.misses, last: item.last, streak: [1, 2].includes(item.streak) ? item.streak : 0 };
  }
  return log;
}

export function summarizeMistakes(log, level = 'all') {
  const entries = Object.values(log).filter(item => level === 'all' || item.level.startsWith(level))
    .sort((a, b) => b.last.localeCompare(a.last) || b.misses - a.misses);
  const groups = new Map();
  for (const item of entries) {
    const id = `${item.source}:${item.topic}`;
    const group = groups.get(id) ?? { id, source: item.source, title: item.title, total: 0, open: 0 };
    group.total += item.misses;
    group.open += Number(item.streak < 2);
    groups.set(id, group);
  }
  return { entries, groups: [...groups.values()].sort((a, b) => b.total - a.total || b.open - a.open),
    total: entries.reduce((sum, item) => sum + item.misses, 0), open: entries.filter(item => item.streak < 2).length };
}

function formattedInput(question, input) {
  if (question.type === 'mcq') return question.options[input];
  if (question.type === 'cloze') return question.text.replace(/\{\{(\d+)\}\}/g, (_, i) => input?.[Number(i) - 1] || '…');
  if (question.type === 'order') return input?.map(index => question.items[index]).join(' ');
  return input;
}

export function questionMistake(ctx, raw, input, lang) {
  const lesson = ctx.lessons.get(raw.lesson);
  const localized = language => localizeQuestion(raw, language);
  const q = localized('de');
  const parts = q.type === 'cloze' ? q.text.split(/\{\{\d+\}\}/g) : undefined;
  return {
    source: 'grammar', topic: lesson.id, id: q.id, level: lesson.level,
    title: eachLanguage(language => lesson.i18n[language].title),
    prompt: eachLanguage(language => localized(language).prompt),
    answer: eachLanguage(language => { const question = localized(language); return model(question) ?? question.explain; }),
    explain: eachLanguage(language => localized(language).explain),
    actual: input === undefined ? '' : formattedInput(localized(lang || 'de'), input),
    href: `lesson/${lesson.id}`, self: q.type === 'text', parts, solutions: q.blanks,
    choices: q.type === 'mcq' ? q.options.map((_, i) => eachLanguage(language => localized(language).options[i])) : undefined
  };
}

export function mistakeCorrect(item, values, lang) {
  if (item.solutions) return item.solutions.every((variants, i) => variants.some(variant => normalize(variant) === normalize(values[i])));
  if (item.choices) return values[0] === item.answer[lang];
  return normalize(values[0]) === normalize(item.answer[lang]);
}
