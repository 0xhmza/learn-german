// Turns the saved "last stop" of an area into a title, a line with the
// date and a button that goes straight back.
import { t, num, getLang } from '../i18n/index.js';
import { courseLevel, lessonTitle, islandName } from '../content.js';
import { areaOf, currentLevel, examLevel, levelStops, modelsFor } from '../engine/areas.js';
import { parse } from '../router.js';
import { isWriting, partOf, savedDraft } from '../engine/model-exams.js';
import { esc, prose, link, formatDay } from './html.js';

const when = day => (day ? ` · ${t('lastOn', formatDay(day, 'long'))}` : '');

// Before stops were recorded: the first exam part or writing draft with
// saved work, shown without a date.
function earlierWork(ctx, state, area) {
  for (const model of modelsFor(ctx, state)) {
    for (const section of model.sections) {
      const draft = savedDraft(state, model, section);
      if (!draft) continue;
      const writing = isWriting(section);
      if (area === 'writing' && writing && draft.writing?.trim()) return { hash: `model-exams/${model.id}/${section.id}`, day: null };
      if (area === 'tests' && !writing && (draft.checked || draft.reviewed || Object.keys(draft.responses || {}).length)) return { hash: `model-exams/${model.id}/${section.id}`, day: null };
    }
  }
  return null;
}

export function stopFor(app, area) {
  const { ctx, state } = app;
  const lang = getLang();
  const entry = levelStops(state)?.[area];
  const entryRoute = entry && parse(entry.hash, ctx);
  const saved = entryRoute && areaOf(entryRoute) === area ? entry : null;
  if (area === 'grammar') {
    const id = saved ? entryRoute.key : state.lastLesson;
    const lesson = ctx.lessons.get(id);
    if (!lesson || courseLevel(lesson.level) !== currentLevel(state)) return null;
    const island = ctx.islandById.get(lesson.island);
    const done = Boolean(state.completed[lesson.id]);
    return {
      title: prose(lessonTitle(lesson, lang)),
      meta: `${esc(`${island.chapter ? t('roadmapChapter', num(island.chapter)) : t('moduleN', num(island.order))} · ${islandName(island, lang)}`)}${done ? ` · ${t('lessonFinished')}` : ''}${when(saved?.day)}`,
      action: link(`lesson/${lesson.id}`, t(done ? 'lessonRepeat' : 'continueHere'), done ? 'secondary' : 'primary'),
      lesson, done
    };
  }
  if (area === 'listening') {
    if (!saved) return null;
    const key = entryRoute.key;
    // A finished round or placement check is not a place to continue.
    const session = state.listenTrainer.session;
    if (['runde', 'einstufung'].includes(key) && !(session?.kind === key && session.day === app.day() && session.at < session.tasks.length)) return null;
    const text = key.startsWith('text-') ? ctx.listenTrainer.textById.get(key.slice(5)) : null;
    const name = text ? text.title[lang] : { runde: t('lisRound'), einstufung: t('lisPlacement') }[key] || t('lisModes')[key];
    return { title: esc(name), meta: `${esc(t('lisTrainer'))}${when(saved.day)}`, action: link(saved.hash, t('continueHere'), 'primary') };
  }
  const work = saved || earlierWork(ctx, state, area);
  if (!work) return null;
  const route = saved ? entryRoute : parse(work.hash, ctx);
  if (route.view === 'writing' && route.task) {
    if (currentLevel(state) !== 'B1') return null;
    const task = ctx.writingExercises.get(route.key);
    if (task.heldOut && !state.writingCourse[task.id]) return null;
    return { title: prose(task.title[lang]), meta: when(work.day).replace(/^ · /, ''), action: link(work.hash, t('continueHere'), 'primary') };
  }
  if (route.view === 'model-exams' && route.key) {
    const model = ctx.modelTests.get(route.key);
    if (examLevel(model) !== currentLevel(state)) return null;
    const sampleTitle = { 'audio-practice': 'listeningSample', 'speaking-practice': 'speakingSample' }[route.section];
    const section = model.sections.find(part => part.id === route.section);
    const title = section?.title?.[lang] ?? (sampleTitle ? t(sampleTitle)
      : t('examPartTitle')[section ? partOf(section) : route.section]);
    return {
      title: esc(title),
      meta: `${esc(model.archive ? model.title?.[lang] ?? t('examArchiveExercise', model.archive.label) : `${t('examModel', num(model.number))} · ${model.title[lang]}`)}${when(work.day)}`,
      action: link(work.hash, t('continueHere'), 'primary')
    };
  }
  if (route.view === 'quiz') {
    const write = /^write-(.+)$/.exec(route.key);
    const exam = /^exam-(.+)$/.exec(route.key);
    const lesson = write ? ctx.lessons.get(write[1]) : exam ? ctx.islandLessons(exam[1])[0] : null;
    if (lesson && courseLevel(lesson.level) !== currentLevel(state)) return null;
    const title = write ? t('realLifeTask') : exam ? t('examName', islandName(ctx.islandById.get(exam[1]), lang)) : t('testName');
    const meta = write ? `${prose(lessonTitle(ctx.lessons.get(write[1]), lang))}${when(work.day)}` : work.day ? t('lastOn', formatDay(work.day, 'long')) : '';
    return { title: esc(title), meta, action: link(work.hash, t('continueHere'), 'primary') };
  }
  return null;
}
