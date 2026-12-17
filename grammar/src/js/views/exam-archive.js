import { t, num } from '../i18n/index.js';
import { button, crumbs, esc, link } from '../components/html.js';
import { icons } from '../components/icons.js';
import { archiveRoute, isListening } from '../engine/model-exams.js';

const title = id => t('examPartTitle')[id];

function pageUrl(page, edition) {
  return `/exam-archive/${edition === 'official' ? 'official-pages' : 'pages'}/${page}.webp`;
}

export function sourcePages(pages, edition) {
  return `<div class="exam-source-pages">${pages.map((page, i) => `<figure class="exam-source-page">
    <a href="${pageUrl(page, edition)}" target="_blank" rel="noopener" aria-label="${esc(t('examOpenPage', num(page)))}">
      <img src="${pageUrl(page, edition)}" loading="${i ? 'lazy' : 'eager'}" decoding="async" alt="${esc(t('examPage', num(page)))}">
    </a>
    <figcaption>${edition === 'official' ? `${t('examOfficialEdition')} · ` : ''}${t('examPage', num(page))} · <a href="${pageUrl(page, edition)}" target="_blank" rel="noopener">${t('examEnlarge')}</a></figcaption>
  </figure>`).join('')}</div>`;
}

export function archiveOverview(app) {
  const { available, groups, indexPage, totalPages } = app.ctx.examArchive;
  return `<section class="archive-overview" aria-labelledby="archive-heading">
    <div class="section-row archive-heading"><div><h2 id="archive-heading">${t('examArchiveTitle')}</h2>
      <p>${t('examArchiveCoverage', num(totalPages))}</p></div>
      ${available ? `<a class="btn quiet" href="${pageUrl(indexPage)}" target="_blank" rel="noopener">${t('examArchiveIndex')}</a>` : ''}
    </div>
    ${available ? `<div class="archive-groups">${[...groups.values()].map(group => `<a class="panel exam-card" href="#${archiveRoute(group.id)}">
      <div><h3>${title(group.id)}</h3><p class="study-meta">${t('examArchiveCount', num(group.exercises.length))}</p></div>
      ${icons.chevron}</a>`).join('')}</div>` : `<p class="notice">${t('examArchiveLocal')}</p>`}
  </section>`;
}

function versionState(app, id, entry) {
  const draft = app.state.modelExams[entry.id]?.[id];
  if (draft?.checked) return ['examChecked', 'verified'];
  if (draft?.reviewed) return ['examSelfReviewed', ''];
  if (Object.keys(draft?.responses ?? {}).length) return ['examInProgress', ''];
  if (entry.title) return ['examArchiveVerified', 'verified'];
  return [entry.status === 'partial' ? 'examArchivePartial' : 'examArchiveScan', ''];
}

export function archiveGroup(app, id) {
  const group = app.ctx.examArchive.groups.get(id);
  const sorted = [...group.exercises.filter(entry => entry.title), ...group.exercises.filter(entry => !entry.title)];
  return `${crumbs([['model-exams', t('examTrainerNav')], [null, title(id)]])}
    <section class="simple-banner practice-head"><h1>${title(id)}</h1><p>${t('examArchiveTitle')} · ${t('examArchiveCount', num(sorted.length))}</p></section>
    ${app.ctx.examArchive.available ? `
      ${archiveTabs(app, id)}
      <p class="study-meta archive-source-note"><a href="${pageUrl(group.overview)}" target="_blank" rel="noopener">${t('examPartSource')}</a></p>
      ${isListening({ id }) ? `<p class="notice">${t('examArchiveAudioGroup')}</p>` : ''}
      <ul class="archive-variants">${sorted.map(entry => {
        const [label, style] = versionState(app, id, entry);
        return `<li><a class="panel archive-variant" href="#model-exams/${entry.id}/${id}">
          <bdi class="archive-number" dir="ltr">${esc(entry.label)}</bdi>
          <span><strong>${entry.title ? `<bdi lang="de" dir="ltr">${esc(entry.title)}</bdi>` : t('examArchiveExercise', esc(entry.label))}</strong>
          <small class="${style}">${t(label)}</small></span>${icons.chevron}</a></li>`;
      }).join('')}</ul>
    ` : `<p class="notice">${t('examArchiveLocal')}</p>`}`;
}

