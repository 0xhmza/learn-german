// Renders every page in both languages without a browser and checks that
// no template hole leaks into the markup.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang } from '../src/js/i18n/index.js';
import { parse } from '../src/js/router.js';
import { award } from '../src/js/engine/gamification.js';
import { LAYOUTS, renderMap, routePoints } from '../src/js/components/map.js';
import { renderHud } from '../src/js/components/hud.js';
import { renderIndex } from '../src/js/components/sidebar.js';
import * as home from '../src/js/views/home.js';
import * as grammar from '../src/js/views/grammar.js';
import * as island from '../src/js/views/island.js';
import * as topics from '../src/js/views/topics.js';
import { vocab, writing, level } from '../src/js/views/sections.js';
import * as lesson from '../src/js/views/lesson.js';
import * as practice from '../src/js/views/practice.js';
import * as quiz from '../src/js/views/quiz.js';
import * as progress from '../src/js/views/progress.js';
import * as settings from '../src/js/views/settings.js';
import * as readings from '../src/js/views/readings.js';
import * as sprachbausteine from '../src/js/views/sprachbausteine.js';
import * as cards from '../src/js/views/cards.js';
import * as modelExams from '../src/js/views/model-exams.js';
import * as listeningTrainer from '../src/js/views/listening-trainer.js';
import * as flashcards from '../src/js/views/flashcards.js';
import { context, freshState } from './support/context.js';

const day = '2026-11-14';
const views = { home, grammar, island, topics, level, vocab, writing, 'listening-trainer': listeningTrainer, flashcards, lesson, practice, quiz, progress, settings, readings, sprachbausteine, cards, 'model-exams': modelExams };

function fakeApp(ctx, state) {
  const store = {
    state,
    available: true,
    update(fn) { return fn(this.state); },
    save() {},
    replace(next) { this.state = next; }
  };
  return {
    ctx,
    store,
    get state() { return store.state; },
    day: () => day,
    reduceMotion: () => true,
    redrawing: false,
    themeMode: () => 'auto',
    route: null,
    apply(events) { return events.flatMap(event => award(ctx, store.state, event, day)); }
  };
}

function check(html, where) {
  assert.equal(typeof html, 'string', where);
  assert.ok(html.length > 100, `${where}: suspiciously short`);
  const markup = html.replace(/data:image\/webp;base64,[A-Za-z0-9+/=]+/g, 'data:image/webp');
  for (const hole of ['undefined', '[object Object]', 'NaN', '${']) {
    assert.ok(!markup.includes(hole), `${where}: contains ${hole}`);
  }
}

function busyState(ctx) {
  const state = freshState(ctx, day);
  state.settings.dailyGoal = 15;
  const passiv = ctx.islandLessons('passiv');
  for (const item of passiv) award(ctx, state, { kind: 'lessonLearned', lesson: item.id }, day);
  award(ctx, state, { kind: 'lessonRun', lesson: passiv[0].id, correct: 9, total: 9 }, day);
  award(ctx, state, { kind: 'exam', island: 'passiv', correct: 9, total: 10 }, day);
  award(ctx, state, { kind: 'answer', q: ctx.route[0].questions[0], correct: false }, day);
  return state;
}

