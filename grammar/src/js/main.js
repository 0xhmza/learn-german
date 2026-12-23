// Boot: theme and language → content → state → chrome → router.
import { courseLevel, indexContent } from './content.js';
import { createStore, safeGet, safeSet, LANG_KEY, THEME_KEY } from './state.js';
import { parse } from './router.js';
import { now, today } from './dates.js';
import { expireWritingDrafts } from './engine/writing.js';
import { t, setLang, getLang } from './i18n/index.js';
import { award } from './engine/gamification.js';
import { renderHud } from './components/hud.js';
import { icons, logo } from './components/icons.js';
import { mountWordPicker } from './components/wordpick.js';
import { addWord, hasWord } from './engine/words.js';
import { buildTranslator } from './engine/translate.js';
import { verbMeanings } from './engine/verb-gym.js';
import { areaOf, currentLevel, examLevel, LEVELS, levelHasContent, levelStops, recordVisit } from './engine/areas.js';
import { parseRunKey } from './engine/runs.js';
import { levelSoonCard } from './components/widgets.js';
import { createToaster, describeNotes } from './components/toast.js';
import { esc, plainText, prose } from './components/html.js';
import { bindListingView } from './components/listing.js';
import { bindRail, watchExamIndex } from './components/panels.js';
import * as home from './views/home.js';
import * as grammar from './views/grammar.js';
import * as grammarGuide from './views/grammar-guide.js';
import * as verbGym from './views/verb-gym.js';
import * as games from './views/games.js';
import * as mistakes from './views/mistakes.js';
import * as island from './views/island.js';
import * as topics from './views/topics.js';
import { vocab, writing, level } from './views/sections.js';
import * as lesson from './views/lesson.js';
import * as practice from './views/practice.js';
import * as listening from './views/listening.js';
import * as listeningTrainer from './views/listening-trainer.js';
import * as flashcards from './views/flashcards.js';
import * as quiz from './views/quiz.js';
import * as progress from './views/progress.js';
import * as settings from './views/settings.js';
import { AUTO_BACKUP_KEY, backupDue } from './engine/auto-backup.js';
import { defaultState, normalizeState } from './engine/migrate.js';
import * as readings from './views/readings.js';
import * as sprachbausteine from './views/sprachbausteine.js';
import * as cards from './views/cards.js';
import * as modelExams from './views/model-exams.js';
import { goToRun } from './views/practice.js';

const views = { home, grammar, 'grammar-guide': grammarGuide, 'verb-gym': verbGym, games, mistakes, island, topics, level, vocab, writing, listening, 'listening-trainer': listeningTrainer, flashcards, lesson, practice, quiz, progress, settings, readings, sprachbausteine, cards, 'model-exams': modelExams };
// Main navigation: [hash, tab, label key, icon].
const NAV = [
  ['home', 'home', 'tabHome', 'dashboard'],
  ['grammatik', 'grammar', 'courseGrammar', 'learn'],
  ['vokabeln', 'vocab', 'navVocab', 'vocab'],
  ['karten', 'flash', 'navFlash', 'cards'],
  ['schreiben', 'writing', 'navWriting', 'writing'],
  ['hoeren', 'listening', 'navListening', 'listen'],
  ['practice', 'practice', 'tabPractice', 'practice'],
  ['spiele', 'games', 'navGames', 'games'],
  ['fehler', 'mistakes', 'navMistakes', 'repair'],
  ['model-exams', 'model-exams', 'navExam', 'exam'],
  ['progress', 'progress', 'navProfile', 'profile']
];
const MOBILE_TABS = new Set(['home', 'grammar', 'practice', 'model-exams', 'progress']);
// Lessons and practice runs open as a focused player without the app navigation.
const PLAYER_VIEWS = new Set(['lesson', 'quiz']);
const COURSE_VIEWS = new Set(['island', 'topics', 'lesson', 'quiz', 'cards']);
const COURSE_DETAIL_VIEWS = new Set(['listening', 'model-exams', 'writing', 'readings', 'sprachbausteine']);
const LEVEL_LANDING = {
  island: 'grammatik', topics: 'grammatik', lesson: 'grammatik', quiz: 'practice', cards: 'karten',
  flashcards: 'karten', listening: 'hoeren', 'listening-trainer': 'hoertraining', writing: 'schreiben',
  'model-exams': 'model-exams', readings: 'readings', sprachbausteine: 'sprachbausteine'
};
const unavailableCourse = {
  title: () => t('levelSoonTitle'),
  render: () => levelSoonCard('h1')
};