function archiveTabs(app, current) {
  return `<nav class="exam-tabs" aria-label="${esc(t('examParts'))}">${[...app.ctx.examArchive.groups.keys()].map(id =>
    `<a href="#${archiveRoute(id)}" ${current === id ? 'aria-current="location"' : ''}>${title(id)}</a>`).join('')}</nav>`;
}

// A scanned sheet next to its answer sheet, for the archive and for exams that
// take a part from it.
export function scanWorkspace(section, draft, renderItem, partial = false) {
  return `<p class="notice">${t(partial ? 'examArchivePartialHelp' : 'examArchiveSourceHelp')}</p>
      ${isListening(section) ? `<p class="notice">${t('examArchiveAudio')}</p>` : ''}
      ${section.items.length ? `<div class="exam-jump">${button('exam-goto-sheet', t('examToSheet'), 'quiet')}</div>` : ''}
      <div class="exam-workspace archive-scan-workspace ${section.items.length ? '' : 'no-sheet'}">
        <div id="exam-task-text" tabindex="-1">${sourcePages(section.source)}</div>
        ${section.items.length ? `<section class="panel archive-answer-sheet" id="exam-answer-sheet" tabindex="-1">
          <h2>${t('examAnswerSheet')}</h2><p class="study-meta">${t('examWritingStorage')}</p>
          <div class="exam-jump">${button('exam-goto-text', t('examToText'), 'quiet')}</div>
          <div class="archive-response-list">${section.items.map(item => renderItem(section, item, draft.responses || {}, false)).join('')}</div>
          ${button('exam-self-review', t(draft.reviewed ? 'examUndoReview' : 'examSelfReview'), draft.reviewed ? 'quiet' : 'secondary', `aria-pressed="${!!draft.reviewed}"`)}
          ${draft.reviewed ? `<p class="study-meta" role="status">${t('examSelfReviewed')}</p>` : ''}
        </section>` : ''}
      </div>`;
}

export function archiveExercise(app, model, section, renderNative, renderItem) {
  const group = app.ctx.examArchive.groups.get(section.id);
  const versions = group.exercises;
  const index = versions.findIndex(entry => entry.id === model.id);
  const entry = model.archive;
  const related = versions.find(other => other.label === entry.related);
  const draft = app.state.modelExams[model.id]?.[section.id] || {};
  const adjacent = (variant, label) => variant ? link(`model-exams/${variant.id}/${section.id}`, t(label), 'secondary') : '';
  return `${crumbs([['model-exams', t('examTrainerNav')], [archiveRoute(group.id), title(group.id)], [null, t('examArchiveExercise', esc(entry.label))]])}
    <section class="simple-banner practice-head archive-exercise-head">
      <h1>${model.title ? `<bdi lang="de" dir="ltr">${esc(model.title.de)}</bdi>` : t('examArchiveExercise', esc(entry.label))}</h1>
      <p>${title(group.id)} · ${model.title ? t('examArchiveVerified') : t('examArchiveScan')}</p>
    </section>
    <div class="archive-controls actions">
      ${link(archiveRoute(group.id), t('examArchiveAll'), 'quiet')}
      ${adjacent(versions[index - 1], 'examArchivePrevious')}
      ${adjacent(versions[index + 1], 'examArchiveNext')}
    </div>
    ${section.scanOnly ? `
      ${scanWorkspace(section, draft, renderItem, entry.status === 'partial')}
      ${related ? `<p>${link(`model-exams/${related.id}/${section.id}`, t('examArchiveRelated', esc(related.label)), 'quiet')}</p>` : ''}
    ` : `${renderNative(app, model, section)}
      <details class="panel exam-source"><summary>${t('examOriginal')}</summary>${sourcePages(section.source)}</details>`}
  `;
}
