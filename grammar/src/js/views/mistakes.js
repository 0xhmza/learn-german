import { getLang, num, t } from '../i18n/index.js';
import { trainingLabel as m } from '../i18n/training.js';
import { crumbs, button, esc, prose, de, levelChip, meter, formatDay } from '../components/html.js';
import { icons } from '../components/icons.js';
import { chooseVoice, speak, stopAudio } from '../components/speech.js';
import { mountListeningAudio } from '../components/listening-audio.js';
import { checkListening } from '../engine/listening.js';
import { checkNumber } from '../engine/listening-trainer.js';
import { checkTyped } from '../engine/flashcards.js';
import { award } from '../engine/gamification.js';
import { mistakeCorrect, mistakeKey, rememberMistake, summarizeMistakes } from '../engine/mistakes.js';
import { answerFields, answersFrom } from './verb-gym.js';

const page = new WeakMap();
const getPage = app => {
  if (!page.has(app)) page.set(app, { level: 'all', topic: 'all', status: 'pending', limit: 12, review: null });
  return page.get(app);
};
const lang = item => item[getLang()];
const rendered = item => prose(lang(item));
const sourceName = item => m(item.source + 'Source');
const stateName = item => m(item.streak < 2 ? 'pending' : 'fixed');
const keyAttr = item => `data-item="${esc(mistakeKey(item))}"`;
const focus = selector => document.querySelector(selector)?.focus();
const picked = (item, filters) => (filters.topic === 'all' || `${item.source}:${item.topic}` === filters.topic) &&
  (filters.status === 'all' || (filters.status === 'pending') === (item.streak < 2));
const current = (app, review) => app.state.mistakes[review.keys[review.at]];
export const title = () => m('mistakes');

function sourceButton(item) {
  return item.href ? `<a class="btn quiet" href="#${esc(item.href)}" data-action="mistake-source" ${keyAttr(item)}>${m('source')} ${icons.arrow}</a>` : '';
}

function filter(field, label, options, value) {
  return `<label class="training-field">${m(label)}<select data-mistake-filter="${field}">
    ${options.map(([key, text]) => `<option value="${esc(key)}" ${key === value ? 'selected' : ''}>${esc(text)}</option>`).join('')}
  </select></label>`;
}

function correction(item) {
  return `<p><strong>${t('yourAnswer')}</strong> · <bdi dir="auto">${lang(item.actual) ? rendered(item.actual) : '—'}</bdi></p>
    ${lang(item.answer) ? `<p><strong>${t('examCorrectAnswer')}</strong> · ${rendered(item.answer)}</p>` : ''}
    ${lang(item.explain) ? `<p>${rendered(item.explain)}</p>` : ''}`;
}