for (const lang of ['ar', 'de']) {
  test(`every page renders in ${lang} for a new and an active learner`, () => {
    setLang(lang);
    const ctx = context();
    for (const [label, state] of [['new', freshState(ctx, day)], ['active', busyState(ctx)]]) {
      const app = fakeApp(ctx, state);
      const routes = ['#home', '#practice', '#progress', '#settings', '#topics', '#vokabeln', '#schreiben',
        '#level', '#level/a1', '#level/c1', '#grammatik',
        ...ctx.islands.map(item => `#island/${item.id}`),
        ...[...ctx.lessons.keys()].map(id => `#lesson/${id}`),
        '#practice/passiv-perfekt', '#practice/exam-passiv', '#practice/mixed', '#practice/test', '#practice/mistakes',
        '#readings', '#sprachbausteine', '#cards', '#cards/genitiv', '#practice/apply-genitiv',
        '#model-exams', ...[...ctx.modelTests.values()].flatMap(model => [`#model-exams/${model.id}`, ...model.sections.map(section => `#model-exams/${model.id}/${section.id}`)]),
        ...[...ctx.practiceSets.keys()].map(id => `#practice/${id}`),
        ...[...ctx.readings.keys()].map(id => `#readings/${id}`),
        ...[...ctx.sprachbausteine.keys()].map(id => `#sprachbausteine/${id}`),
        '#hoertraining', ...['runde', 'einstufung', 'texte', 'methode', 'diktat', 'laute', 'zahlen', 'satzende', 'alltag', 'karten'].map(key => `#hoertraining/${key}`),
        ...ctx.listenTrainer.texts.map(text => `#hoertraining/text-${text.id}`),
        '#karten', '#karten/heute', ...ctx.flash.decks.map(deck => `#karten/${deck.id}`)];
      for (const hash of routes) {
        const route = parse(hash, ctx);
        app.route = route;
        const html = views[route.view].render(app, route);
        check(html, `${label} ${lang} ${hash}`);
        if (views[route.view].title) assert.ok(views[route.view].title(app, route), `${hash} title`);
      }
      check(renderMap(app, 'wide'), `${label} map wide`);
      check(renderMap(app, 'tall'), `${label} map tall`);
      check(renderHud(app.state, day), `${label} hud`);
      check(renderIndex({ ctx, state: app.state }).html, `${label} index`);
    }
  });
}

test('the grammar page lists every island and lesson of the selected level', () => {
  setLang('de');
  const ctx = context();
  const app = fakeApp(ctx, freshState(ctx, day));
  for (const level of ['B1', 'B2']) {
    app.state.settings.level = level;
    const html = grammar.render(app, parse('#grammatik', ctx));
    for (const lesson of ctx.route) assert.equal(html.includes(`#lesson/${lesson.id}"`), lesson.level.startsWith(`${level}.`), lesson.id);
    for (const item of ctx.islands) assert.equal(html.includes(`#island/${item.id}"`),
      ctx.islandLessons(item.id)[0].level.startsWith(`${level}.`), item.id);
  }
});

