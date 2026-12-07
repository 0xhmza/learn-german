import { dictionaries, getLang, t, num } from '../i18n/index.js';
import { button, crumbs, de, esc, link, meter, prose } from '../components/html.js';
import { completionPercent, listingStatus, statusLabel } from '../components/listing.js';
import { lessonTitle } from '../content.js';
import { examChoices, examResult, isListening, isMatching, isReading, isScorable, lastReadingResult } from '../engine/model-exams.js';
import { dropGap, wordChips, mountDragDrop, focusAfterPlacing } from '../components/dragdrop.js';
import { icons } from '../components/icons.js';
import { currentLevel, levelHasContent, modelProgress } from '../engine/areas.js';
import { resumeCard, levelSoonCard } from '../components/widgets.js';
import { stopFor } from '../components/stops.js';
import { expectedWords, updateWritingMeter, writingMeter } from '../components/writing-meter.js';
import { w } from '../i18n/writing.js';
import { eachLanguage, rememberMistake } from '../engine/mistakes.js';
import { examFeedback } from '../engine/exam-feedback.js';

const routeFor = (model, section) => `model-exams/${model.id}${section ? `/${section.id}` : ''}`;
const partTitle = section => t('examPartTitle')[section.id];
const modelTitle = model => model.title[getLang()];
const modelNumber = model => t('examModel', num(model.number));
const savedSection = (app, model, section) => app.state.modelExams[model.id]?.[section.id] || {};
const hasWork = draft => draft.checked || draft.previouslyChecked || draft.writing?.trim() || Object.keys(draft.responses || {}).length;
const partsDone = ({ done, total }) => t('examSectionsDone', num(done), num(total));
const percentLabel = ({ done, total }) => `<bdi dir="ltr">${num(completionPercent(done, total))}%</bdi>`;

export function title(app, route) {
  const model = app.ctx.modelTests.get(route.key);
  return model ? modelTitle(model) : t('examTrainerTitle');
}

