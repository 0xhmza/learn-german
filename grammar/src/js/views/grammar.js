// Grammar page: where the learner stopped, then the course path of the
// grammar islands (B1). Other levels show what is still missing.
import { t, num, getLang } from '../i18n/index.js';
import { courseFilter, inFilter, lessonTitle } from '../content.js';
import { nextLesson, overall } from '../engine/progress.js';
import { currentLevel, levelHasContent } from '../engine/areas.js';
import { renderCourse } from '../components/path.js';
import { resumeCard, levelSoonCard } from '../components/widgets.js';
import { stopFor } from '../components/stops.js';
import { icons } from '../components/icons.js';
import { esc, prose, link, button, crumbs, levelChip } from '../components/html.js';
import { gymCard } from './verb-gym.js';

export const title = () => t('courseGrammar');

function resume(app) {
  const { ctx, state } = app;
  const lang = getLang();
  const stop = stopFor(app, 'grammar');
  const next = nextLesson(ctx, state);
  if (stop) {
    // A finished lesson: offer the next one as well.
    if (stop.done && next && next.id !== stop.lesson.id) {
      stop.action = `${link(`lesson/${next.id}`, `${t('nextLessonShort')}: ${prose(lessonTitle(next, lang))}`, 'primary')}${stop.action}`;
    }
    return resumeCard({ stop });
  }
  const level = currentLevel(state);
  const first = next || ctx.route.find(lesson => inFilter(lesson, level));
  return resumeCard({
    empty: {
      title: `${prose(lessonTitle(first, lang))} ${levelChip(first.level)}`,
      detail: ctx.learning.outcomes?.[first.id]?.[lang] ? prose(ctx.learning.outcomes[first.id][lang]) : '',
      action: ctx.levels.filter(item => inFilter({ level: item.id }, level)).map((item, i) =>
        button('start-level', t('startLevel', item.id), i ? 'secondary' : 'primary', `data-level="${item.id}"`)).join('')
    }
  });
}

export function render(app) {
  const { ctx, state } = app;
  const level = currentLevel(state);
  const heading = `${crumbs([['home', t('tabHome')], [null, t('courseGrammar')]])}
    <section class="page-head"><h1>${t('courseGrammar')}</h1></section>${gymCard(app)}`;
  if (!levelHasContent(level)) return `${heading}${levelSoonCard()}`;
  const filter = courseFilter(state);
  const stats = overall(ctx, state, filter);
  const course = overall(ctx, state, level);
  const percent = Math.round((stats.learned / Math.max(1, stats.lessons)) * 100);
  // The path marks the lesson the banner names, or the next open one.
  const stop = stopFor(app, 'grammar');
  const current = stop && !stop.done ? stop.lesson.id : nextLesson(ctx, state)?.id;
  const volumes = ctx.levels.filter(item => inFilter({ level: item.id }, level));
  const filters = [level, ...volumes.map(item => item.id)].map(id =>
    `<button type="button" class="filter-chip" data-action="filter" data-level="${id === level ? 'all' : id}" aria-pressed="${filter === id}">${id === level ? t('filterAll') : esc(id)}</button>`).join('');
  const indexes = level === 'B2' ? `<div class="actions course-indexes">${volumes.map(volume => {
    const local = ctx.bookIndexes.has(volume.id);
    const url = local ? `/exam-archive/index/${volume.id.toLowerCase()}.pdf` : volume.sample;
    return `<a class="btn quiet" href="${esc(url)}" ${local ? 'download' : 'target="_blank" rel="noopener"'}>${t('b2BookIndex')} · <bdi>${esc(volume.id)}</bdi></a>`;
  }).join('')}</div>` : '';
  return `${heading}
    ${resume(app)}
    <section class="home-section course" aria-labelledby="course-title">
      <div class="course-head">
        <span class="course-icon" aria-hidden="true">${icons.learn}</span>
        <div class="course-copy"><small>${t('yourCourse')}</small>
          <h2 id="course-title">${level === 'B2' ? '<bdi lang="de">Einfach weiter! Deutsch B2</bdi>' : t('grammarCourseName')}</h2>
          <p>${t('grammarCourseSub', num(course.lessons), num(course.islands))}</p></div>
        <a class="btn secondary search-btn" href="#topics">${icons.search}<span>${t('findRule')}</span></a>
      </div>
      <div class="course-tools">
        <div class="course-meter"><span>${t('topicsDone', num(stats.learned), num(stats.lessons))}</span>
          <span class="bar" aria-hidden="true"><i style="inline-size:${percent}%"></i></span></div>
        <div class="filter-group" role="group" aria-label="${esc(t('filterLabel'))}">${filters}</div>
      </div>
      ${indexes}
      <div class="modules" data-listing="rows">${renderCourse(app, current)}</div>
      ${ctx.chapters.filter(chapter => chapter.route && inFilter(chapter, filter)).map(chapter =>
        `<a class="panel exam-card study-followup" href="#${chapter.route}"><div><p class="study-meta">${t('roadmapChapter', num(chapter.chapter))}</p><h3><bdi lang="de">${esc(chapter.title)}</bdi></h3></div>${icons.chevron}</a>`).join('')}
    </section>`;
}

export const actions = {
  filter(app, target) {
    app.store.update(state => { state.settings.levelFilter = target.dataset.level; });
    app.rerender();
    document.querySelector('#content [data-action="filter"][aria-pressed="true"]')?.focus({ preventScroll: true });
  },
  'start-level'(app, target) {
    app.store.update(state => { state.settings.levelFilter = target.dataset.level; });
    const next = nextLesson(app.ctx, app.state);
    if (next) app.navigate(`lesson/${next.id}`);
  }
};