function requiredLevel(ctx, route) {
  if (route.view === 'model-exams') return route.archive ? 'B2' : route.key ? examLevel(ctx.modelTests.get(route.key)) : null;
  if (route.view === 'lesson' || route.view === 'cards') return courseLevel(ctx.lessons.get(route.key)?.level);
  if (route.view === 'island') return courseLevel(ctx.islandLessons(route.key)[0]?.level);
  if (route.view === 'listening' && route.key) {
    return ctx.listeningScenes.get(route.key)?.level ?? ctx.listeningChapters.find(chapter => chapter.id === route.key)?.level ?? null;
  }
  if (route.view === 'writing' && route.key) return 'B1';
  if (['readings', 'sprachbausteine'].includes(route.view) && route.key) return 'B1';
  if (route.view === 'quiz') {
    const run = parseRunKey(ctx, route.key);
    const lesson = ctx.lessons.get(run?.id) ?? ctx.islandLessons(run?.id)[0] ??
      ctx.lessons.get(ctx.practiceSets.get(run?.id)?.lessons[0]);
    return courseLevel(lesson?.level) ?? (route.key.startsWith('b2-') ? 'B2' : 'B1');
  }
  return null;
}
// Actions available on every page.
const globalActions = {
  run: (app, target) => goToRun(app, target.dataset.key),
  'save-word'(app, target) {
    app.saveWord(target.dataset.word);
    target.disabled = true;
    target.textContent = t('wordSaved');
  }
};
const root = document.documentElement;
const $ = selector => document.querySelector(selector);
const content = $('#content');
const main = $('#main');
const themeButton = $('#theme');
const drawRailButton = bindRail(root, $('#rail-toggle'));
const headerLevel = $('#header-level');
const storage = (() => { try { return window.localStorage; } catch { return null; } })();

// Reads a data file: embedded in the single-file version, fetched otherwise.
async function loadData(name) {
  const inline = document.getElementById(`${name}-data`);
  if (inline?.dataset.encoding === 'gzip') {
    const bytes = Uint8Array.from(atob(inline.textContent), char => char.charCodeAt(0));
    const json = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(json).json();
  }
  if (inline) return JSON.parse(inline.textContent);
  const response = await fetch(`${name}.json`);
  if (!response.ok) throw new Error(`${name}.json: ${response.status}`);
  return response.json();
}

function currentTheme() {
  return root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}

function applyTheme() {
  const dark = currentTheme() === 'dark';
  themeButton.setAttribute('aria-label', dark ? t('toLight') : t('toDark'));
  themeButton.title = themeButton.getAttribute('aria-label');
  $('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--bg').trim();
}

function drawNav() {
  const item = ([hash, tab, label, icon], cls) => `<a href="#${hash}" class="${cls}" data-tab="${tab}"><span class="nav-ico" aria-hidden="true">${icons[icon]}</span><span class="nav-label" data-t="${label}"></span></a>`;
  $('#rail-nav').innerHTML = NAV.map(entry => item(entry, 'rail-link')).join('');
  const primary = NAV.filter(([, tab]) => MOBILE_TABS.has(tab));
  const secondary = NAV.filter(([, tab]) => !MOBILE_TABS.has(tab));
  $('#bottom-nav').innerHTML = `${primary.map(([hash, tab, label, icon]) => item([hash, tab, tab === 'home' ? 'home' : label, icon], 'tab-link')).join('')}
    <details class="mobile-more">
      <summary class="tab-link" data-t-aria="moreDestinations"><span class="nav-ico" aria-hidden="true">${icons.more}</span><span class="nav-label" data-t="mobileMore"></span></summary>
      <div class="mobile-menu">${secondary.map(entry => item(entry, 'mobile-menu-link')).join('')}</div>
    </details>`;
  for (const el of document.querySelectorAll('[data-logo]')) el.innerHTML = logo;
  for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = icons[el.dataset.icon];
}

