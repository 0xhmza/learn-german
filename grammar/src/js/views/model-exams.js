import { dictionaries, getLang, t, num } from '../i18n/index.js';
import { button, crumbs, de, esc, link, meter, prose } from '../components/html.js';
import { completionPercent, listingStatus, statusLabel } from '../components/listing.js';
import { lessonTitle } from '../content.js';
import { TAGS, draftOwner, examChoices, examFormat, examMistakeId, examParts, examResult, hasInlineGaps, hasWork, isFinished, isListening, isMatching, isPlaceholder, isReading, isScorable, isWriting, lastReadingResult, modelTags, partOf, readyParts, savedDraft } from '../engine/model-exams.js';
import { dropGap, wordChips, mountDragDrop, focusAfterPlacing } from '../components/dragdrop.js';
import { icons } from '../components/icons.js';
import { currentLevel, examLevel, levelHasContent, modelProgress, modelsFor } from '../engine/areas.js';
import { resumeCard, levelSoonCard } from '../components/widgets.js';
import { stopFor } from '../components/stops.js';
import { expectedWords, updateWritingMeter, writingMeter } from '../components/writing-meter.js';
import { w } from '../i18n/writing.js';
import { eachLanguage, rememberMistake } from '../engine/mistakes.js';
import { examFeedback } from '../engine/exam-feedback.js';
import { archiveExercise, archiveGroup, archiveOverview, scanWorkspace, sourcePages } from './exam-archive.js';
import { examIndexButton, syncExamIndex, toggleExamIndex } from '../components/panels.js';
import { exerciseBar, exerciseContext, examViewOf, partsOverview, rememberExamView, tagBadge, viewSwitch } from './exam-parts.js';

const routeFor = (model, section) => `model-exams/${model.id}${section ? `/${section.id}` : ''}`;
const partTitle = section => section.title?.[getLang()] ? esc(section.title[getLang()]) : t('examPartTitle')[partOf(section)];
// The second task of a part is called "Text B" or "Aufgabe B".
const versionTitle = (section, at) => t(isWriting(section) ? 'examVersionTask' : 'examVersionText', 'AB'[at]);
const sectionTitle = (model, section) => {
  const versions = model.sections.filter(entry => partOf(entry) === partOf(section));
  return versions.length > 1 ? `${partTitle(section)} · ${versionTitle(section, versions.indexOf(section))}` : partTitle(section);
};
const modelTitle = model => model.title?.[getLang()] ?? t('examArchiveExercise', model.archive?.label);
const modelNumber = model => t('examModel', num(model.number));
const savedSection = (app, model, section) => savedDraft(app.state, model, section) || {};
const partsDone = ({ done, total }) => t('examSectionsDone', num(done), num(total));
const percentLabel = ({ done, total }) => `<bdi dir="ltr">${num(completionPercent(done, total))}%</bdi>`;
const plain = value => num(value).replace(/[.,٬٫\s]/g, '');
const tagBadges = model => modelTags(model).length ? `<span class="exam-tags">${modelTags(model).map(tagBadge).join('')}</span>` : '';

// Where an exercise comes from: the strongest evidence first, then the
// community collections it was found in.
function originPanel(section) {
  const { origin, tag } = section;
  if (!tag) return '';
  if (!origin) {
    const where = section.sheet && tag !== 'telc-official' ? `${t('examArchiveTitle')} · ${t('examArchiveExercise', num(Number(section.sheet)))}` : t('examTagHelp')[tag];
    return `<p class="panel exam-origin exam-origin-note">${tagBadge(tag)} ${esc(where)}</p>`;
  }
  const pages = list => esc(list.length > 2 ? `${list[0]}–${list.at(-1)}` : list.join(', '));
  const sources = (origin.sources ?? []).map(source => `<li>${tagBadge(source.tag)} <span lang="de" dir="ltr">${esc(source.publisher)}</span>${source.pages?.length ? ` · ${t('examPages', pages(source.pages))}` : ''}<br>
      <small>${esc(t('examOriginWhy')[source.why] ?? '')}</small></li>`).join('');
  const reported = origin.reported ? `<li>${tagBadge('reported')} ${t('examOriginReported', num(origin.reported.count), esc(origin.reported.years.map(plain).join(', ')))}
      <details><summary>${t('examOriginFiles')}</summary><ul lang="de" dir="ltr">${origin.reported.files.map(file => `<li>${esc(file)}</li>`).join('')}</ul></details></li>` : '';
  return `<details class="panel exam-origin"><summary>${tagBadge(section.tag)} ${t('examOrigin')}</summary><ul>${sources}${reported}</ul></details>`;
}

export function title(app, route) {
  const model = app.ctx.modelTests.get(route.key);
  return model ? modelTitle(model) : route.archive ? partTitle({ id: route.archive }) : t('examTrainerTitle');
}

function partsReady(model) {
  const ready = readyParts(model).length;
  const total = examParts(model).length;
  return ready === total ? t('examPartsAll', num(total)) : t('examPartsReady', num(ready), num(total));
}

function examCard({ model, done, total, status, writing }) {
  const progress = { done, total };
  return `<li><a href="#${routeFor(model)}" class="panel exam-card">
    <div class="exam-card-title">
      <p class="study-meta">${modelNumber(model)}</p>
      <h3>${esc(modelTitle(model))}</h3>${tagBadges(model)}
      <p class="study-meta">${partsReady(model)}</p>
    </div>
    <span class="exam-card-detail">${listingStatus(status)}${writing ? `<small>${t('taskDraft')}</small>` : ''}</span>
    ${total ? `<div class="exam-card-progress">
      <span>${partsDone(progress)}<strong>${percentLabel(progress)}</strong></span>
      ${meter(done, total, partsDone(progress))}
    </div>` : '<div></div>'}
    ${icons.chevron}
  </a></li>`;
}

