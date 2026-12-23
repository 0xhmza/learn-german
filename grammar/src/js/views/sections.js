// The level picker and the Vokabeln and Schreiben pages. Only B1 has
// content so far: grammar, writing tasks and the telc exam trainer.
import { t, num, getLang } from '../i18n/index.js';
import { CEFR } from '../cefr.js';
import { islandName, lessonTitle } from '../content.js';
import { currentLevel, levelHasContent, writingTasks, writingProgress } from '../engine/areas.js';
import { isWriting } from '../engine/model-exams.js';
import { resetLesson } from '../engine/progress.js';
import { resumeCard, levelSoonCard } from '../components/widgets.js';
import { stopFor } from '../components/stops.js';
import { icons } from '../components/icons.js';
import { esc, prose, link, button, crumbs, formatDay, plainText } from '../components/html.js';
import { FILTERS, MAX_TEXT_LENGTH, addOwnWord, cleanText, cleanTranslation, library, removeWord, setBuried, setLearned } from '../engine/words.js';
import * as writingCourse from './writing-course.js';

// Wörter und Sätze: everything the learner saved, newest first, with its
// translation. Learned entries stay until the learner buries them.
let libraryFilter = 'all';
// The form for adding an entry by hand. What is typed stays when the page is
// drawn again, for example when the translations arrive.
const draft = { open: false, de: '', translation: '' };

function addForm() {
  const field = (name, label, attributes) => `<label for="own-${name}">${label}
    <input type="text" id="own-${name}" data-own="${name}" value="${esc(draft[name])}" maxlength="${MAX_TEXT_LENGTH}" autocomplete="off" aria-describedby="own-status" ${attributes}></label>`;
  return `<details class="lib-add" ${draft.open ? 'open' : ''}>
    <summary data-action="word-form">${t('ownAdd')}</summary>
    <form class="lib-form" novalidate>
      ${field('de', t('ownGerman'), 'lang="de" dir="ltr"')}
      ${field('translation', t('ownTranslation'), 'dir="auto"')}
      <button type="submit" class="btn primary" data-action="word-add">${t('ownSave')}</button>
      <p class="lib-form-status" id="own-status" role="status"></p>
    </form>
  </details>`;
}

function translation(app, text, own) {
  if (own) return `<p class="lib-ar own" dir="auto">${esc(own)}</p>`;
  if (!app.translator) return `<p class="lib-ar pending">${t(app.translationsFailed ? 'libLoadFailed' : 'libLoading')}</p>`;
  const found = app.translator.translate(text);
  if (!found) return `<p class="lib-ar pending">${t('libNoTranslation')}</p>`;
  if (found.exact) return `<p class="lib-ar" lang="ar" dir="rtl">${esc(found.ar)}</p>`;
  const words = found.words.length ? `<ul class="lib-words">${found.words.map(([word, ar]) =>
    `<li><bdi lang="de" dir="ltr">${esc(word)}</bdi> <span lang="ar" dir="rtl">${esc(ar)}</span></li>`).join('')}</ul>` : '';
  const context = found.context ? `<div class="lib-context"><small>${t('libContext')}</small>
    <p lang="de" dir="ltr">${esc(found.context.de)}</p><p lang="ar" dir="rtl">${esc(found.context.ar)}</p></div>` : '';
  return words + context;
}

function libraryItem(app, { text, day, learned, buried, translation: own, word }) {
  const lang = getLang();
  const action = (name, label, icon = '') => `<button type="button" class="btn quiet lib-action" data-action="${name}" data-word="${esc(text)}" aria-label="${esc(`${label}: ${text}`)}">${icon}${label}</button>`;
  return `<li class="lib-item ${learned ? 'learned' : ''} ${word ? '' : 'sentence'}">
    <div class="lib-text"><p class="my-word" lang="de" dir="ltr">${esc(text)}</p>${translation(app, text, own)}</div>
    <p class="lib-meta">${learned ? `<span class="lib-badge">${icons.check}${t('libLearnedOn', esc(formatDay(learned, 'short')))}</span>` : ''}<small lang="${lang}" dir="auto">${esc(formatDay(day, 'short'))}</small></p>
    <div class="lib-actions">
      ${buried ? action('word-unbury', t('libUnbury')) : learned ? `${action('word-bury', t('libBury'))}${action('word-unlearn', t('libUnlearn'))}` : action('word-learned', t('libLearned'), icons.check)}
      <button type="button" class="icon-btn word-remove" data-action="word-remove" data-word="${esc(text)}" aria-label="${esc(t('wordRemove', text))}" title="${esc(t('wordRemove', text))}">${icons.close}</button>
    </div></li>`;
}