function dashboard(app, filters) {
  const { entries, groups, total, open } = summarizeMistakes(app.state.mistakes, filters.level);
  const visible = entries.filter(item => picked(item, filters));
  const reviewable = visible.some(item => item.streak < 2 && !item.sourceOnly);
  const levels = [...new Set(Object.values(app.state.mistakes).map(item => item.level.replace(/\..*$/, '')).filter(Boolean))].sort();
  return `<section class="training-banner mistakes-banner panel">
      <span class="training-mark" aria-hidden="true">${icons.repair}</span><div><h1>${title()}</h1><p>${m('mistakesIntro')}</p></div>
    </section>
    ${levels.length ? `<div class="training-filters">${filter('level', 'levelFilter', [['all', m('all')], ...levels.map(level => [level, level])], filters.level)}</div>` : ''}
    <dl class="mistakes-totals">${[[total, 'misses'], [open, 'pending'], [entries.length - open, 'fixed']].map(([value, name]) =>
      `<div class="panel"><dt>${m(name)}</dt><dd>${num(value)}</dd></div>`).join('')}</dl>
    ${!entries.length ? `<p class="panel training-empty">${Object.keys(app.state.mistakes).length ? m('noFiltered') : m('noMistakes')}</p>` : `
      <section class="panel mistakes-topics"><h2>${m('topics')}</h2>
        <ol data-listing="rows">${groups.slice(0, 6).map(group => `<li><button type="button" class="mistake-topic" data-action="mistake-topic" data-topic="${esc(group.id)}">
          <span><strong>${rendered(group.title)}</strong><small>${sourceName(group)}</small></span><bdi>${num(group.total)}</bdi>
          ${meter(group.total, groups[0].total, `${lang(group.title)} · ${m('misses')}`)}</button></li>`).join('')}</ol>
      </section>
      <section class="panel mistakes-history" aria-labelledby="mistakes-history">
        <div class="mistakes-history-head"><h2 id="mistakes-history" tabindex="-1">${m('history')}</h2>
          ${filters.review ? button('mistake-resume', m('resumeReview'), 'primary') : reviewable ? button('mistake-start', m('review'), 'primary') : ''}</div>
        <p class="muted">${m('reviewRule')}</p>
        <div class="training-filters">
          ${filter('topic', 'topics', [['all', m('allTopics')], ...groups.map(group => [group.id, `${sourceName(group)} · ${lang(group.title).replaceAll('`', '')}`])], filters.topic)}
          ${filter('status', 'openFilter', ['pending', 'fixed', 'all'].map(status => [status, m(status)]), filters.status)}
        </div>
        ${visible.length ? `<div data-listing="rows">${visible.slice(0, filters.limit).map(item => `<details class="result-row mistake-row"><summary>
          <span><strong>${rendered(item.title)}</strong><small>${sourceName(item)}${item.level ? ` · ${de(item.level)}` : ''} · ${formatDay(item.last)}</small></span>
          <span class="mistake-state ${item.streak === 2 ? 'fixed' : ''}">${stateName(item)} · ${num(item.misses)}</span></summary>
          <div class="mistake-details">
            <p>${rendered(item.prompt)}</p>${correction(item)}
            <div class="actions">${item.streak < 2 && !item.sourceOnly ? button('mistake-item', m('review'), 'primary', keyAttr(item)) : ''}${sourceButton(item)}</div>
          </div></details>`).join('')}</div>` : `<p>${m('noFiltered')}</p>`}
        ${visible.length > filters.limit ? button('mistake-more', t('forward'), 'secondary') : ''}
      </section>`}`;
}

function media(app, item) {
  const a = item.audio;
  if (a?.episode) return { url: `api/hoeren/${a.episode}/audio`, start: a.start, end: a.end };
  if (a?.sample) return { url: app.ctx.examAudio(), start: 0, end: null };
  if (a?.speech) return { speech: a.speech };
  const scene = app.ctx.listeningScenes.get(a?.scene);
  if (!scene) return null;
  const [start, end] = scene.segments[a.segment] ?? [0, null];
  return { url: app.ctx.sceneAudio(scene), start, end };
}

function reference(app, item) {
  if (item.source === 'exam' && item.topic !== 'listening-sample') {
    const [, id, key] = item.href.split('/');
    const section = app.ctx.modelTests.get(id)?.sections.find(section => section.id === key);
    if (section?.ads) return section.ads.map(ad => `<p><strong>${esc(ad.title)}</strong><br>${esc(ad.text)}</p>`).join('');
    if (section?.passage) return section.passage.map(line => `<p>${esc(line.replace(/\{\d+\}/g, ' […] '))}</p>`).join('');
  }
  if (item.source === 'reading') {
    const reading = app.ctx.readings.get(item.topic);
    if (reading) return reading.paragraphs.map(({ de }) => `<p>${esc(de.replace(/\{[^}]*\}/g, ''))}</p>`).join('');
  }
  return '';
}

function reviewPage(app, review) {
  const item = current(app, review);
  if (!item) return `<section class="panel training-round training-finish"><span class="training-mark" aria-hidden="true">${icons.trophy}</span>
    <h1 id="mistake-review-title" tabindex="-1">${m('reviewed')}</h1>
    <p>${m('reviewedN', num(review.right), num(review.keys.length))}</p>
    ${button('mistake-close', title(), 'primary')}</section>`;
  const audio = media(app, item);
  const context = reference(app, item);
  const progress = t('guidePosition', num(review.at + 1), num(review.keys.length));
  return `<section class="panel training-round">
    <header class="training-round-top"><span>${sourceName(item)} ${item.level ? levelChip(item.level) : ''}</span>${button('mistake-pause', title(), 'quiet')}</header>
    <div class="training-progress">${meter(review.at + Number(review.grade !== null), review.keys.length, progress)}<span>${progress}</span></div>
    <h1 id="mistake-review-title" tabindex="-1">${rendered(item.title)}</h1>
    <p>${rendered(item.prompt) || m('promptFallback')}</p>
    ${context ? `<details class="result-row"><summary>${m('reference')}</summary><div class="mistake-details" lang="de" dir="ltr">${context}</div></details>` : ''}
    ${audio ? `<div class="actions">${audio.url ? `<audio preload="none" src="${esc(audio.url)}" data-listening-audio></audio>` : ''}
      <button type="button" class="btn secondary" data-review-listen>${icons.listen} ${m('listenAgain')}</button>
      <span role="status" data-review-audio-status></span></div>` : ''}
    ${item.sourceOnly ? `<p>${m('sourceOnly')}</p>${sourceButton(item)}${button('mistake-next', t('forward'), 'primary')}`
      : review.grade !== null ? `<div class="feedback ${review.grade ? 'correct' : 'incorrect'}" id="mistake-feedback" tabindex="-1" role="status">
          <strong>${t(review.grade ? 'correct' : 'incorrect')}</strong>
          ${lang(item.answer) ? `<p>${rendered(item.answer)}</p>` : ''}
          ${lang(item.explain) ? `<p>${rendered(item.explain)}</p>` : ''}</div>
        <div class="actions">${button('mistake-next', t('forward'), 'primary')}${sourceButton(item)}</div>`
      : item.self ? `${review.revealed ? `<div class="feedback" id="mistake-feedback" tabindex="-1"><p>${rendered(item.answer)}</p>
          ${lang(item.explain) ? `<p>${rendered(item.explain)}</p>` : ''}</div>
          <div class="actions">${button('mistake-know', t('selfYes'), 'primary')}${button('mistake-again', t('selfNo'))}${sourceButton(item)}</div>`
        : `<div class="actions">${button('mistake-reveal', t('showAnswer'), 'primary')}${sourceButton(item)}</div>`}`
      : `<form data-mistake-answer>${answerFields(item)}<p class="training-status" role="status"></p><div class="actions">
        <button type="submit" class="btn primary">${t('check')}</button>${sourceButton(item)}</div></form>`}
  </section>`;
}

export function render(app) {
  const filters = getPage(app);
  return `<div class="training-page">${crumbs([['home', t('tabHome')], [null, title()]])}
    ${filters.review && !filters.review.paused ? reviewPage(app, filters.review) : dashboard(app, filters)}</div>`;
}

function start(app, keys) {
  if (!keys.length) return;
  getPage(app).review = { keys, at: 0, right: 0, grade: null, revealed: false };
  app.rerender({ keepScroll: false });
  focus('#mistake-review-title');
}

function record(app, item, correct, actual) {
  const review = getPage(app).review;
  if (!review || review.grade !== null) return;
  const q = item.source === 'grammar' && app.ctx.questions.get(item.id);
  app.store.update(state => {
    if (q) award(app.ctx, state, { kind: 'answer', q, correct, review: true, lang: getLang(), logged: true }, app.day());
    rememberMistake(state, app.day(), { ...item, actual }, correct);
  });
  review.grade = correct;
  review.right += Number(correct);
  app.rerender();
  focus('#mistake-feedback');
}

export const actions = {
  'mistake-topic'(app, target) {
    const filters = getPage(app);
    filters.topic = target.dataset.topic;
    filters.limit = 12;
    app.rerender();
    focus('#mistakes-history');
  },
  'mistake-more'(app) {
    getPage(app).limit += 12;
    app.rerender();
    focus('.mistake-row:nth-last-of-type(12) summary, #mistakes-history');
  },
  'mistake-start'(app) {
    const filters = getPage(app);
    const entries = summarizeMistakes(app.state.mistakes, filters.level).entries
      .filter(item => item.streak < 2 && !item.sourceOnly && picked(item, filters))
      .sort((a, b) => b.misses - a.misses);
    start(app, entries.slice(0, 8).map(mistakeKey));
  },
  'mistake-item'(app, target) { start(app, [target.dataset.item]); },
  'mistake-source'(app, target) {
    const item = app.state.mistakes[target.dataset.item];
    if (!item?.href) return;
    const nativeLevel = item.level.replace(/\..*$/, '');
    if (nativeLevel && item.source !== 'gym') app.setLevel(nativeLevel, item.href);
    else app.navigate(item.href);
  },
  'mistake-next'(app) {
    const review = getPage(app).review;
    review.at++;
    review.grade = null;
    review.revealed = false;
    app.rerender({ keepScroll: false });
    focus('#mistake-review-title');
  },
  'mistake-reveal'(app) {
    getPage(app).review.revealed = true;
    app.rerender();
    focus('#mistake-feedback');
  },
  'mistake-know'(app) { record(app, current(app, getPage(app).review), true, ''); },
  'mistake-again'(app) {
    const item = current(app, getPage(app).review);
    record(app, item, false, item.actual);
  },
  'mistake-pause'(app) {
    getPage(app).review.paused = true;
    app.rerender();
    focus('#mistakes-history');
  },
  'mistake-resume'(app) {
    getPage(app).review.paused = false;
    app.rerender({ keepScroll: false });
    focus('#mistake-review-title');
  },
  'mistake-close'(app) {
    getPage(app).review = null;
    app.rerender({ keepScroll: false });
    focus('#mistakes-history');
  }
};

export function onChange(app, event) {
  const target = event.target;
  const field = target.dataset.mistakeFilter;
  if (!field) return;
  const filters = getPage(app);
  filters[field] = target.value;
  filters.limit = 12;
  if (field === 'level') filters.topic = 'all';
  app.rerender();
  focus(`[data-mistake-filter="${field}"]`);
}

export function mount(app, root) {
  const review = getPage(app).review;
  if (!review || review.paused) return null;
  const item = current(app, review);
  const form = root.querySelector('[data-mistake-answer]');
  form?.addEventListener('submit', event => {
    event.preventDefault();
    const values = answersFrom(form, item);
    if (!values.every(Boolean)) {
      form.querySelector('[role="status"]').textContent = t('finishFirst');
      return;
    }
    const flashCard = app.ctx.flash.cards.get(item.flashCard);
    const correct = flashCard ? checkTyped(flashCard, values[0]).correct : item.number ? checkNumber(item.number, values[0])
      : item.audio && !item.choices && !item.solutions
        ? checkListening({ answer: lang(item.answer) }, values[0]).correct : mistakeCorrect(item, values, getLang());
    record(app, item, correct, values.join(' · '));
  });
  const controller = mountListeningAudio(root);
  const replay = root.querySelector('[data-review-listen]');
  replay?.addEventListener('click', async () => {
    replay.disabled = true;
    const audio = media(app, item);
    let played = false;
    try {
      played = controller ? await controller.play(audio.start, audio.end, 1)
        : await speak(audio.speech, { voice: chooseVoice({ vary: false }) });
    } catch { /* Leave the retry and source paths available. */ }
    replay.disabled = false;
    root.querySelector('[data-review-audio-status]')?.replaceChildren(played ? '' : m('noAudio'));
  });
  return () => { controller?.dispose(); if (item?.audio?.speech) stopAudio(); };
}