function examChart(exams) {
  const progress = { done: 0, total: 0 };
  const counts = { done: 0, started: 0, new: 0 };
  for (const { done, total, status } of exams) {
    progress.done += done;
    progress.total += total;
    counts[status]++;
  }
  const columns = exams.map(exam => {
    const { model, done, total, status } = exam;
    const label = `${modelNumber(model)} · ${modelTitle(model)} · ${statusLabel(status)} · ${partsDone(exam)}`;
    return `<li><a class="exam-chart-column ${status}" href="#${routeFor(model)}" aria-label="${esc(label)}" title="${esc(label)}">
      <span class="exam-chart-bars" aria-hidden="true">${Array.from({ length: total }, (_, i) =>
        `<i${i < done ? ' class="filled"' : ''}></i>`).join('')}</span>
      <span aria-hidden="true">${num(model.number)}</span>
    </a></li>`;
  }).join('');
  return `<section class="exam-overview" aria-labelledby="exam-overview-title">
    <div class="exam-overview-score">
      <h2 id="exam-overview-title">${t('examOverallProgress')}</h2>
      <strong>${percentLabel(progress)}</strong>
      <p>${t('testsDone', num(progress.done), num(progress.total))}</p>
    </div>
    <div class="exam-overview-plot">
      <ol class="exam-chart" aria-describedby="exam-chart-scope">${columns}</ol>
      <p id="exam-chart-scope">${t('examChartScope')}</p>
      <ul class="exam-chart-legend">${Object.entries(counts).map(([status, count]) =>
        `<li class="${status}"><strong>${num(count)}</strong> ${esc(statusLabel(status))}</li>`).join('')}</ul>
    </div>
  </section>`;
}

function examEntry(app, model) {
  const drafts = model.sections.map(section => savedSection(app, model, section));
  const { done, total } = modelProgress(model, app.state);
  const usedSample = app.ctx.learning.examSample?.model === model.id && app.state.listeningSample;
  const started = done || usedSample || drafts.some(hasWork);
  return { model, done, total, status: total && done === total ? 'done' : started ? 'started' : 'new',
    writing: drafts.some(draft => draft.writing?.trim()) };
}

// The page of a level: what the exam looks like, the learner's progress, every
// model test and the archive. All level-specific data is in exam-levels.json.
function hero(info) {
  const { read, hear, write, speak, prepare } = info.minutes;
  const format = [t('examTimeRead', num(read)), t('examTimeHear', num(hear)), t('examTimeWrite', num(write)), t('examTimeSpeak', num(speak), num(prepare))];
  return `<header class="exam-hero">
    <div><p class="study-meta">${t('examTrainerTitle')}</p><h1>${de(info.title)}</h1><p>${t('examTrainerIntro')}</p>
      <div class="actions"><a href="${info.mock}" class="btn primary">${t('examOfficialMock')}</a>
        <a href="${info.official}" class="btn quiet" target="_blank" rel="noopener">${t('officialExam')}</a></div></div>
    <section class="exam-format" aria-labelledby="exam-format-title"><h2 id="exam-format-title">${t('examOfficialFormat')}</h2>
      <ul>${format.map(line => `<li>${line}</li>`).join('')}</ul>
    </section>
  </header>`;
}

function tagFilter(exams, current) {
  const count = id => exams.filter(({ model }) => modelTags(model).includes(id)).length;
  const used = TAGS.filter(count);
  if (!used.length) return '';
  const chip = (id, label) => `<a class="exam-filter" href="#model-exams${id ? `/tag-${id}` : ''}" ${(current ?? '') === id ? 'aria-current="page"' : ''}>${label}</a>`;
  return `<nav class="exam-filters" aria-label="${esc(t('examFilterNav'))}">${chip('', t('examFilterAll', num(exams.length)))}${
    used.map(id => chip(id, `${esc(t('examTags')[id])} (${num(count(id))})`)).join('')}</nav>
    <details class="exam-tag-help"><summary>${t('examTagsHeading')}</summary><dl>${used.map(id => `<dd>${tagBadge(id)} ${esc(t('examTagHelp')[id])}</dd>`).join('')}</dl></details>`;
}

function list(app, route) {
  const level = currentLevel(app.state);
  const info = app.ctx.examLevels[level];
  const exams = modelsFor(app.ctx, app.state).filter(model => !model.archive).sort((a, b) => a.number - b.number)
    .map(model => examEntry(app, model));
  if (!info || !levelHasContent(level) || !exams.length) {
    return `<header class="page-head exam-intro"><h1>${t('examTrainerTitle')}</h1><p>${t('examTrainerIntro')}</p></header>${levelSoonCard()}`;
  }
  if (examViewOf(app, route) === 'parts') return `${hero(info)}${viewSwitch('parts')}${partsOverview(app, route)}`;
  const shown = route?.tag ? exams.filter(({ model }) => modelTags(model).includes(route.tag)) : exams;
  const stop = stopFor(app, 'tests');
  return `${hero(info)}${viewSwitch('exams')}${examChart(exams)}
    <section aria-labelledby="exam-catalog-title">
      <div class="listing-heading"><h2 id="exam-catalog-title">${t('allModels', num(exams.length))}</h2><div data-listing-controls></div></div>
      ${tagFilter(exams, route?.tag)}
      ${stop ? resumeCard({ stop }) : ''}
      <ul class="exam-catalog" data-listing>${shown.map(examCard).join('')}</ul>
    </section>
    ${info.archive ? archiveOverview(app) : ''}`;
}

const groups = [['lesen', 'examGroupRead'], ['sprache', 'examGroupLang'], ['hoeren', 'examGroupListen'], ['schreiben', 'examGroupWrite'], ['sprechen', 'examGroupSpeak']];