function myLibrary(app) {
  const counts = Object.fromEntries(FILTERS.map(filter => [filter, library(app.state, filter).length]));
  const saved = counts.all + counts.buried;
  const entries = library(app.state, libraryFilter);
  const practice = library(app.state).filter(entry => !entry.learned).length;
  return `<section class="panel my-words-panel" aria-labelledby="my-words-title">
      <div class="section-row"><h2 id="my-words-title" tabindex="-1">${t('myWords')} <span class="count-chip">${num(counts.all)}</span></h2>
        ${saved ? button('words-copy', t('wordsCopy'), 'quiet') : ''}</div>
      <p class="muted my-words-how">${t('myWordsHow')}</p>
      ${addForm()}
      ${counts.all ? `<p class="actions lib-start">${link('vokabeln/karten', `${icons.cards}<span>${practice ? t('libPractise', num(practice)) : t('libCards')}</span>`, 'primary')}</p>` : ''}
      ${saved ? `<div class="fc-kinds" role="group" aria-label="${esc(t('libFilter'))}">${FILTERS.map(filter =>
        `<button type="button" class="fc-kind" data-action="lib-filter" data-filter="${filter}" aria-pressed="${filter === libraryFilter}">${t('libFilters')[filter]} <bdi>${num(counts[filter])}</bdi></button>`).join('')}</div>` : ''}
      <p class="sr-only" id="word-list-status" role="status"></p>
      ${entries.length ? `<ul class="my-words" ${entries.length > 50 ? 'data-long-list' : ''}>${entries.map(entry => libraryItem(app, entry)).join('')}</ul>`
        : `<p class="muted">${saved ? t('libFilterEmpty')[libraryFilter] : t('myWordsEmpty')}</p>`}
    </section>`;
}

// Applies a change to one entry and keeps the keyboard focus in the list.
function changeEntry(app, target, change, message) {
  const items = [...document.querySelectorAll('.lib-item')];
  const index = items.indexOf(target.closest('.lib-item'));
  const text = target.dataset.word;
  app.store.update(state => change(state, text));
  app.rerender();
  const left = [...document.querySelectorAll('.lib-item')];
  const item = left.find(entry => entry.querySelector('[data-word]').dataset.word === text) || left[Math.min(index, left.length - 1)];
  (item?.querySelector('button') || document.querySelector('#my-words-title'))?.focus({ preventScroll: true });
  const status = document.querySelector('#word-list-status');
  if (status && message) status.textContent = message;
}

export const vocab = {
  title: () => t('navVocab'),
  render(app) {
    const decks = currentLevel(app.state) === 'B2' ? app.ctx.flash.decks.filter(deck => deck.id.startsWith('b2-wortschatz-')) : [];
    const courseVocab = decks.length ? `<section class="study-followup" aria-labelledby="b2-vocab-heading"><h2 id="b2-vocab-heading">${t('b2CourseVocab')}</h2>
      <div class="archive-groups">${decks.map(deck => `<a href="#karten/${deck.id}" class="panel exam-card">
        <div><p class="study-meta">${t('roadmapChapter', num(Number(deck.id.split('-').at(-1))))}</p>
        <h3>${esc(deck.title[getLang()])}</h3></div>${icons.chevron}</a>`).join('')}</div></section>` : '';
    return `<section class="area-hero sky">
      <span class="area-icon" aria-hidden="true">${icons.vocab}</span><div><h1>${t('navVocab')}</h1></div>
    </section>
    ${myLibrary(app)}${courseVocab}
    <p class="actions">${link('karten', t('fcTitle'), 'secondary')}${levelHasContent(currentLevel(app.state)) ? link('cards', t(decks.length ? 'cardsTitle' : 'vocabBridge'), 'secondary') : ''}</p>`;
  },
  mount(app) { app.loadTranslations?.(); },
  onInput(app, event) {
    const name = event.target.dataset?.own;
    if (name) draft[name] = event.target.value;
  },
  actions: {
    // The click that opens or closes the form is handled here, so that a
    // redraw keeps it that way.
    'word-form'(app, target) {
      const details = target.closest('details');
      draft.open = details.open = !details.open;
    },
    'word-add'(app) {
      const german = document.querySelector('#own-de');
      const meaning = document.querySelector('#own-translation');
      const missing = !cleanText(german.value) ? german : !cleanTranslation(meaning.value) ? meaning : null;
      if (missing) {
        document.querySelector('#own-status').textContent = t(missing === german ? 'ownNeedGerman' : 'ownNeedTranslation');
        german.removeAttribute('aria-invalid');
        meaning.removeAttribute('aria-invalid');
        missing.setAttribute('aria-invalid', 'true');
        missing.focus();
        return;
      }
      const added = app.store.update(state => addOwnWord(state, german.value, meaning.value, app.day()));
      Object.assign(draft, { open: true, de: '', translation: '' });
      // Show the new entry even when another filter was chosen.
      libraryFilter = 'all';
      app.rerender();
      document.querySelector('#own-de')?.focus({ preventScroll: true });
      document.querySelector('#own-status').textContent = t(added.existed ? 'ownUpdated' : 'ownAdded', added.word);
    },
    'lib-filter'(app, target) {
      libraryFilter = target.dataset.filter;
      app.rerender();
      document.querySelector(`[data-filter="${libraryFilter}"]`)?.focus({ preventScroll: true });
    },
    'word-learned': (app, target) => changeEntry(app, target, (state, text) => setLearned(state, text, app.day()), t('libMarked')),
    'word-unlearn': (app, target) => changeEntry(app, target, (state, text) => setLearned(state, text, null)),
    'word-bury': (app, target) => changeEntry(app, target, (state, text) => setBuried(state, text, true), t('libBuried')),
    'word-unbury': (app, target) => changeEntry(app, target, (state, text) => setBuried(state, text, false), t('libUnburied')),
    'word-remove'(app, target) {
      if (window.confirm(t('wordRemoveConfirm', target.dataset.word))) changeEntry(app, target, removeWord);
    },
    async 'words-copy'(app, target) {
      const text = library(app.state, libraryFilter).map(entry => {
        const found = entry.translation ? { ar: entry.translation, exact: true } : app.translator?.translate(entry.text);
        return found?.exact ? `${entry.text}\t${found.ar}` : entry.text;
      }).join('\n');
      let message;
      try {
        await navigator.clipboard.writeText(text);
        message = t('wordsCopied');
      } catch {
        message = t('wordsCopyFailed');
      }
      if (!target.isConnected) return;
      target.textContent = message;
      document.querySelector('#word-list-status').textContent = message;
    }
  }
};