function examCard({ model, done, total, status, writing }) {
  const progress = { done, total };
  return `<li><a href="#${routeFor(model)}" class="panel exam-card">
    <div class="exam-card-title">
      <p class="study-meta">${modelNumber(model)}</p>
      <h3>${esc(modelTitle(model))}</h3>
    </div>
    <span class="exam-card-detail">${listingStatus(status)}${writing ? `<small>${t('taskDraft')}</small>` : ''}</span>
    <div class="exam-card-progress">
      <span>${partsDone(progress)}<strong>${percentLabel(progress)}</strong></span>
      ${meter(done, total, partsDone(progress))}
    </div>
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

function list(app) {
  const models = [...app.ctx.modelTests.values()].sort((a, b) => a.number - b.number);
  const level = currentLevel(app.state);
  const head = `<header class="page-head exam-intro"><h1>${t('examTrainerTitle')}</h1><p>${t('examTrainerIntro')}</p></header>`;
  if (!levelHasContent(level) || !models.length) return head + levelSoonCard();
  const exams = models.map(model => {
    const saved = app.state.modelExams[model.id] || {};
    const { done, total } = modelProgress(model, app.state);
    const usedSample = app.ctx.learning.examSample?.model === model.id && app.state.listeningSample;
    const started = done || usedSample || Object.values(saved).some(hasWork);
    return { model, done, total, status: total && done === total ? 'done' : started ? 'started' : 'new',
      writing: Boolean(saved.schreiben?.writing?.trim()) };
  });
  const stop = stopFor(app, 'tests');
  return `${head}${examChart(exams)}
    <section aria-labelledby="exam-catalog-title">
      <div class="listing-heading"><h2 id="exam-catalog-title">${t('allModels', num(exams.length))}</h2><div data-listing-controls></div></div>
      ${stop ? resumeCard({ stop }) : ''}
      <ul class="exam-catalog" data-listing>${exams.map(examCard).join('')}</ul>
    </section>
    <p class="study-followup"><a href="https://www.telc.net/sprachpruefungen/deutsch/zertifikat-deutsch-telc-deutsch-b1/" target="_blank" rel="noopener">${t('officialExam')}</a></p>`;
}

const groups = [['lesen', 'examGroupRead'], ['sprache', 'examGroupLang'], ['hoeren', 'examGroupListen'], ['schreiben', 'examGroupWrite']];

function menu(app, model, current, sample) {
  return `<nav class="exam-menu" ${current ? '' : 'data-listing'} aria-label="${t('examParts')}">${groups.map(([prefix, label]) => `
    <section class="exam-menu-section">${prefix === 'schreiben' ? '' : `<h2>${t(label)}</h2>`}<ul>${model.sections.filter(section => section.id.startsWith(prefix)).map(section => {
      const draft = savedSection(app, model, section);
      const status = draft.checked || draft.previouslyChecked || lastReadingResult(section, draft) ? 'done' : hasWork(draft) ? 'started' : 'new';
      return `<li><a href="#${routeFor(model, section)}" ${current === section.id ? 'aria-current="location"' : ''}>
        <span>${partTitle(section)}</span>${!current ? listingStatus(status) : status !== 'new' ? `<small>${t(status === 'done' ? 'examChecked' : 'examInProgress')}</small>` : ''}</a></li>`;
    }).join('')}</ul></section>`).join('')}
    ${sample ? `<section class="exam-menu-section"><h2>${t('independentExam')}</h2><ul>
      ${[['audio-practice', 'listeningSample'], ['speaking-practice', 'speakingSample']].map(([id, label]) =>
        `<li><a href="#${routeFor(model, { id })}" ${current === id ? 'aria-current="location"' : ''}>${t(label)}</a></li>`).join('')}
    </ul></section>` : ''}</nav>`;
}

export function render(app, route) {
  const model = app.ctx.modelTests.get(route.key);
  if (!model) return list(app);
  const section = model.sections.find(part => part.id === route.section);
  const sample = app.ctx.learning.examSample?.model === model.id ? app.ctx.learning.examSample : null;
  const sampleRoute = route.section === 'audio-practice' || route.section === 'speaking-practice';
  const name = esc(modelTitle(model));
  const navigation = menu(app, model, route.section, sample);
  const writing = section?.id === 'schreiben';
  const heading = section ? partTitle(section) : sampleRoute ? t(route.section === 'audio-practice' ? 'listeningSample' : 'speakingSample') : name;
  const layout = writing
    ? `<details class="exam-writing-navigation">
        <summary>${t('examParts')}</summary>
        ${navigation}
      </details>
      ${renderWriting(app, model, section, sample)}`
    : `<div class="exam-layout ${section || sampleRoute ? 'with-part' : ''}">${navigation}
      ${section ? renderPart(app, model, section) : sampleRoute && sample ? renderSample(route.section, sample, app.ctx.examAudio) : `<div class="actions">${link(routeFor(model, model.sections[0]), t('startHere'), 'primary')}${savedSection(app, model, { id: 'schreiben' }).writing?.trim() ? link(`${routeFor(model)}/schreiben`, t('resumeWriting')) : ''}</div>`}</div>`;
  return `${crumbs([writing ? ['schreiben', t('navWriting')] : ['model-exams', t('examTrainerNav')], [section || sampleRoute ? routeFor(model) : null, name], ...(section || sampleRoute ? [[null, heading]] : [])])}
    <section class="simple-banner practice-head${writing ? ' exam-writing-heading' : ''}"><h1>${heading}</h1>
      <p>${section || sampleRoute ? `${modelNumber(model)} · ${name}` : modelNumber(model)}</p></section>
    ${layout}`;
}

function renderWriting(app, model, section, sample) {
  const { intro, greeting, body, closing, instruction, points, notes } = section.writing;
  const reply = savedSection(app, model, section).writing || '';
  const expected = sample ? expectedWords({ model: sample.writingReply.join(' ') }) : 100;
  return `<div class="exam-writing-workspace">
    <div class="exam-writing-grid">
      <section class="panel exam-writing-source" aria-labelledby="exam-writing-message-title">
        <h2 id="exam-writing-message-title">${t('examWritingMessage')}</h2>
        <div lang="de" dir="ltr">
          <p class="exam-writing-intro">${esc(intro)}</p>
          <blockquote class="exam-writing-message">
            <p>${esc(greeting)}</p>
            ${body.map(paragraph => `<p>${esc(paragraph)}</p>`).join('')}
            <p class="exam-writing-closing">${closing.map(esc).join('<br>')}</p>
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
      ${sample ? `<details><summary>${t('writingExample')}</summary><div lang="de" dir="ltr">${sample.writingReply.map(paragraph => `<p>${esc(paragraph)}</p>`).join('')}</div></details>` : ''}
    </details>
  </div>`;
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

const isGapText = section => section.id.startsWith('sprache-');

// The text of a part. In Sprachbausteine the gaps are filled in place: part 1
// with a dropdown per gap, part 2 by dragging words from the list.
function renderPassage(section, responses = {}, checked = false) {
  const gapText = isGapText(section);
  const gap = number => {
    const item = section.items.find(entry => entry.number === number);
    if (!gapText || !item) return `<strong class="exam-gap">${num(number)}</strong>`;
    const choices = examChoices(section, item);
    const value = responses[number];
    if (checked) {
      const right = value === item.answer;
      return `<button type="button" class="exam-filled ${right ? 'good' : 'bad'}" data-action="exam-explain" data-gap="${number}"
        aria-controls="exam-feedback-${number}" aria-label="${esc(`${t('blank', num(number))} · ${choices[item.answer]} · ${t('examWhy')}`)}">
        <small aria-hidden="true">${num(number)}</small>${right ? '' : value ? `<s>${esc(choices[value])}</s>` : '—'}<b>${esc(choices[item.answer])}</b>
      </button>`;
    }
    if (isMatching(section)) return dropGap({ key: String(number), number, value, label: value ? choices[value] : '' });
      return `<span class="gap-slot"><span class="gap-no" aria-hidden="true">${num(number)}</span><select data-exam-item="${number}" name="exam-item-${number}" aria-label="${esc(t('blank', num(number)))}">
      <option value="">—</option>${Object.entries(choices).map(([code, label]) => `<option value="${esc(code)}" ${value === code ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select></span>`;
  };
  return section.passage?.map(line => `<p>${line.split(/(\{\d+\})/g).map(piece => /^\{\d+\}$/.test(piece)
    ? gap(Number(piece.slice(1, -1))) : esc(piece)).join('')}</p>`).join('') || '';
}

function renderAds(ads) {
  return `<details class="panel exam-ads" open>
    <summary>${t('examAds')}</summary>
    <ul class="exam-ad-grid" lang="de" dir="ltr">${ads.map(ad => `<li class="exam-ad">
      <h3><b>${esc(ad.code.toUpperCase())}</b> ${esc(ad.title)}</h3><p>${esc(ad.text)}</p></li>`).join('')}</ul>
  </details>`;
}

function renderVariants(section) {
  return (section.variants || []).map(variant => `<details class="panel exam-variant">
    <summary>${t('examVariant')}</summary>
    <ol start="${variant.items[0].number}" lang="de" dir="ltr">${variant.items.map(item => `<li><strong>${esc(item.prompt)}</strong>
      <ol type="a">${Object.values(item.choices).map(value => `<li>${esc(value)}</li>`).join('')}</ol></li>`).join('')}</ol>
    <details><summary>${t('examSolutions')}</summary>
      <ul lang="de" dir="ltr">${variant.items.map(item => `<li>${num(item.number)} · <b>${esc(item.answer.toUpperCase())}</b> ${esc(item.choices[item.answer])}</li>`).join('')}</ul>
    </details>
  </details>`).join('');
}

function renderPart(app, model, section) {
  const draft = savedSection(app, model, section);
  const listening = isListening(section);
  const gapText = isGapText(section);
  const draftResponses = draft.responses || {};
  const passage = renderPassage(section, draftResponses, draft.checked && examResult(section, draftResponses).total > 0);
  const used = new Set(Object.values(draftResponses));
  const bank = section.choices && gapText && !draft.checked
    ? wordChips(Object.entries(section.choices).map(([value, label]) => [value, label, used.has(value)]), t('wordBank'))
    : section.choices ? `<ul class="exam-bank" lang="de" dir="ltr">${Object.entries(section.choices).map(([value, label]) => `<li><b>${value.toUpperCase()}</b> ${esc(label)}</li>`).join('')}</ul>` : '';
  const { responses = {} } = draft;
  const score = examResult(section, responses);
  const checked = score.total > 0 && draft.checked;
  const exercise = `${gapText ? (checked ? `<div class="exam-questions exam-gap-feedback"><h3>${t('examWhy')}</h3>
    ${section.items.map(item => renderGapFeedback(app, model, section, item, responses)).join('')}</div>` : '')
    : `<div class="exam-questions">${section.items.map(item => renderItem(section, item, responses, checked)).join('')}</div>`}
    ${score.total ? `<div class="actions study-actions">${button(checked ? 'exam-edit' : 'exam-check', t(checked ? 'examPracticeAgain' : 'examCheck'), 'primary')}</div>` : ''}`;
  const tip = section.ads ? 'examMatchAds' : 'examMatchHelp';
  return `<div class="exam-part">
      ${listening ? `<p class="notice">${t('examNoAudio')}</p>` : ''}
      ${isMatching(section) && !checked && !gapText ? `<p class="study-meta">${t(tip)}</p>` : ''}
      ${section.ads ? renderAds(section.ads) : ''}
      <section class="panel exam-paper">
        ${checked ? `<h2 id="exam-result" tabindex="-1">${t('examScore', num(score.correct), num(score.total))}</h2>` : ''}
        ${gapText && !checked && isMatching(section) ? `<div class="drag-layout">${bank}<div class="exam-passage gap-text" lang="de" dir="ltr">${passage}</div></div>${exercise}`
          : `${passage ? `<div class="exam-passage ${gapText ? 'gap-text' : ''}" lang="de" dir="ltr">${passage}</div>` : ''}${bank}${exercise}`}
      </section>
      ${renderVariants(section)}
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
    ${feedback ? `<p>${prose(feedback[getLang()])}</p>` : ''}
    ${target ? `<a class="exam-lesson-link" href="#${target}" target="_blank" rel="noopener" title="${esc(t('examOpenLesson'))}">${prose(label)} ↗<span class="sr-only"> · ${t('examOpenLesson')}</span></a>` : ''}
  </div></details>`;
}

function renderItem(section, item, responses, checked) {
  const id = `exam-question-${item.number}`;
  const choices = examChoices(section, item);
  const value = responses[item.number];
  const formatChoice = (code, label) => code === 'x' ? `X · ${t('examNoAd')}` : `${code.toUpperCase()} · ${label}`;
  const choiceText = code => code === 'x' ? `<bdi dir="ltr">X</bdi> · ${t('examNoAd')}` : de(formatChoice(code, choices[code]));
  const correct = value === item.answer;
  return `<section class="exam-item" aria-labelledby="${id}">
    <h3 id="${id}"><bdi class="exam-number">${num(item.number)}</bdi>
      ${item.prompt ? `<span lang="de" dir="ltr">${esc(item.prompt)}</span>` : t('blank', num(item.number))}</h3>
    ${!checked ? `<select data-exam-item="${item.number}" name="exam-item-${item.number}" aria-labelledby="${id}" lang="de" dir="ltr">
      <option value="" lang="${getLang()}" dir="auto">${esc(t('examChoose'))}</option>${Object.entries(choices).map(([code, label]) => {
        const disabled = isMatching(section) && code !== 'x' && Object.entries(responses).some(([n, answer]) => Number(n) !== item.number && code === answer);
        return `<option value="${esc(code)}" ${code === 'x' ? `lang="${getLang()}" dir="auto"` : ''} ${value === code ? 'selected' : ''} ${disabled ? 'disabled' : ''}>${esc(formatChoice(code, label))}</option>`;
      }).join('')}</select>` : `<div class="exam-mark ${correct ? 'good' : 'bad'}">
      <strong>${t(correct ? 'examRight' : value ? 'examWrong' : 'examUnanswered')}</strong>
      ${value && !correct ? `<p>${t('yourAnswer')} · ${choiceText(value)}</p>` : ''}
      <p>${t('examCorrectAnswer')} · ${choiceText(item.answer)}</p></div>`}</section>`;
}

function updateDraft(app, change) {
  app.store.update(state => {
    const model = state.modelExams[app.route.key] ||= {};
    const draft = model[app.route.section] ||= {};
    change(draft, state);
  });
}

export function onInput(app, event) {
  const input = event.target;
  if (input.id !== 'exam-writing') return;
  updateDraft(app, draft => { draft.writing = input.value; });
  updateWritingMeter(input);
}

export function onChange(app, event) {
  const select = event.target;
  if (!select.matches('[data-exam-item]')) return;
  const section = app.ctx.modelTests.get(app.route.key).sections.find(part => part.id === app.route.section);
  updateDraft(app, draft => {
    const responses = draft.responses ||= {};
    if (select.value) responses[select.dataset.examItem] = select.value;
    else delete responses[select.dataset.examItem];
    if (!isMatching(section)) return;
    const used = new Set(Object.values(responses));
    for (const sibling of document.querySelectorAll('[data-exam-item]')) {
      for (const option of sibling.options) option.disabled = option.value !== 'x' && option.value !== sibling.value && used.has(option.value);
    }
  });
}

function check(app, checked) {
  const exam = app.ctx.modelTests.get(app.route.key);
  const section = exam.sections.find(part => part.id === app.route.section);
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
          source: 'exam', topic: feedback?.lesson ?? section.id, id: `${exam.id}-${item.number}`, level: 'B1',
          title: ruleLesson ? eachLanguage(lang => lessonTitle(ruleLesson, lang)) : guide ? { de: guide.title[0], ar: guide.title[1] }
            : eachLanguage(lang => dictionaries[lang].examPartTitle[section.id]), prompt,
          choices: Object.keys(choices).map(label), answer: label(item.answer), actual: label(response), href: routeFor(exam, section),
          explain: feedback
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

export const actions = {
  'exam-explain'(app, target) {
    const feedback = document.getElementById(`exam-feedback-${target.dataset.gap}`);
    if (!feedback) return;
    feedback.open = true;
    feedback.querySelector('summary').focus();
  },
  'exam-check': app => check(app, true),
  'exam-edit': app => check(app, false),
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
  const editor = root.querySelector('#exam-writing');
  if (editor) updateWritingMeter(editor);
  const model = app.ctx.modelTests.get(route.key);
  const section = model?.sections.find(part => part.id === route.section);
  if (!section || !isGapText(section) || !isMatching(section)) return null;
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