// The index of an exam: one entry per part, however many versions it has.
function menu(app, model, current, sample) {
  const parts = examParts(model);
  return `<nav class="exam-menu" id="exam-index" ${current ? '' : 'data-listing'} aria-label="${t('examParts')}">${groups.map(([prefix, label]) => {
    const own = parts.filter(part => part.id.startsWith(prefix));
    if (!own.length) return '';
    return `<section class="exam-menu-section">${own.length > 1 ? `<h2>${t(label)}</h2>` : ''}<ul>${own.map(({ sections }) => {
      const drafts = sections.map(section => savedSection(app, model, section));
      const finished = drafts.every((draft, i) => isFinished(sections[i], draft));
      const status = finished ? 'done' : drafts.some(hasWork) ? 'started' : 'new';
      const note = sections.every(isPlaceholder) ? `<small>${t('examSoon')}</small>`
        : !current ? listingStatus(status) : status !== 'new' ? `<small>${t(status === 'done' ? 'examChecked' : 'examInProgress')}</small>` : '';
      return `<li><a href="#${routeFor(model, sections[0])}" ${sections.some(section => section.id === current) ? 'aria-current="location"' : ''}>
        <span>${partTitle(sections[0])}</span>${note}</a></li>`;
    }).join('')}</ul></section>`;
  }).join('')}
    ${sample ? `<section class="exam-menu-section"><h2>${t('independentExam')}</h2><ul>
      ${[['audio-practice', 'listeningSample'], ['speaking-practice', 'speakingSample']].map(([id, label]) =>
        `<li><a href="#${routeFor(model, { id })}" ${current === id ? 'aria-current="location"' : ''}>${t(label)}</a></li>`).join('')}
    </ul></section>` : ''}</nav>`;
}

// Above an open part: show or hide the index, go to the part before or after.
function toolbar(model, section) {
  const parts = examParts(model);
  const at = section ? parts.findIndex(part => part.sections.includes(section)) : -1;
  const step = (part, label) => part ? `<a class="btn quiet" href="#${routeFor(model, part.sections[0])}" title="${partTitle(part.sections[0])}">${t(label)}</a>` : '';
  return `<div class="exam-toolbar">${examIndexButton()}${at < 0 ? '' : `<span class="exam-steps">${step(parts[at - 1], 'examPartBack')}${step(parts[at + 1], 'examPartNext')}</span>`}</div>`;
}

function versionTabs(model, section) {
  const versions = model.sections.filter(entry => partOf(entry) === partOf(section));
  return versions.length < 2 ? '' : `<nav class="exam-tabs" aria-label="${esc(t('examVersions'))}">${versions.map((entry, i) =>
    `<a href="#${routeFor(model, entry)}" ${entry === section ? 'aria-current="page"' : ''}>${versionTitle(entry, i)}</a>`).join('')}</nav>
    ${isWriting(section) ? `<p class="study-meta">${t('examVersionChoice')}</p>` : ''}`;
}

export function render(app, route) {
  if (route.archive && currentLevel(app.state) === 'B2') return archiveGroup(app, route.archive);
  const model = app.ctx.modelTests.get(route.key);
  if (!model) return list(app, route);
  if (examLevel(model) !== currentLevel(app.state)) return levelSoonCard('h1');
  const section = model.sections.find(part => part.id === route.section);
  if (model.archive) return archiveExercise(app, model, section ?? model.sections[0], renderPart, renderItem);
  const sample = app.ctx.learning.examSample?.model === model.id ? app.ctx.learning.examSample : null;
  const sampleRoute = route.section === 'audio-practice' || route.section === 'speaking-practice';
  const open = Boolean(section || sampleRoute);
  const name = esc(modelTitle(model));
  const exercise = section && examViewOf(app) === 'parts' ? exerciseContext(app, model, section) : null;
  const heading = section ? sectionTitle(model, section) : sampleRoute ? t(route.section === 'audio-practice' ? 'listeningSample' : 'speakingSample') : name;
  const draft = !open && model.sections.find(part => isWriting(part) && savedSection(app, model, part).writing?.trim());
  const body = section ? section.speaking ? renderSpeaking(section) : section.writing ? renderWriting(app, model, section, sample) : renderPart(app, model, section)
    : sampleRoute && sample ? renderSample(route.section, sample, app.ctx.examAudio) : '';
  if (exercise) {
    return `${crumbs([['model-exams', t('examTrainerNav')], [exercise.route, exercise.partLabel], [null, exercise.label]])}
      <section class="simple-banner practice-head"><h1>${exercise.partLabel} · ${exercise.label}</h1>
        <p><a href="#${routeFor(model)}">${modelNumber(model)} · ${name}</a></p></section>
      ${exerciseBar(exercise)}
      <div class="exam-layout"><div class="exam-main">${body}</div></div>`;
  }
  return `${crumbs([section?.writing ? ['schreiben', t('navWriting')] : ['model-exams', t('examTrainerNav')], [open ? routeFor(model) : null, name], ...(open ? [[null, heading]] : [])])}
    <section class="simple-banner practice-head"><h1>${heading}</h1>
      <p>${open ? `${modelNumber(model)} · ${name}` : `${modelNumber(model)} · ${partsReady(model)}`}</p>${open ? '' : tagBadges(model)}</section>
    ${open ? toolbar(model, section) : ''}
    <div class="exam-layout ${open ? 'with-part' : ''}">${menu(app, model, route.section, sample)}
      ${open ? `<div class="exam-main">${section ? versionTabs(model, section) : ''}${body}</div>`
        : `<div class="actions">${link(routeFor(model, readyParts(model)[0].sections[0]), t('startHere'), 'primary')}${draft ? link(routeFor(model, draft), t('resumeWriting')) : ''}</div>`}</div>`;
}