// Schreiben: where the learner stopped, then every writing task with its
// status: the everyday task of each grammar island and the writing part of
// each mock exam.
function writingPage(app, route) {
  const { ctx, state } = app;
  const lang = getLang();
  const level = currentLevel(state);
  if (!levelHasContent(level)) return `<div class="writing-course">${writingCourse.cover()}${levelSoonCard()}</div>`;
  if (route?.key && ctx.writingCourse && level === 'B1') return writingCourse.renderPage(app, route);
  const { exams, everyday } = writingTasks(ctx, state);
  const progress = writingProgress(ctx, state);
  const percent = Math.round((progress.done / Math.max(1, progress.total)) * 100);
  const islandOf = task => ctx.islandById.get(task.id);
  const open = everyday.find(task => !task.done) || exams.find(task => !task.done);
  const startOpen = open && (open.kind === 'exam'
    ? { title: esc(`${t('examModel', num(open.model.number))} · ${open.model.title[lang]}`), action: link(open.hash, t('startHere'), 'primary') }
    : { title: prose(open.task[lang]), action: button('run', t('startHere'), 'primary', `data-key="${open.key}"`) });
  const status = task => task.draft ? `<span class="task-status draft">${t('taskDraft')}</span>`
    : `<span class="task-status ${task.done ? 'done' : ''}">${task.done ? `${icons.check}${t('taskDone')}` : t('topicNew')}</span>`;
  const library = `<section class="panel task-panel" aria-labelledby="everyday-tasks">
      <h2 id="everyday-tasks">${t('writingEverydayTasks')}</h2>
      <ul class="task-list" data-listing="rows">${everyday.map(task => `<li class="task-row">
        <span class="sum-emoji ${islandOf(task).palette}" aria-hidden="true">${islandOf(task).emoji}</span>
        <span class="task-main"><strong>${esc(islandName(islandOf(task), lang))}</strong><small>${prose(task.task[lang])}</small></span>
        ${status(task)}${button('run', t(task.draft ? 'resumeWriting' : task.done ? 'writeAgain' : 'startHere'), task.done && !task.draft ? 'quiet' : 'secondary', `data-key="${task.key}"`)}
      </li>`).join('')}</ul>
    </section>
    <section class="panel task-panel" aria-labelledby="exam-tasks">
      <h2 id="exam-tasks">${t('writingExamTasks')}</h2>
      <ul class="task-list" data-listing="rows">${exams.map(task => `<li class="task-row">
        <span class="task-number" aria-hidden="true">${num(task.model.number)}</span>
        <span class="task-main"><strong>${esc(task.model.title[lang])}</strong><small>${esc(t('examModel', num(task.model.number)))}${task.model.sections.filter(isWriting).length > 1 ? ` · ${esc(t('examVersionTask', task.section.part ? 'B' : 'A'))}` : ''}</small></span>
        <span class="task-status ${task.done ? 'draft' : ''}">${task.done ? t('taskDraft') : t('topicNew')}</span>
        ${link(task.hash, t(task.done ? 'resumeWriting' : 'startHere'), task.done ? 'quiet' : 'secondary')}
      </li>`).join('')}</ul>
    </section>`;
  if (ctx.writingCourse && level === 'B1') return writingCourse.landing(app, library);
  return `<div class="writing-course">${level === 'B2' ? `<section class="page-head"><h1>${t('navWriting')} · B2</h1></section>` : writingCourse.cover()}
    ${resumeCard({ stop: stopFor(app, 'writing'), empty: startOpen ?? { title: t('studyCaughtUp') } })}
    <div class="area-progress"><span>${t('writingDone', num(progress.done), num(progress.total))}</span><span class="bar" aria-hidden="true"><i style="inline-size:${percent}%"></i></span></div>${library}</div>`;
}

