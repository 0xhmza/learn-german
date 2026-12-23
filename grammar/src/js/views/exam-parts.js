// The exam page sorted by exercise type: one tab per exam part with every task
// of that part, and the way from one task to the next.
import { getLang, num, t } from '../i18n/index.js';
import { esc, link, meter } from '../components/html.js';
import { listingStatus } from '../components/listing.js';
import { resumeCard } from '../components/widgets.js';
import { stopFor } from '../components/stops.js';
import { currentLevel, examLevel } from '../engine/areas.js';
import { catalogFor, findExercise } from '../engine/exercises.js';
import { hasWork, isFinished, savedDraft } from '../engine/model-exams.js';

export const tagBadge = tag => `<span class="exam-tag exam-tag-${tag}" title="${esc(t('examTagHelp')[tag])}">${esc(t('examTags')[tag])}</span>`;

const partLabel = part => t('examTabs')[part];
const partRoute = part => `model-exams/teil-${part}`;

// Which of the two views applies: the one in the address, else the one the
// learner used last on this level, else the level's own.
export function examViewOf(app, route) {
  const level = currentLevel(app.state);
  return route?.mode ?? app.state.settings.examView?.[level] ?? app.ctx.examLevels[level]?.view ?? 'exams';
}

export function rememberExamView(app, route) {
  const level = currentLevel(app.state);
  if (!route.mode || app.state.settings.examView?.[level] === route.mode) return;
  app.store.update(state => { (state.settings.examView ||= {})[level] = route.mode; });
}

export function viewSwitch(current) {
  const option = (id, href, label) => `<a href="#${href}" ${current === id ? 'aria-current="true"' : ''}>${t(label)}</a>`;
  return `<nav class="exam-view-switch" aria-label="${esc(t('examViewNav'))}">
    ${option('parts', 'model-exams/aufgaben', 'examViewParts')}${option('exams', 'model-exams/pruefungen', 'examViewExams')}</nav>`;
}

// A task with copies opens the copy the learner worked on.
function progressOf(app, exercise) {
  const copies = exercise.copies.map(copy => ({ ...copy, draft: savedDraft(app.state, copy.model, copy.section) || {} }));
  const finished = copies.find(copy => isFinished(copy.section, copy.draft));
  const started = copies.find(copy => hasWork(copy.draft));
  return { copy: finished ?? started ?? copies[0], status: finished ? 'done' : started ? 'started' : 'new' };
}

const hrefOf = ({ model, section }) => `model-exams/${model.id}/${section.id}`;
const greeting = /^(sehr geehrte|liebe|lieber|hallo|guten tag)\b/i;
const short = text => text.length > 80 ? `${text.slice(0, 80).replace(/\s+\S*$/, '')} …` : text;

// The first words that tell tasks of one part apart.
export function previewOf(section) {
  const lines = section.writing ? [section.writing.greeting, ...section.writing.body]
    : section.passage ?? section.items?.map(item => item.prompt) ?? [];
  const line = lines.find(text => text && !greeting.test(text)) ??
    section.ads?.slice(0, 3).map(ad => ad.title).join(' · ') ?? section.speaking?.[0].title ?? '';
  return short(line.replace(/^\d+ · /, '').replace(/\{\d+\}/g, '…'));
}

const examList = exams => exams.length ? t('examInModels', exams.map(model => num(model.number)).join(getLang() === 'ar' ? '، ' : ', ')) : '';

function card(app, exercise, at) {
  const { copy, status } = progressOf(app, exercise);
  const { model, section } = copy;
  const sheet = exercise.scan ? model.archive : null;
  const preview = sheet ? sheet.title ?? model.title?.[getLang()] ?? '' : previewOf(section);
  const meta = [sheet ? t('examArchiveExercise', esc(sheet.label)) : '', examList(exercise.exams)].filter(Boolean).join(' · ');
  return `<li><a href="#${hrefOf(copy)}" class="panel exercise-card ${status}">
    <span class="exercise-number">${t('examExercise', num(at + 1))}</span>
    <span class="exercise-preview" ${preview ? 'lang="de" dir="ltr"' : ''}>${esc(preview || t('examArchiveScan'))}</span>
    <span class="exercise-meta">${section.tag && !sheet ? tagBadge(section.tag) : ''}${meta ? `<small>${meta}</small>` : ''}</span>
    <span class="exercise-status">${listingStatus(status)}</span>
  </a></li>`;
}

export function partsOverview(app, route) {
  const catalog = catalogFor(app.ctx, currentLevel(app.state), examLevel);
  const part = catalog.has(route?.part) ? route.part : catalog.keys().next().value;
  const counts = entry => {
    const all = [...entry.tasks, ...entry.scans];
    return { total: all.length, done: all.filter(exercise => progressOf(app, exercise).status === 'done').length };
  };
  const tabs = [...catalog].map(([id, entry]) => {
    const { done, total } = counts(entry);
    return `<a href="#${partRoute(id)}" ${id === part ? 'aria-current="page"' : ''}><span>${partLabel(id)}</span>
      <small><bdi dir="ltr">${num(done)}/${num(total)}</bdi></small></a>`;
  }).join('');
  const entry = catalog.get(part);
  const { done, total } = counts(entry);
  const stop = stopFor(app, 'tests');
  const listed = (exercises, from = 0) => `<ul class="exercise-list" data-listing>${exercises.map((exercise, i) => card(app, exercise, from + i)).join('')}</ul>`;
  return `<nav class="exam-part-tabs" aria-label="${esc(t('examParts'))}">${tabs}</nav>
    <section aria-labelledby="exercise-title">
      <div class="listing-heading"><h2 id="exercise-title">${partLabel(part)} · ${t('examExerciseCount', total, num(total))}</h2><div data-listing-controls></div></div>
      <div class="exercise-progress"><span>${t('examExercisesDone', num(done), num(total))}</span>${meter(done, total, t('examExercisesDone', num(done), num(total)))}</div>
      ${stop ? resumeCard({ stop }) : ''}
      ${entry.tasks.length ? listed(entry.tasks) : ''}
      ${entry.scans.length ? `<h3 class="exercise-group">${t('examScansTitle')}</h3>${listed(entry.scans, entry.tasks.length)}` : ''}
      ${entry.missing && !entry.scans.length ? `<p class="notice">${t('examSheetsLocal', num(entry.missing))}</p>` : ''}
    </section>`;
}

// The open task seen as one of its part: its number and its neighbours.
export function exerciseContext(app, model, section) {
  const found = findExercise(catalogFor(app.ctx, currentLevel(app.state), examLevel), model.id, section.id);
  if (!found) return null;
  const { part, list, at } = found;
  const neighbour = index => list[index] ? hrefOf(progressOf(app, list[index]).copy) : null;
  return { route: partRoute(part), partLabel: partLabel(part), label: t('examExercise', num(at + 1)), back: neighbour(at - 1), next: neighbour(at + 1) };
}

export function exerciseBar({ route, back, next }) {
  return `<div class="exam-toolbar">${link(route, t('examAllExercises'), 'secondary')}
    <span class="exam-steps">${back ? link(back, t('examExerciseBack'), 'quiet') : ''}${next ? link(next, t('examExerciseNext'), 'quiet') : ''}</span></div>`;
}