function renderWriting(app, model, section, sample) {
  const { intro, greeting, body, closing, instruction, points, notes } = section.writing;
  const reply = savedSection(app, model, section).writing || '';
  const expected = section.writing.words ?? (sample ? expectedWords({ model: sample.writingReply.join(' ') }) : 100);
  const example = section.writing.example ?? sample?.writingReply;
  return `<div class="exam-writing-workspace">
    <div class="exam-writing-grid">
      <section class="panel exam-writing-source" aria-labelledby="exam-writing-message-title">
        <h2 id="exam-writing-message-title">${t('examWritingMessage')}</h2>
        <div lang="de" dir="ltr">
          <p class="exam-writing-intro">${esc(intro)}</p>
          <blockquote class="exam-writing-message">
            ${greeting ? `<p>${esc(greeting)}</p>` : ''}
            ${body.map(paragraph => `<p>${esc(paragraph)}</p>`).join('')}
            ${closing?.length ? `<p class="exam-writing-closing">${closing.map(esc).join('<br>')}</p>` : ''}
          </blockquote>
        </div>
      </section>
      <div class="exam-writing-response">
        <section class="panel exam-writing-task" aria-labelledby="exam-writing-task-title">
          <h2 id="exam-writing-task-title">${t('examWritingTask')}</h2>
          <div lang="de" dir="ltr">
            <p id="exam-writing-instruction">${esc(instruction)}</p>
            <ul class="exam-writing-points">${points.map(point => `<li>${esc(point)}</li>`).join('')}</ul>
            <div class="exam-writing-notes">${notes.map(note => `<p>${esc(note)}</p>`).join('')}</div>
          </div>
        </section>
        <section class="panel exam-writing-editor writing-editor" aria-labelledby="exam-writing-label">
          <div class="exam-writing-editor-header">
            <h2><label id="exam-writing-label" for="exam-writing">${t('examWritten')}</label></h2>
          </div>
          <textarea id="exam-writing" name="writing-response" autocomplete="off" maxlength="30000" lang="de" dir="ltr" aria-describedby="exam-writing-instruction exam-writing-storage exam-writing-meter">
${esc(reply)}</textarea>
          ${writingMeter('exam-writing', expected, reply)}
          <p id="exam-writing-storage" class="exam-writing-storage">${esc(w('expectedHelp'))} ${t('examWritingStorage')}</p>
        </section>
      </div>
    </div>
    <details class="panel writing-review"><summary>${t('writingReview')}</summary>
      <ul>${t('writingCriteria').map(criterion => `<li>${esc(criterion)}</li>`).join('')}</ul>
      ${example ? `<details><summary>${t('writingExample')}</summary><div lang="de" dir="ltr">${example.map(paragraph => `<p>${esc(paragraph)}</p>`).join('')}</div></details>` : ''}
    </details>
    ${originPanel(section)}
  </div>`;
}

function renderSpeaking(section) {
  return `<section class="panel exam-sample">
    <p>${t('examSpeakingHelp')}</p>
    <ol lang="de" dir="ltr">${section.speaking.map(task =>
      `<li><h2>${esc(task.title)}</h2><p>${esc(task.prompt)}</p></li>`).join('')}</ol>
  </section>`;
}

function renderSample(part, sample, audioSource) {
  if (part === 'speaking-practice') return `<section class="panel exam-sample"><p>${t('speakingHow')}</p>
    <ol lang="de" dir="ltr">${sample.speaking.map(prompt => `<li>${esc(prompt)}</li>`).join('')}</ol></section>`;
  const { items, transcript } = sample.listening;
  return `<section class="panel exam-sample"><p>${t('listenFirst')}</p>
    <audio controls preload="metadata" aria-label="${esc(t('listeningSample'))}" src="${esc(audioSource())}"></audio>
    ${items.map((item, i) => `<fieldset><legend lang="de" dir="ltr">${esc(item.prompt)}</legend>
      ${[['true', 'correctWord'], ['false', 'incorrectWord']].map(([value, label]) =>
        `<label><input type="radio" name="listening-${i}" value="${value}"> ${t(label)}</label>`).join('')}</fieldset>`).join('')}
    ${button('check-listening-sample', t('listeningCheck'), 'primary')}
    <div id="listening-result" tabindex="-1" aria-live="polite"></div>
    <details><summary>${t('examTranscript')}</summary><p lang="de" dir="ltr">${esc(transcript)}</p></details></section>`;
}

const isTextMatch = section => partOf(section) === 'lesen-1' && !section.worksheet && !section.scanOnly && Boolean(section.choices);
const usedMap = (responses = {}) => new Map(Object.entries(responses).filter(([, code]) => code && code !== 'x').map(([n, code]) => [code, Number(n)]));
const trackedItems = section => {
  const scorable = section.items.filter(item => isScorable(section, item));
  return scorable.length ? scorable : section.items;
};
const formatChoice = (code, label) => code === 'x' ? `X · ${t('examNoAd')}` : label ? `${code.toUpperCase()} · ${label}` : code.toUpperCase();
const choiceText = (choices, code) => code === 'x' ? `<bdi dir="ltr">X</bdi> · ${t('examNoAd')}` : de(formatChoice(code, choices[code]));
const usedTag = n => `<span class="exam-used-tag"${n ? '' : ' hidden'}>${n ? `→ ${num(n)}` : ''}</span>`;

function renderPartBar(section, responses, score, checked) {
  if (checked) {
    const pct = Math.round((score.correct / score.total) * 100);
    const label = t('examScore', num(score.correct), num(score.total));
    return `<div class="exam-score-banner ${pct >= 75 ? 'good' : pct >= 50 ? 'warn' : 'bad'}" id="exam-result" tabindex="-1">
      <div class="exam-score-head"><h2>${label}</h2><span class="exam-score-pill"><bdi dir="ltr">${num(pct)}%</bdi></span></div>${meter(score.correct, score.total, label)}</div>`;
  }
  const items = trackedItems(section);
  const done = items.filter(item => responses[item.number]).length;
  const guide = t('examPartGuide')[partOf(section)];
  const label = t('examAnswered', num(done), num(items.length));
  return `<div class="exam-part-bar">${guide ? `<p class="exam-part-guide">${esc(guide)}</p>` : ''}
    ${items.length ? `<div class="exam-progress-wrap" data-exam-progress="${items.length}"><span class="exam-progress-label">${label}</span>${meter(done, items.length, label)}</div>` : ''}</div>`;
}