export const writing = {
  title: () => t('navWriting'),
  render: writingPage,
  actions: writingCourse.actions,
  mount: writingCourse.mount,
  onInput: writingCourse.onInput,
  onChange: writingCourse.onChange
};

const lessonLevel = lesson => lesson.level.split('.')[0];

function lessonResetPanel(ctx, current) {
  const lang = getLang();
  const groups = ctx.islands.map(island => {
    const lessons = ctx.islandLessons(island.id).filter(lesson => lessonLevel(lesson) === current);
    return lessons.length ? `<optgroup label="${esc(islandName(island, lang))}">${lessons.map(lesson =>
      `<option value="${esc(lesson.id)}">${esc(plainText(lessonTitle(lesson, lang)))}</option>`).join('')}</optgroup>` : '';
  }).join('');
  if (!groups) return '';
  return `<details class="panel level-reset">
    <summary>${t('resetLessonBtn')}</summary><p class="muted">${t('resetLessonText')}</p>
    <div class="form-row"><label for="reset-lesson">${t('chooseLesson')}
      <select id="reset-lesson"><option value="" selected disabled>${t('chooseLesson')}</option>${groups}</select></label>
      ${button('reset-lesson', t('resetLessonBtn'), 'secondary', 'disabled')}</div>
  </details>`;
}

export const level = {
  title: () => t('levelPickTitle'),
  render(app, route) {
    const current = currentLevel(app.state);
    const options = CEFR.map(info => {
      const ready = levelHasContent(info.id);
      const isCurrent = info.id === current;
      return `<li><button type="button" class="level-option ${isCurrent ? 'current' : ''} ${route.key === info.slug ? 'focus' : ''}" data-action="pick-level" data-level="${info.id}" aria-pressed="${isCurrent}">
        <span class="level-code level-option-code ${info.tone}" lang="de" dir="ltr">${info.id}</span>
        <span class="level-option-text"><strong>${esc(t('levelNames')[info.id])}</strong><small>${esc(t('levelCan')[info.id])}</small>
          <span class="level-option-state ${ready ? 'ready' : ''}">${ready ? t('levelAvailable') : t('comingSoon')}</span></span>
        ${isCurrent ? `<span class="level-option-check">${icons.check}<span>${t('currentLevel')}</span></span>` : ''}
      </button></li>`;
    }).join('');
    return `${crumbs([['home', t('tabHome')], [null, t('levelPickTitle')]])}
      <section class="page-head"><h1>${t('levelPickTitle')}</h1><p>${t('levelPickIntro')}</p></section>
      ${lessonResetPanel(app.ctx, current)}
      <ul class="level-options" data-listing="rows">${options}</ul>`;
  },
  onChange(app, event) {
    if (event.target.id === 'reset-lesson') {
      document.querySelector('[data-action="reset-lesson"]').disabled = !event.target.value;
    }
  },
  actions: {
    'pick-level'(app, target) {
      const chosen = target.dataset.level;
      if (app.setLevel(chosen, 'home')) app.notify(t('levelChosen', chosen));
    },
    'reset-lesson'(app, target) {
      const select = document.querySelector('#reset-lesson');
      const lesson = app.ctx.lessons.get(select.value);
      if (!lesson || lessonLevel(lesson) !== currentLevel(app.state)) return;
      const name = plainText(lessonTitle(lesson, getLang()));
      if (!window.confirm(t('resetLessonConfirm', name))) return;
      app.store.update(state => resetLesson(app.ctx, state, lesson.id));
      select.selectedIndex = 0;
      target.disabled = true;
      select.focus();
      app.notify(t('resetLessonDone'));
    }
  }
};