function applyChrome() {
  const lang = getLang();
  root.lang = lang;
  root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-t-prose]')) el.innerHTML = prose(t(el.dataset.tProse));
  for (const el of document.querySelectorAll('[data-t-aria]')) el.setAttribute('aria-label', t(el.dataset.tAria));
  for (const el of document.querySelectorAll('[data-t-ph]')) el.placeholder = t(el.dataset.tPh);
  for (const el of document.querySelectorAll('[data-t-title]')) el.title = t(el.dataset.tTitle);
  for (const el of document.querySelectorAll('[data-lang]')) el.setAttribute('aria-pressed', String(el.dataset.lang === lang));
  applyTheme();
  drawRailButton();
}

async function boot() {
  drawNav();
  const initialLang = safeGet(storage, LANG_KEY) || safeGet(storage, 'deutsch-b11-lang') || (root.lang === 'de' ? 'de' : 'ar');
  setLang(initialLang);
  let raw;
  try {
    raw = await loadData('content');
  } catch (error) {
    applyChrome();
    content.innerHTML = `<section class="panel"><h1>${t('loadErrorTitle')}</h1><p>${prose(t('loadErrorHelp'))}</p><p><small dir="auto">${esc(error.message)}</small></p></section>`;
    return;
  }
  const ctx = indexContent(raw, id => document.getElementById(`recording-${id}`)?.textContent);
  const store = createStore(ctx, { storage, day: today() });
  const refreshListingView = bindListingView(content, storage);
  headerLevel.innerHTML = LEVELS.map(level => `<option>${level}</option>`).join('');
  headerLevel.hidden = false;
  const toaster = createToaster($('#toasts'));
  const hud = $('#hud');
  const nav = document.querySelectorAll('[data-tab], [data-settings-link]');
  const mobileMore = $('.mobile-more');
  let highlightedTab = null;
  let hudKey = '';
  let route = null;
  let picker = null;
  let view = null;
  let cleanup = null;
  let loading = null;

  const app = {
    ctx,
    store,
    get state() { return store.state; },
    get route() { return route; },
    // Translations are large, so they load when the library is opened.
    translator: null,
    translationsFailed: false,
    loadTranslations() {
      if (this.translator || loading) return;
      loading = loadData('translations').then(data => {
        this.translator = buildTranslator(data, verbMeanings(ctx.verbs));
        this.translationsFailed = false;
      }, () => { this.translationsFailed = true; }).then(() => {
        if (route.tab === 'vocab') this.rerender();
        // After a failure, the next visit tries again.
        loading = this.translator ? loading : null;
      });
    },
    // True while the current page is redrawn in place (not navigated to).
    redrawing: false,
    day: () => today(),
    reduceMotion: () => store.state.settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches,
    toast(notes) {
      // In the player, XP is summed up on the completion screen instead.
      const shown = document.body.classList.contains('player-mode') ? notes.filter(note => note.type !== 'xp') : notes;
      const messages = describeNotes(ctx, shown);
      if (messages.length) toaster(messages);
    },
    // Applies learning events in one store update and shows their notes.
    apply(events) {
      const notes = store.update(state => events.flatMap(event => award(ctx, state, event, today())));
      this.toast(notes);
      return notes;
    },
    navigate(hash) {
      if (location.hash === `#${hash}`) render();
      else location.hash = hash;
    },
    rerender({ keepScroll = true } = {}) {
      const y = window.scrollY;
      this.redrawing = true;
      try { render(true); } finally { this.redrawing = false; }
      if (keepScroll) window.scrollTo({ top: y });
    },
    setLanguage(next) {
      if (next === getLang()) return;
      setLang(next);
      safeSet(storage, LANG_KEY, next);
      applyChrome();
      this.rerender();
    },
    setLevel(next, destination) {
      if (!LEVELS.includes(next)) return false;
      const changed = next !== currentLevel(store.state);
      if (changed) store.update(state => { state.settings.level = next; });
      const landing = destination || (changed && route.key && LEVEL_LANDING[route.view]);
      if (landing) this.navigate(landing);
      else if (changed) this.rerender();
      return changed;
    },
    setTheme(mode) {
      if (mode === 'light' || mode === 'dark') {
        root.dataset.theme = mode;
        safeSet(storage, THEME_KEY, mode);
      } else {
        delete root.dataset.theme;
        try { storage?.removeItem(THEME_KEY); } catch { /* ignore */ }
      }
      applyTheme();
    },
    themeMode: () => root.dataset.theme || 'auto'
  };

  function drawChrome() {
    const state = store.state;
    const level = currentLevel(state);
    if (headerLevel.value !== level) headerLevel.value = level;
    root.toggleAttribute('data-reduce-motion', state.settings.reduceMotion);
    const day = today();
    const key = `${getLang()}/${day}/${state.xp.total}/${state.streak.current}/${state.streak.lastGoalDay}`;
    if (key !== hudKey) {
      hud.innerHTML = renderHud(state, day);
      hudKey = key;
    }
  }

  function render(initial = false) {
    cleanup?.();
    cleanup = null;
    if (expireWritingDrafts(ctx.writingExercises, store.state.writingCourse, now())) {
      store.save();
      store.flush();
    }
    route = parse(location.hash, ctx);
    // An old link to a merged exam moves to the exam that holds its task now.
    if (ctx.examAliases.has(location.hash.split(/[/?]/)[1]) || route.moved) history.replaceState(history.state, '', `#${route.hash}`);
    const needsCourse = COURSE_VIEWS.has(route.view) || (COURSE_DETAIL_VIEWS.has(route.view) && route.key);
    const activeLevel = currentLevel(store.state);
    const expectedLevel = requiredLevel(ctx, route);
    const blocked = (needsCourse && !levelHasContent(activeLevel)) || (expectedLevel && expectedLevel !== activeLevel);
    view = blocked ? unavailableCourse : views[route.view];
    document.body.classList.toggle('player-mode', !blocked && PLAYER_VIEWS.has(route.view));
    document.body.dataset.view = route.view;
    picker?.hide();
    // Remember where the learner stopped in grammar, writing and exams.
    const task = route.view === 'writing' && route.task ? ctx.writingExercises.get(route.key) : null;
    const unopened = task?.heldOut && !store.state.writingCourse[task.id];
    const area = blocked || unopened ? null : areaOf(route);
    if (area && !app.redrawing) {
      const last = levelStops(store.state)?.[area];
      const day = today();
      if (last?.hash !== route.hash || last?.day !== day) store.update(state => recordVisit(state, route, day));
    }
    if (highlightedTab !== route.tab) {
      highlightedTab = route.tab;
      for (const anchor of nav) {
        const tab = anchor.dataset.tab ?? 'settings';
        if (tab === highlightedTab) anchor.setAttribute('aria-current', 'page');
        else anchor.removeAttribute('aria-current');
      }
    }
    content.innerHTML = view.render(app, route);
    refreshListingView();
    document.title = view.title ? `${plainText(view.title(app, route))} · ${t('brand')}` : t('docTitle');
    cleanup = view.mount?.(app, content, route) || null;
    drawChrome();
    if (!initial) {
      mobileMore.open = false;
      main.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    }
  }

  store.subscribe(drawChrome);

  // Library: any German word or sentence on the platform can be saved.
  app.notify = (text, icon = '✓') => toaster([{ icon, text, kind: 'goal' }]);
  app.saveWord = word => {
    const saved = store.update(state => addWord(state, word, today()));
    if (saved) toaster([{ icon: '📒', text: t('wordAddedToast', saved), kind: 'word' }]);
    if (route?.view === 'vocab') app.rerender();
    return saved;
  };
  picker = mountWordPicker({
    isSaved: word => hasWord(store.state, word),
    save: word => app.saveWord(word),
    // No lookups while a question is still open.
    blocked: el => Boolean(el.closest('.lesson-quiz') && document.querySelector('[data-check]'))
  });

  const notice = [];
  if (!store.available) notice.push(t('storageOff'));
  if (store.migrated) notice.push(t('migrated'));
  if (notice.length) {
    $('#notice-slot').innerHTML = notice.map(text => `<p class="notice dismissible">${prose(text)} <button type="button" class="btn quiet" data-dismiss>${esc(t('dismiss'))}</button></p>`).join('');
    $('#notice-slot').addEventListener('click', event => event.target.closest('[data-dismiss]')?.parentElement.remove());
  }

  function updateTopicSetting(target, key, value, focusSelector) {
    if (store.state.settings[key] === value) return;
    store.update(state => { state.settings[key] = value; });
    if (['grammar', 'island', 'topics'].includes(route.view) || (route.view === 'lesson' && key === 'roadmap')) app.rerender();
    (content.querySelector(focusSelector) || content.querySelector('[data-topic-search]'))?.focus({ preventScroll: true });
  }

  document.addEventListener('click', event => {
    if (mobileMore.open && (!mobileMore.contains(event.target) || event.target.closest('.mobile-menu-link'))) mobileMore.open = false;
    const mode = event.target.closest('[data-roadmap-mode]');
    if (mode) updateTopicSetting(mode, 'roadmap', mode.dataset.roadmapMode, `[data-roadmap-mode="${mode.dataset.roadmapMode}"]`);
    const show = event.target.closest('[data-show-completed]');
    if (show) updateTopicSetting(show, 'hideCompleted', false, '[data-hide-completed]');
  });
  document.addEventListener('change', event => {
    if (!event.target.matches('[data-hide-completed]')) return;
    updateTopicSetting(event.target, 'hideCompleted', event.target.checked, '[data-hide-completed]');
  });
  for (const el of document.querySelectorAll('[data-lang]')) el.addEventListener('click', () => app.setLanguage(el.dataset.lang));
  headerLevel.addEventListener('change', () => app.setLevel(headerLevel.value));
  themeButton.addEventListener('click', () => app.setTheme(currentTheme() === 'dark' ? 'light' : 'dark'));
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
  $('.skip').addEventListener('click', event => {
    event.preventDefault();
    main.focus();
  });
  window.addEventListener('hashchange', () => render());
  window.addEventListener('pagehide', () => store.flush());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') store.flush();
  });
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && mobileMore.open) {
      event.preventDefault();
      mobileMore.open = false;
      mobileMore.querySelector('summary').focus();
      return;
    }
    // Escape leaves a lesson or practice run, like the close button.
    if (event.key === 'Escape' && document.body.classList.contains('player-mode') && !event.target.closest('details[open], textarea')) {
      document.querySelector('[data-player-close]')?.click();
      return;
    }
    view?.onKey?.(app, event);
  });
  content.addEventListener('click', event => {
    const target = event.target.closest('[data-action]');
    if (!target || target.disabled) return;
    if (target.matches('a[href]') && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
    const handler = view?.actions?.[target.dataset.action] || globalActions[target.dataset.action];
    if (handler) {
      event.preventDefault();
      handler(app, target, event);
    }
  });
  content.addEventListener('input', event => view?.onInput?.(app, event));
  content.addEventListener('change', event => view?.onChange?.(app, event));

  // Once a day the progress is saved to a file, on the first visit and when
  // a tab that stayed open is used again on a new day. Automated browsers are
  // left alone, so test runs do not fill the download folder.
  function autoBackup() {
    const day = today();
    const fresh = normalizeState(defaultState(day), ctx, day);
    if (navigator.webdriver || !backupDue(store.state, fresh, safeGet(storage, AUTO_BACKUP_KEY), day)) return;
    if (!safeSet(storage, AUTO_BACKUP_KEY, day)) return;
    settings.downloadBackup(app);
    app.notify(t('autoBackupDone'), '💾');
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') autoBackup();
  });

  watchExamIndex();
  applyChrome();
  render(true);
  autoBackup();
}

boot();