test('all model exams are visible and the chart uses the same progress as the cards', () => {
  setLang('de');
  const ctx = context();
  const state = freshState(ctx, day);
  const b1Models = [...ctx.modelTests.values()].filter(model => (model.level ?? 'B1') === 'B1');
  const [complete, active, retake] = b1Models;
  state.modelExams[complete.id] = Object.fromEntries(complete.sections
    .filter(section => /^(lesen|sprache)-/.test(section.id))
    .map(section => [section.id, { checked: true }]));
  state.modelExams[active.id] = { schreiben: { writing: 'Liebe Eva,' } };
  state.modelExams[retake.id] = { 'sprache-1': { checked: false, previouslyChecked: true } };
  const app = fakeApp(ctx, state);
  const html = modelExams.render(app, parse('#model-exams', ctx));
  assert.doesNotMatch(html, /<details/);
  assert.equal((html.match(/class="panel exam-card"/g) || []).length, b1Models.length);
  assert.equal((html.match(/class="exam-chart-column /g) || []).length, b1Models.length);
  assert.match(html, /exam-chart-column done/);
  assert.equal((html.match(/exam-chart-column started/g) || []).length, 2);
  assert.match(html, /6 von 85 Prüfungsteilen ausgewertet/);
  assert.match(html, /100%/);
  assert.match(html, /Entwurf gespeichert/);
});

test('the lesson renders only the saved screen and keeps questions in the practice run', () => {
  setLang('de');
  const ctx = context();
  const state = freshState(ctx, day);
  const app = fakeApp(ctx, state);
  const route = parse('#lesson/genitiv', ctx);
  app.route = route;
  const intro = lesson.render(app, route);
  assert.match(intro, /data-lesson-slide="intro"/);
  assert.match(intro, /class="player-bar"/);
  assert.match(intro, /data-continue/);
  assert.doesNotMatch(intro, /class="wr"|id="quiz-prompt"|<table>|data-deck-back/);
  state.lessonSlides.genitiv = 'quiz-1';
  const question = lesson.render(app, route);
  assert.match(question, /class="lesson-quiz"/);
  assert.match(question, /data-check/);
  assert.equal(state.runs['lesson-practice-genitiv'].ids.length, ctx.lessons.get('genitiv').questions.length + 1);
  assert.equal(state.runs.genitiv, undefined);
  assert.equal(state.lastRun, null);
  state.lessonSlides.genitiv = 'finish';
  app.redrawing = true;
  const finish = lesson.render(app, route);
  assert.match(finish, /Lektion geschafft!/);
  assert.match(finish, /href="#cards\/genitiv"/);
  assert.match(finish, /href="#lesson\/genitiv-praep"/);
});

test('the map marks conquered islands and places the boat', () => {
  setLang('ar');
  const ctx = context();
  const app = fakeApp(ctx, busyState(ctx));
  const svg = renderMap(app, 'wide');
  assert.match(svg, /class="isle conquered[^"]*" data-island="passiv"/);
  assert.match(svg, /class="token" transform="translate\([\d.]+ [\d.]+\)"/);
  assert.equal((svg.match(/class="route-seg"/g) || []).length, 10);
});

test('the Arabic map moves islands, docks and the treasure to mirrored coordinates', () => {
  const ctx = context();
  for (const [name, layout] of Object.entries(LAYOUTS)) {
    const ltr = routePoints(ctx, name, false);
    const rtl = routePoints(ctx, name, true);
    assert.deepEqual(rtl, ltr.map(([x, y]) => [layout.width - x, y]));
  }
});

test('search in the index finds lessons in both scripts', () => {
  setLang('ar');
  const ctx = context();
  const state = freshState(ctx, day);
  assert.equal(renderIndex({ ctx, state, query: 'Plusquamperfekt' }).count, 1);
  assert.equal(renderIndex({ ctx, state, query: 'المجهول' }).count >= 3, true);
  assert.equal(renderIndex({ ctx, state, query: 'zzzz' }).count, 0);
});

test('both roadmaps use the same progress and hide completed topics without changing totals', () => {
  setLang('de');
  const ctx = context();
  const state = freshState(ctx, day);
  state.completed['passiv-perfekt'] = day;
  state.started['je-desto'] = true;
  for (const roadmap of ['islands', 'telc']) {
    state.settings.roadmap = roadmap;
    state.settings.hideCompleted = false;
    const full = renderIndex({ ctx, state });
    assert.equal(full.count, 51);
    assert.match(full.html, /lang="de" dir="ltr">Passiv im Perfekt/);
    assert.match(full.html, /topic-status done/);
    assert.match(full.html, /topic-status started/);
    const groupSize = roadmap === 'islands' ? 4 : 5;
    assert.match(full.html, new RegExp(`value="1" max="${groupSize}"`));
    state.settings.hideCompleted = true;
    const incomplete = renderIndex({ ctx, state });
    assert.equal(incomplete.count, full.count - 1);
    assert.equal(incomplete.hidden, 1);
    assert.doesNotMatch(incomplete.html, /#lesson\/passiv-perfekt"/);
    assert.match(incomplete.html, new RegExp(`value="1" max="${groupSize}"`));
    assert.match(renderIndex({ ctx, state, query: 'Passiv im Perfekt' }).html, /data-show-completed/);
  }
});

test('the dashboard shows the current level and progress in six areas, nothing more', () => {
  setLang('de');
  const ctx = context();
  const state = freshState(ctx, day);
  const app = fakeApp(ctx, state);
  const dashboard = home.render(app, parse('#home', ctx));
  for (const href of ['grammatik', 'vokabeln', 'hoeren', 'karten', 'schreiben', 'model-exams']) assert.match(dashboard, new RegExp(`class="progress-card [^"]*" href="#${href}"`), href);
  assert.equal((dashboard.match(/class="progress-card /g) || []).length, 6);
  assert.doesNotMatch(dashboard, /#lesson\/|class="modules"|class="resume-card|goal-widget|rank-widget/);
  assert.ok(dashboard.indexOf('href="#level"') < dashboard.indexOf('streak-widget'), 'the level card sits above the streak');
  assert.match(dashboard, /Aktuelle Stufe/);
  assert.match(dashboard, /0 von 51 Lektionen gelernt/);
});

test('switching the level changes the dashboard and the area pages', () => {
  setLang('de');
  const ctx = context();
  const state = freshState(ctx, day);
  const app = fakeApp(ctx, state);
  const picker = level.render(app, parse('#level', ctx));
  for (const id of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']) assert.match(picker, new RegExp(`data-action="pick-level" data-level="${id}" aria-pressed="${id === 'B1'}"`), id);
  state.settings.level = 'B2';
  const dashboard = home.render(app, parse('#home', ctx));
  assert.match(dashboard, /href="#level" aria-label="Aktuelle Stufe: B2/);
  assert.match(dashboard, /0 von 28 Lektionen gelernt/);
  assert.match(grammar.render(app, parse('#grammatik', ctx)), /Einfach weiter! Deutsch B2/);
  assert.match(writing.render(app), /#model-exams\/b2-stadt-und-alltag\/schreiben/);
  assert.match(modelExams.render(app, parse('#model-exams', ctx)), /Offizieller telc Übungstest mit Audio/);
  assert.match(vocab.render(app), /Wortschatz nach Lektion/);
  state.settings.level = 'C2';
  assert.match(grammar.render(app, parse('#grammatik', ctx)), /Inhalte in Vorbereitung/);
});

test('B1 and B2 Lesen 1 share the unified text-card UI and Lesen 2/3/Hören use unified controls', () => {
  const ctx = context();
  const b1 = [...ctx.modelTests.values()].find(model => (model.level ?? 'B1') === 'B1');
  const b2 = [...ctx.modelTests.values()].find(model => model.level === 'B2' && !model.archive);
  for (const lang of ['de', 'ar']) {
    setLang(lang);
    const state = freshState(ctx, day);
    const app = fakeApp(ctx, state);
    const renderExam = (model, part, checked = false) => {
      state.settings.level = model.level ?? 'B1';
      state.modelExams[model.id] = checked ? { [part]: { checked: true, responses: {} } } : {};
      const route = parse(`#model-exams/${model.id}/${part}`, ctx);
      app.route = route;
      return modelExams.render(app, route);
    };
    for (const model of [b1, b2]) {
      const l1 = renderExam(model, 'lesen-1');
      assert.match(l1, /class="exam-part-bar"/, `${model.id} ${lang}`);
      assert.match(l1, /data-exam-progress="5"/, `${model.id} ${lang}`);
      assert.match(l1, /class="panel exam-bank-panel" open/, `${model.id} ${lang}`);
      assert.equal((l1.match(/class="panel exam-text-card"/g) || []).length, 5, `${model.id} ${lang}`);
      assert.equal((l1.match(/<select class="exam-select"/g) || []).length, 5, `${model.id} ${lang}`);
      assert.equal((l1.match(/data-bank-code="/g) || []).length, 10, `${model.id} ${lang}`);
      assert.equal((l1.match(/data-picked-for="/g) || []).length, 5, `${model.id} ${lang}`);
      assert.doesNotMatch(l1, /class="exam-workspace"/, `${model.id} ${lang}: no split workspace`);
      const l1Checked = renderExam(model, 'lesen-1', true);
      assert.match(l1Checked, /class="exam-score-banner (good|warn|bad)" id="exam-result" tabindex="-1"/, `${model.id} ${lang}`);

      const l2 = renderExam(model, 'lesen-2');
      assert.match(l2, /<h3 class="exam-article-title">/, `${model.id} ${lang}`);
      assert.equal((l2.match(/<input type="radio" data-exam-item="/g) || []).length, 15, `${model.id} ${lang}`);
      assert.doesNotMatch(l2, /<select data-exam-item="/, `${model.id} ${lang}`);

      const l3 = renderExam(model, 'lesen-3');
      assert.equal((l3.match(/class="exam-ad" data-bank-code="/g) || []).length, 12, `${model.id} ${lang}`);
      assert.equal((l3.match(/<select class="exam-select"/g) || []).length, 10, `${model.id} ${lang}`);
    }
    const h1 = renderExam(b1, 'hoeren-1');
    assert.equal((h1.match(/class="exam-choice-list is-tf"/g) || []).length, 5, lang);
    assert.equal((h1.match(/<input type="radio" data-exam-item="/g) || []).length, 10, lang);
    assert.doesNotMatch(h1, /<select data-exam-item="/, lang);
  }
});
