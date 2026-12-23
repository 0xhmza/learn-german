// Hash routes. Unknown or malformed routes fall back to the dashboard;
// links from the original B1.1 file keep working.
import { parseRunKey } from './engine/runs.js';
import { cefrBySlug } from './cefr.js';
import { TAGS, currentExamHash } from './engine/model-exams.js';
import { GAMES } from './engine/games.js';
import { PART_ORDER } from './engine/exercises.js';

// Pages of the Hörtraining (#hoertraining/<key>).
const TRAINER = new Set(['runde', 'einstufung', 'texte', 'methode', 'diktat', 'laute', 'zahlen', 'satzende', 'alltag', 'karten']);

export function parse(hash, ctx) {
  const raw = String(hash || '').replace(/^#/, '').split('?')[0];
  const parts = raw.split('/');
  const [view, key, extra] = parts;
  const home = { view: 'home', key: null, hash: 'home', tab: 'home' };
  if (view === 'model-exams' && parts.length <= 3) {
    if (ctx.examAliases?.has(key)) return parse(currentExamHash(ctx.examAliases, raw), ctx);
    if (key?.startsWith('tag-') && TAGS.includes(key.slice(4)) && extra === undefined) return { view, key: null, tag: key.slice(4), mode: 'exams', hash: raw, tab: 'model-exams' };
    // The two views of the exam page: by exam and by exercise type.
    if (extra === undefined && (key === 'pruefungen' || key === 'aufgaben')) return { view, key: null, mode: key === 'pruefungen' ? 'exams' : 'parts', hash: raw, tab: 'model-exams' };
    if (extra === undefined && key?.startsWith('teil-') && PART_ORDER.includes(key.slice(5))) return { view, key: null, mode: 'parts', part: key.slice(5), hash: raw, tab: 'model-exams' };
    const archive = key?.startsWith('archiv-') && ctx.examArchive?.groups.has(key.slice(7)) ? key.slice(7) : null;
    if (archive && extra === undefined) return { view, key, archive, hash: raw, tab: 'model-exams' };
    const exam = ctx.modelTests.get(key);
    if (key === undefined || exam) {
      const sample = exam && ctx.learning.examSample?.model === exam.id;
      const section = sample && ['audio-practice', 'speaking-practice'].includes(extra) ? extra
        : exam?.sections.find(section => section.id === extra)?.id ?? (exam?.archive ? exam.sections[0].id : undefined);
      const placeholder = exam?.sections.find(part => part.id === section)?.placeholder === true;
      return { view, key, section, hash: raw, tab: 'model-exams', ...(placeholder && { placeholder }) };
    }
  }
  // Games are the same on every level. The Verben-Gym moved here from the grammar page.
  const setupOrPlay = extra === undefined || extra === 'einstellungen';
  if (key === 'verben-gym' && parts.length <= 3 && setupOrPlay && (view === 'spiele' || view === 'grammatik')) {
    return { view: 'verb-gym', key: extra ?? null, hash: ['spiele', ...parts.slice(1)].join('/'), tab: 'games', ...(view === 'grammatik' && { moved: true }) };
  }
  if (view === 'spiele' && parts.length <= 3 && (key === undefined ? extra === undefined : GAMES.includes(key) && setupOrPlay)) {
    return { view: 'games', key: key ?? null, setup: extra === 'einstellungen', hash: raw, tab: 'games' };
  }
  if (view === 'grammatik' && key === 'kurzlektion' && parts.length === 3 && Object.hasOwn(ctx.examFeedback?.guides ?? {}, extra)) {
    return { view: 'grammar-guide', key: extra, hash: raw, tab: 'grammar' };
  }
  if (view === 'vokabeln' && key === 'karten' && parts.length === 2) return { view: 'flashcards', key: 'library', hash: raw, tab: 'vocab' };
  if (!raw || extra !== undefined) return home;
  if (view === 'vokabeln' && key === undefined) return { view: 'vocab', key: null, hash: raw, tab: 'vocab' };
  if (view === 'schreiben') {
    const task = ctx.writingExercises?.has(key) ?? false;
    if (key === undefined || key === 'bereit' || ctx.writingChapters?.has(key) || task) {
      return { view: 'writing', key: key ?? null, task, hash: raw, tab: 'writing' };
    }
  }
  if (view === 'karten' && (key === undefined || key === 'heute' || ctx.flash?.byId.has(key))) return { view: 'flashcards', key: key ?? null, hash: raw, tab: 'flash' };
  if (view === 'hoertraining' && (key === undefined || TRAINER.has(key) || (key.startsWith('text-') && ctx.listenTrainer?.textById.has(key.slice(5))))) {
    return { view: 'listening-trainer', key: key ?? null, hash: raw, tab: 'listening' };
  }
  if (view === 'hoeren' && (key === undefined || ['serien', 'check'].includes(key) ||
    (key === 'folgen' && ctx.listeningEpisodeLibrary) || ctx.listeningScenes?.has(key) ||
    [...(ctx.listeningChapters ?? []), ...(ctx.listeningSeries ?? [])].some(chapter => chapter.id === key))) {
    return { view: 'listening', key: key ?? null, hash: raw, tab: 'listening' };
  }
  if (view === 'topics' && key === undefined) return { view: 'topics', key: null, hash: raw, tab: 'grammar' };
  if (view === 'grammatik' && key === undefined) return { view: 'grammar', key: null, hash: raw, tab: 'grammar' };
  if (view === 'fehler' && key === undefined) return { view: 'mistakes', key: null, hash: raw, tab: 'mistakes' };
  if (view === 'level' && (key === undefined || cefrBySlug.has(key))) return { view: 'level', key: key ?? null, hash: raw, tab: 'home' };
  if (view === 'island' && ctx.islandById.has(key)) return { view, key, hash: raw, tab: 'grammar' };
  if (view === 'lesson' && ctx.lessons.has(key)) return { view, key, hash: raw, tab: 'grammar' };
  if (view === 'cards' && (key === undefined || ctx.decks.has(key))) return { view, key, hash: raw, tab: 'practice' };
  const libraries = { readings: ctx.readings, sprachbausteine: ctx.sprachbausteine };
  if (Object.hasOwn(libraries, view) && (key === undefined || libraries[view].has(key))) return { view, key, hash: raw, tab: 'practice' };
  if (view === 'practice') {
    if (key === undefined || key === '') return { view: 'practice', key: null, hash: 'practice', tab: 'practice' };
    if (/^unit-\d+$/.test(key)) return { view: 'practice', key: null, hash: 'practice', tab: 'practice' };
    if (parseRunKey(ctx, key)) return { view: 'quiz', key, hash: raw, tab: 'practice' };
    return { view: 'practice', key: null, hash: 'practice', tab: 'practice' };
  }
  if ((view === 'progress' || view === 'settings') && key === undefined) return { view, key: null, hash: view, tab: view === 'progress' ? 'progress' : 'settings' };
  return home;
}