// The text of a part. In Sprachbausteine the gaps are filled in place: part 1
// with a dropdown per gap, part 2 by dragging words from the list.
function renderPassage(section, responses = {}, checked = false) {
  const gapText = hasInlineGaps(section);
  const promoteTitle = partOf(section) === 'lesen-2' && !gapText && section.passage?.length > 1;
  const gap = number => {
    const item = section.items.find(entry => entry.number === number);
    if (!gapText || !item) return `<strong class="exam-gap">${num(number)}</strong>`;
    const choices = examChoices(section, item);
    const value = responses[number];
    if (checked) {
      if (!isScorable(section, item)) return `<span class="exam-gap" title="${esc(t('examNotScored'))}">${num(number)}</span>`;
      const right = value === item.answer;
      return `<button type="button" class="exam-filled ${right ? 'good' : 'bad'}" data-action="exam-explain" data-gap="${number}"
        aria-controls="exam-feedback-${number}" aria-label="${esc(`${t('blank', num(number))} · ${choices[item.answer]} · ${t('examWhy')}`)}">
        <small aria-hidden="true">${num(number)}</small>${right ? '' : value ? `<s>${esc(choices[value])}</s>` : '—'}<b>${esc(choices[item.answer])}</b>
      </button>`;
    }
    if (isMatching(section)) return dropGap({ key: String(number), number, value, label: value ? choices[value] : '' });
    return `<span class="gap-slot"><span class="gap-no" aria-hidden="true">${num(number)}</span><select data-exam-item="${number}" name="exam-item-${number}" class="${value ? 'has-value' : ''}" aria-label="${esc(t('blank', num(number)))}">
      <option value="">—</option>${Object.entries(choices).map(([code, label]) => `<option value="${esc(code)}" ${value === code ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select></span>`;
  };
  return section.passage?.map((line, i) => promoteTitle && !i
    ? `<h3 class="exam-article-title">${esc(line)}</h3>`
    : `<p>${line.split(/(\{\d+\})/g).map(piece => /^\{\d+\}$/.test(piece)
      ? gap(Number(piece.slice(1, -1))) : esc(piece)).join('')}</p>`).join('') || '';
}

function renderHeadings(section, responses = {}) {
  const used = usedMap(responses);
  const entries = Object.entries(section.choices);
  return `<details class="panel exam-bank-panel" open><summary>${t('examHeadings')} <span class="exam-bank-count" dir="ltr">(${num(entries.length)})</span></summary>
    <ul class="exam-headings-grid" lang="de" dir="ltr">${entries.map(([code, label]) => {
      const n = used.get(code);
      return `<li class="exam-heading-chip${n ? ' used' : ''}" data-bank-code="${esc(code)}"><b class="exam-code">${esc(code.toUpperCase())}</b><span class="exam-heading-text">${esc(label)}</span>${usedTag(n)}</li>`;
    }).join('')}</ul></details>`;
}

function renderAds(ads, responses = {}) {
  const used = usedMap(responses);
  return `<details class="panel exam-ads" open><summary>${t('examAds')} <span class="exam-bank-count" dir="ltr">(${num(ads.length)})</span></summary>
    <ul class="exam-ad-grid" lang="de" dir="ltr">${ads.map(ad => {
      const n = used.get(ad.code);
      return `<li class="exam-ad${n ? ' used' : ''}" data-bank-code="${esc(ad.code)}"><h3><b class="exam-code">${esc(ad.code.toUpperCase())}</b><span>${esc(ad.title)}</span>${usedTag(n)}</h3><p>${esc(ad.text)}</p></li>`;
    }).join('')}</ul></details>`;
}

function renderVariants(section) {
  return (section.variants || []).map(variant => `<details class="panel exam-variant">
    <summary>${t('examVariant')}</summary>
    <ol start="${variant.items[0].number}" lang="de" dir="ltr">${variant.items.map(item => `<li>${esc(item.prompt)}
      <ol type="a">${Object.values(item.choices).map(value => `<li>${esc(value)}</li>`).join('')}</ol></li>`).join('')}</ol>
    <details><summary>${t('examSolutions')}</summary>
      <ul lang="de" dir="ltr">${variant.items.map(item => `<li>${num(item.number)} · <b>${esc(item.answer.toUpperCase())}</b> ${esc(item.choices[item.answer])}</li>`).join('')}</ul>
    </details>
  </details>`).join('');
}

function renderPart(app, model, section) {
  if (isPlaceholder(section)) {
    return `<div class="exam-part"><section class="panel exam-placeholder"><h2>${t('examPlaceholderTitle')}</h2>
      <p>${t('examPlaceholderHelp', num(Number(section.sheet)))}</p></section>${originPanel(section)}</div>`;
  }
  if (section.scanOnly) return `<div class="exam-part">${scanWorkspace(section, savedSection(app, model, section), renderItem)}${originPanel(section)}</div>`;
  const draft = savedSection(app, model, section);
  const listening = isListening(section);
  const gapText = hasInlineGaps(section);
  const textMatch = isTextMatch(section);
  const { responses = {} } = draft;
  const score = examResult(section, responses);
  const checked = score.total > 0 && draft.checked;
  const passage = textMatch ? '' : renderPassage(section, responses, checked);
  const used = new Set(Object.values(responses));
  const bank = section.worksheet || textMatch ? '' : section.choices && gapText && !checked
    ? wordChips(Object.entries(section.choices).map(([value, label]) => [value, label, used.has(value)]), t('wordBank'))
    : section.choices ? `<ul class="exam-bank" lang="de" dir="ltr">${Object.entries(section.choices).map(([value, label]) => `<li><b>${value.toUpperCase()}</b> ${esc(label)}</li>`).join('')}</ul>` : '';
  const audio = section.scene ? app.ctx.sceneAudio(app.ctx.listeningScenes.get(section.scene)) : section.audio;
  const actionBtn = score.total ? `<div class="actions study-actions">${button(checked ? 'exam-edit' : 'exam-check', t(checked ? 'examPracticeAgain' : 'examCheck'), 'primary')}</div>` : '';
  const exercise = `${gapText ? (checked ? `<div class="exam-questions exam-gap-feedback"><h3>${t('examWhy')}</h3>
    ${section.items.filter(item => isScorable(section, item)).map(item => renderGapFeedback(app, model, section, item, responses)).join('')}</div>` : '')
    : textMatch ? `<div class="exam-text-list">${section.items.map((item, i) => renderTextCard(section, item, i, responses, checked)).join('')}</div>`
    : `<div class="exam-questions">${section.items.map(item => renderItem(section, item, responses, checked)).join('')}</div>`}${actionBtn}`;
  const bar = !section.worksheet && section.items.length ? renderPartBar(section, responses, score, checked) : '';
  const reader = textMatch ? '' : section.worksheet ? sourcePages(section.worksheet.pages, section.worksheet.edition)
    : section.ads ? renderAds(section.ads, responses)
    : isReading(section) && passage ? `<section class="panel exam-reading" aria-label="${esc(t('examReadingPassage'))}">${bank}<div class="exam-passage" lang="de" dir="ltr">${passage}</div></section>` : '';
  return `<div class="exam-part">
      ${bar}
      ${section.partialBank ? `<p class="notice">${t('examPartialBank', num(Object.keys(section.choices).length))}</p>` : ''}
      ${audio ? `<audio controls preload="metadata" aria-label="${esc(partTitle(section))}" src="${esc(audio)}"></audio>`
        : listening ? `<p class="notice">${t('examNoAudio')}</p>` : ''}
      ${textMatch ? `${renderHeadings(section, responses)}${exercise}`
        : reader ? `${!checked ? `<div class="exam-jump">${button('exam-goto-sheet', t('examToSheet'), 'quiet')}</div>` : ''}
        <div class="exam-workspace"><div id="exam-task-text" tabindex="-1">${reader}</div>
        <section class="panel exam-paper" id="exam-answer-sheet" tabindex="-1"><h2>${t('examAnswerSheet')}</h2>
          ${!checked ? `<div class="exam-jump">${button('exam-goto-text', t('examToText'), 'quiet')}</div>` : ''}${exercise}</section></div>`
        : `<section class="panel exam-paper">
          ${gapText && !checked && isMatching(section) ? `<div class="drag-layout">${bank}<div class="exam-passage gap-text" lang="de" dir="ltr">${passage}</div></div>${exercise}`
            : `${passage ? `<div class="exam-passage ${gapText ? 'gap-text' : ''}" lang="de" dir="ltr">${passage}</div>` : ''}${bank}${exercise}`}
        </section>`}
      ${checked && section.scene ? `<details class="panel exam-source"><summary>${t('examTranscript')}</summary><div class="exam-transcript" lang="de" dir="ltr">${
        app.ctx.listeningScenes.get(section.scene).lines.map(line => `<p>${esc(line.text)}</p>`).join('')}</div></details>` : ''}
      ${renderVariants(section)}
      ${originPanel(section)}
    </div>`;
}

function renderGapFeedback(app, model, section, item, responses) {
  const feedback = examFeedback(app.ctx.examFeedback, model.id, section.id, item.number);
  const choices = examChoices(section, item);
  const value = responses[item.number];
  const correct = value === item.answer;
  const lesson = feedback && app.ctx.lessons.get(feedback.lesson);
  const guide = feedback && app.ctx.examFeedback.guides[feedback.lesson];
  const target = lesson ? `lesson/${lesson.id}` : guide ? `grammatik/kurzlektion/${feedback.lesson}` : '';
  const label = lesson ? lessonTitle(lesson, getLang()) : guide?.title[getLang() === 'ar' ? 1 : 0];
  return `<details class="result-row exam-feedback-row" id="exam-feedback-${item.number}"><summary>
    <bdi>${num(item.number)}.</bdi> ${de(choices[item.answer])}
    <span class="exam-mark ${correct ? 'good' : 'bad'}">${t(correct ? 'examRight' : value ? 'examWrong' : 'examUnanswered')}</span>
    ${icons.chevron}
  </summary><div class="exam-feedback-body">
    ${value && !correct ? `<p>${t('yourAnswer')} · ${de(choices[value])}</p>` : ''}
    ${feedback ? `<p>${prose(feedback[getLang()])}</p>` : item.explain ? `<p lang="de" dir="ltr">${esc(item.explain)}</p>` : ''}
    ${target ? `<a class="exam-lesson-link" href="#${target}" target="_blank" rel="noopener" title="${esc(t('examOpenLesson'))}">${prose(label)} ↗<span class="sr-only"> · ${t('examOpenLesson')}</span></a>` : ''}
  </div></details>`;
}

function renderFeedback(section, item, choices, value, correct) {
  if (!isScorable(section, item)) {
    return `<div class="exam-mark">
      <strong>${t('examNotScored')}</strong>
      ${item.printedAnswer ? `<p>${t('examPrintedAnswer')} · ${choiceText(choices, item.printedAnswer)}</p>` : ''}
      ${item.explain ? `<p lang="de" dir="ltr">${esc(item.explain)}</p>` : ''}
    </div>`;
  }
  return `<div class="exam-mark ${correct ? 'good' : 'bad'}">
    <strong>${t(correct ? 'examRight' : value ? 'examWrong' : 'examUnanswered')}</strong>
    ${value && !correct ? `<p>${t('yourAnswer')} · ${choiceText(choices, value)}</p>` : ''}
    <p>${t('examCorrectAnswer')} · ${choiceText(choices, item.answer)}</p>
    ${item.printedAnswer && item.printedAnswer !== item.answer ? `<p>${t('examPrintedAnswer')} · ${choiceText(choices, item.printedAnswer)}</p>` : ''}
    ${item.explain ? `<p lang="de" dir="ltr">${esc(item.explain)}</p>` : ''}
  </div>`;
}

function renderSelect(section, item, choices, value, responses, id, placeholderKey = 'examChoose') {
  return `<select class="exam-select${value ? ' has-value' : ''}" data-exam-item="${item.number}" name="exam-item-${item.number}" aria-labelledby="${id}" lang="de" dir="ltr">
    <option value="" lang="${getLang()}" dir="auto">${esc(t(placeholderKey))}</option>${Object.entries(choices).map(([code, label]) => {
      const disabled = isMatching(section) && code !== 'x' && Object.entries(responses).some(([n, answer]) => Number(n) !== item.number && code === answer);
      return `<option value="${esc(code)}" ${code === 'x' ? `lang="${getLang()}" dir="auto"` : ''} ${value === code ? 'selected' : ''} ${disabled ? 'disabled' : ''}>${esc(formatChoice(code, label))}</option>`;
    }).join('')}</select>`;
}

function renderChoiceRadios(item, choices, value, id, tf = false) {
  return `<div class="exam-choice-list${tf ? ' is-tf' : ''}" role="radiogroup" aria-labelledby="${id}">${Object.entries(choices).map(([code, label]) => {
    const selected = value === code;
    return `<label class="exam-choice-option${selected ? ' selected' : ''}">
      <input type="radio" data-exam-item="${item.number}" name="exam-item-${item.number}" value="${esc(code)}" ${selected ? 'checked' : ''}>
      <span class="exam-choice-key" dir="ltr">${esc(tf ? (code === '+' ? '+' : '−') : code.toUpperCase())}</span>
      <span class="exam-choice-text" ${tf ? '' : 'lang="de" dir="ltr"'}>${tf ? t(code === '+' ? 'correctWord' : 'incorrectWord') : esc(label)}</span>
    </label>`;
  }).join('')}</div>`;
}

function renderTextCard(section, item, index, responses, checked) {
  const id = `exam-question-${item.number}`;
  const choices = examChoices(section, item);
  const value = responses[item.number];
  const correct = value === item.answer;
  const scorable = isScorable(section, item);
  const status = checked
    ? `<span class="exam-status-chip ${scorable ? (correct ? 'good' : 'bad') : ''}">${t(!scorable ? 'examNotScored' : correct ? 'examRight' : value ? 'examWrong' : 'examUnanswered')}</span>`
    : `<span class="exam-picked-pill${value ? ' has-value' : ''}" data-picked-for="${item.number}" dir="ltr">${value ? esc(value.toUpperCase()) : '—'}</span>`;
  return `<article class="panel exam-text-card${checked ? (correct ? ' is-good' : ' is-bad') : ''}" data-exam-card="${item.number}" aria-labelledby="${id}">
    <header class="exam-text-card-head"><bdi class="exam-number-badge">${num(item.number)}</bdi><h3 id="${id}">${t('examTextLabel', num(item.number))}</h3>${status}</header>
    <p class="exam-text-body" lang="de" dir="ltr">${esc((section.passage?.[index] ?? item.prompt ?? '').replace(/^\d+\s*·\s*/, ''))}</p>
    <div class="exam-text-card-control">${!checked ? renderSelect(section, item, choices, value, responses, id, 'examChooseHeading') : renderFeedback(section, item, choices, value, correct)}</div>
  </article>`;
}

function renderItem(section, item, responses, checked) {
  const id = `exam-question-${item.number}`;
  const choices = examChoices(section, item);
  const value = responses[item.number];
  const sheetOnly = section.scanOnly || section.worksheet;
  const tf = !sheetOnly && examFormat(section) === 'true-false';
  const control = tf || (!sheetOnly && partOf(section) === 'lesen-2' && !hasInlineGaps(section))
    ? renderChoiceRadios(item, choices, value, id, tf)
    : renderSelect(section, item, choices, value, responses, id);
  return `<section class="exam-item" aria-labelledby="${id}">
    <p class="exam-question" id="${id}"><bdi class="${sheetOnly ? 'exam-number' : 'exam-number-badge'}">${num(item.number)}</bdi>
      ${item.prompt ? `<span lang="de" dir="ltr">${esc(item.prompt)}</span>` :
        `<span class="${sheetOnly ? 'sr-only' : ''}">${t(sheetOnly ? 'examQuestionLabel' : 'blank', num(item.number))}</span>`}</p>
    ${!checked ? control : renderFeedback(section, item, choices, value, value === item.answer)}</section>`;
}

const openSection = app => app.ctx.modelTests.get(app.route.key).sections.find(part => part.id === app.route.section);

function updateDraft(app, change) {
  const section = openSection(app);
  app.store.update(state => {
    const saved = state.modelExams[draftOwner({ id: app.route.key }, section)] ||= {};
    const draft = saved[section.id] ||= {};
    change(draft, state);
  });
}

export function onInput(app, event) {
  const input = event.target;
  if (input.id !== 'exam-writing') return;
  updateDraft(app, draft => { draft.writing = input.value; });
  updateWritingMeter(input);
}

function syncProgress(section, responses) {
  const wrap = document.querySelector('[data-exam-progress]');
  if (!wrap) return;
  const items = trackedItems(section);
  const done = items.filter(item => responses[item.number]).length;
  const total = Number(wrap.dataset.examProgress) || items.length;
  const label = t('examAnswered', num(done), num(total));
  const bar = wrap.querySelector('progress');
  wrap.querySelector('.exam-progress-label').textContent = label;
  bar.value = done;
  bar.setAttribute('aria-label', label);
}

function syncBank(responses) {
  const used = usedMap(responses);
  for (const el of document.querySelectorAll('[data-bank-code]')) {
    const n = used.get(el.dataset.bankCode);
    el.classList.toggle('used', Boolean(n));
    const tag = el.querySelector('.exam-used-tag');
    if (tag) { tag.textContent = n ? `→ ${num(n)}` : ''; tag.hidden = !n; }
  }
  for (const pill of document.querySelectorAll('[data-picked-for]')) {
    const code = responses[pill.dataset.pickedFor];
    pill.textContent = code ? code.toUpperCase() : '—';
    pill.classList.toggle('has-value', Boolean(code));
  }
}

export function onChange(app, event) {
  const control = event.target;
  if (!control.matches('[data-exam-item]')) return;
  const section = openSection(app);
  const key = control.dataset.examItem;
  const isRadio = control.type === 'radio';
  updateDraft(app, draft => {
    const responses = draft.responses ||= {};
    if (control.value) responses[key] = control.value;
    else delete responses[key];
    if (isRadio) {
      for (const input of document.querySelectorAll(`input[name="${control.name}"]`)) {
        input.closest('.exam-choice-option')?.classList.toggle('selected', input.checked);
      }
    } else {
      control.classList.toggle('has-value', Boolean(control.value));
      if (isMatching(section)) {
        const used = new Set(Object.values(responses));
        for (const sibling of document.querySelectorAll('select[data-exam-item]')) {
          for (const option of sibling.options) option.disabled = option.value !== 'x' && option.value !== sibling.value && used.has(option.value);
        }
        syncBank(responses);
      }
    }
    syncProgress(section, responses);
  });
}

function check(app, checked) {
  const exam = app.ctx.modelTests.get(app.route.key);
  const section = openSection(app);
  updateDraft(app, (draft, state) => {
    if (checked && !draft.checked) {
      for (const item of section.items.filter(item => isScorable(section, item))) {
        const choices = examChoices(section, item);
        const label = code => code === 'x' ? eachLanguage(lang => dictionaries[lang].examNoAd) : choices[code];
        const response = draft.responses?.[item.number];
        if (!response) continue;
        const marker = `{${item.number}}`;
        const prompt = item.prompt || section.passage?.find(line => line.includes(marker))?.replace(marker, ' […] ');
        const feedback = examFeedback(app.ctx.examFeedback, exam.id, section.id, item.number);
        const ruleLesson = feedback && app.ctx.lessons.get(feedback.lesson);
        const guide = feedback && app.ctx.examFeedback.guides[feedback.lesson];
        rememberMistake(state, app.day(), {
          source: 'exam', topic: feedback?.lesson ?? partOf(section), id: examMistakeId(exam, section, item.number), level: examLevel(exam),
          title: ruleLesson ? eachLanguage(lang => lessonTitle(ruleLesson, lang)) : guide ? { de: guide.title[0], ar: guide.title[1] }
            : eachLanguage(lang => dictionaries[lang].examPartTitle[partOf(section)]), prompt,
          choices: Object.keys(choices).map(label), answer: label(item.answer), actual: label(response), href: routeFor(exam, section),
          explain: feedback ?? item.explain, ...(section.scene && { audio: { scene: section.scene } })
        }, response === item.answer);
      }
    }
    if (isReading(section)) {
      if (checked) delete draft.readingResult;
      else if (draft.checked) draft.readingResult = lastReadingResult(section, draft);
    }
    if (!checked && draft.checked) draft.previouslyChecked = true;
    draft.checked = checked;
  });
  app.rerender({ keepScroll: false });
  document.querySelector(checked ? '#exam-result' : '[data-exam-item]')?.focus();
}

const focusScroll = (app, el, block = 'start') => {
  if (!el) return;
  el.focus({ preventScroll: true });
  el.scrollIntoView?.({ block, behavior: app.reduceMotion() ? 'auto' : 'smooth' });
};

export const actions = {
  'exam-index': () => toggleExamIndex(),
  'exam-explain'(app, target) {
    const feedback = document.getElementById(`exam-feedback-${target.dataset.gap}`);
    if (!feedback) return;
    feedback.open = true;
    feedback.querySelector('summary')?.focus({ preventScroll: true });
    feedback.scrollIntoView?.({ block: 'nearest', behavior: app.reduceMotion() ? 'auto' : 'smooth' });
  },
  'exam-check': app => check(app, true),
  'exam-edit': app => check(app, false),
  'exam-goto-sheet': app => focusScroll(app, document.querySelector('#exam-answer-sheet')),
  'exam-goto-text': app => focusScroll(app, document.querySelector('#exam-task-text')),
  'exam-self-review'(app) {
    updateDraft(app, draft => { draft.reviewed = !draft.reviewed; });
    app.rerender();
    document.querySelector('[data-action="exam-self-review"]')?.focus({ preventScroll: true });
  },
  'check-listening-sample'(app) {
    const items = app.ctx.learning.examSample.listening.items;
    const answers = items.map((item, i) => document.querySelector(`[name="listening-${i}"]:checked`)?.value);
    const result = document.querySelector('#listening-result');
    const missing = answers.findIndex(answer => answer === undefined);
    if (missing !== -1) {
      result.textContent = t('listeningComplete');
      document.querySelector(`[name="listening-${missing}"]`)?.focus();
      return;
    }
    const right = items.filter((item, i) => item.answer === answers[i]).length;
    app.store.update(state => {
      state.listeningSample = { correct: right, total: items.length };
      items.forEach((item, i) => {
        const label = value => eachLanguage(lang => dictionaries[lang][value === 'true' ? 'correctWord' : 'incorrectWord']);
        rememberMistake(state, app.day(), {
          source: 'exam', topic: 'listening-sample', id: String(i), level: 'B1',
          title: eachLanguage(lang => dictionaries[lang].navListening), prompt: item.prompt,
          choices: ['true', 'false'].map(label), answer: label(item.answer), actual: label(answers[i]), explain: item.quote,
          href: `model-exams/${app.ctx.learning.examSample.model}/audio-practice`, audio: { sample: true }
        }, item.answer === answers[i]);
      });
    });
    result.innerHTML = `<p><strong>${t('examScore', num(right), num(items.length))}</strong></p><ol>${items.map((item, i) =>
      `<li class="exam-mark ${item.answer === answers[i] ? 'good' : 'bad'}">${t(item.answer === 'true' ? 'correctWord' : 'incorrectWord')} · ${de(item.quote)}</li>`).join('')}</ol>`;
    result.focus();
  }
};

// Sprachbausteine part 2: drag words from the list into the gaps.
export function mount(app, root, route) {
  rememberExamView(app, route);
  syncExamIndex(root);
  const editor = root.querySelector('#exam-writing');
  if (editor) updateWritingMeter(editor);
  const model = app.ctx.modelTests.get(route.key);
  const section = model?.sections.find(part => part.id === route.section);
  if (!section || section.scanOnly || !hasInlineGaps(section) || !isMatching(section)) return null;
  const write = (key, value, keyboard) => {
    updateDraft(app, draft => {
      const responses = draft.responses ||= {};
      for (const [number, answer] of Object.entries(responses)) if (value && answer === value) delete responses[number];
      if (value) responses[key] = value;
      else delete responses[key];
    });
    app.rerender();
    if (keyboard) focusAfterPlacing(document.querySelector('#content'), key);
  };
  return mountDragDrop(root, { place: write, clear: (key, keyboard) => write(key, '', keyboard) });
}
