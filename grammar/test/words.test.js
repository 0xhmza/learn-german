// The word list and the gap texts of the Sprachbausteine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setLang } from '../src/js/i18n/index.js';
import { parse } from '../src/js/router.js';
import { cleanWord, cleanText, addWord, addOwnWord, removeWord, wordList, library, libraryDeck, metaOf, setLearned, setBuried, MAX_WORDS } from '../src/js/engine/words.js';
import { buildTranslator } from '../src/js/engine/translate.js';
import { verbMeanings } from '../src/js/engine/verb-gym.js';
import * as F from '../src/js/engine/flashcards.js';
import * as flashcards from '../src/js/views/flashcards.js';
import { missingTranslations } from '../scripts/translations.js';
import { normalizeState, exportBackup, importBackup } from '../src/js/engine/migrate.js';
import { vocab } from '../src/js/views/sections.js';
import * as sprachbausteine from '../src/js/views/sprachbausteine.js';
import * as modelExams from '../src/js/views/model-exams.js';
import { context, freshState } from './support/context.js';

const day = '2026-11-14';
const fakeApp = (ctx, state) => {
  const store = { state, available: true, update(fn) { return fn(this.state); }, save() {} };
  return { ctx, store, get state() { return store.state; }, day: () => day, redrawing: false, route: null };
};

test('a picked string is saved as one German word without punctuation', () => {
  assert.equal(cleanWord('Gebäudes.'), 'Gebäudes');
  assert.equal(cleanWord(' „Umzug“ '), 'Umzug');
  assert.equal(cleanWord('E-Mail,'), 'E-Mail');
  assert.equal(cleanWord('geht’s'), 'geht’s');
  assert.equal(cleanWord('zwei Wörter'), null);
  assert.equal(cleanWord('المبنى'), null);
  assert.equal(cleanWord('123'), null);
  assert.equal(cleanWord(''), null);
  assert.equal(cleanWord('x'.repeat(80)), null);
});

test('words are added once, removed, listed newest first and capped', () => {
  const ctx = context();
  const state = freshState(ctx, day);
  assert.equal(addWord(state, 'Umzug!', '2026-11-01'), 'Umzug');
  assert.equal(addWord(state, 'Umzug', '2026-11-05'), 'Umzug');
  assert.equal(state.words.Umzug, '2026-11-01', 'the first day stays');
  addWord(state, 'Ausweis', '2026-11-03');
  addWord(state, 'Laden', '2026-11-03');
  assert.deepEqual(wordList(state).map(([word]) => word), ['Laden', 'Ausweis', 'Umzug']);
  removeWord(state, 'Ausweis');
  assert.deepEqual(Object.keys(state.words), ['Umzug', 'Laden']);
  assert.equal(addWord(state, 'نص عربي', day), null);
  for (let i = 0; i < MAX_WORDS + 5; i++) addWord(state, `Wort${'abcdefghij'[i % 10]}${i}`.replace(/\d/g, d => 'klmnopqrst'[d]), day);
  assert.equal(Object.keys(state.words).length, MAX_WORDS);
  assert.equal(state.words.Umzug, undefined, 'the oldest words go first');
});

test('the word list survives saving, loading and backups, and bad entries are dropped', () => {
  const ctx = context();
  const state = freshState(ctx, day);
  addWord(state, 'Gebäudes', day);
  const raw = JSON.parse(JSON.stringify(state));
  raw.words[' zwei Wörter,'] = day;
  raw.words.Laden = 'gestern';
  raw.words['المبنى'] = day;
  const loaded = normalizeState(raw, ctx, day);
  assert.deepEqual(loaded.words, { Gebäudes: day });
  const restored = importBackup(JSON.parse(JSON.stringify(exportBackup(loaded, ctx))), ctx, day);
  assert.deepEqual(restored.words, { Gebäudes: day });
  assert.deepEqual(normalizeState({ ...raw, words: ['Umzug'] }, ctx, day).words, {});
});

for (const lang of ['de', 'ar']) {
  test(`the library lists saved words as German text (${lang})`, () => {
    setLang(lang);
    const ctx = context();
    const state = freshState(ctx, day);
    const app = fakeApp(ctx, state);
    assert.match(vocab.render(app), /class="muted">[^<]+<\/p>\s*<\/section>/, 'empty list message');
    addWord(state, 'Gebäudes', day);
    const html = vocab.render(app);
    assert.match(html, /<p class="my-word" lang="de" dir="ltr">Gebäudes<\/p>/);
    assert.match(html, /data-action="word-remove" data-word="Gebäudes"/);
    assert.match(html, /data-action="words-copy"/);
  });
}

test('any selected text is saved on one line with balanced punctuation', () => {
  assert.equal(cleanText('Der Eingang des\n  Gebäudes ist zu.'), 'Der Eingang des Gebäudes ist zu.');
  assert.equal(cleanText(', wenn wir Zeit haben –'), 'wenn wir Zeit haben');
  assert.equal(cleanText('„Komm doch mit!“'), '„Komm doch mit!“');
  assert.equal(cleanText('„Komm doch mit!'), 'Komm doch mit!');
  assert.equal(cleanText('sagte sie“'), 'sagte sie');
  assert.equal(cleanText('ein Platz (mit Dach)'), 'ein Platz (mit Dach)');
  assert.equal(cleanText('19 % Mehrwertsteuer'), '19 % Mehrwertsteuer');
  assert.equal(cleanText('Umzug.'), 'Umzug');
  assert.equal(cleanText('Das heißt: المبنى'), null);
  assert.equal(cleanText('1 2 3'), null);
  assert.equal(cleanText('Wort '.repeat(200)), null);
  for (const text of ['„Ja“, sagte er.', 'Wie geht’s?', '(a) Er kommt, (b) er geht']) assert.equal(cleanText(cleanText(text)), cleanText(text));
});

test('learned entries stay until they are buried, and can be dug up again', () => {
  const ctx = context();
  const state = freshState(ctx, day);
  for (const text of ['Umzug', 'Wir ziehen um.', 'Laden']) addWord(state, text, day);
  const texts = filter => library(state, filter).map(entry => entry.text);
  assert.deepEqual(texts('sentences'), ['Wir ziehen um.']);
  setLearned(state, 'Umzug', day);
  assert.deepEqual(texts('learned'), ['Umzug']);
  assert.equal(texts('all').length, 3, 'learned entries are kept');
  setBuried(state, 'Umzug', true);
  assert.deepEqual(texts('all'), ['Laden', 'Wir ziehen um.']);
  assert.deepEqual(texts('buried'), ['Umzug']);
  const loaded = normalizeState(JSON.parse(JSON.stringify(state)), ctx, day);
  assert.deepEqual(loaded.wordMeta, { Umzug: { learned: day, buried: true } });
  setBuried(state, 'Umzug', false);
  assert.deepEqual(texts('learned'), ['Umzug']);
  removeWord(state, 'Umzug');
  assert.deepEqual(state.wordMeta, {});
});

test('entries typed by hand keep their own translation', () => {
  const ctx = context();
  const state = freshState(ctx, day);
  assert.deepEqual(addOwnWord(state, ' Feierabend! ', '  end of\n work ', day), { word: 'Feierabend', existed: false });
  assert.equal(addOwnWord(state, 'Feierabend', '   ', day), null, 'a translation is required');
  assert.equal(addOwnWord(state, 'نص عربي', 'text', day), null, 'the entry is German');
  setBuried(state, 'Feierabend', true);
  assert.deepEqual(addOwnWord(state, 'Feierabend', 'نهاية الدوام', '2026-11-20'), { word: 'Feierabend', existed: true });
  assert.deepEqual(state.words, { Feierabend: day }, 'the first day stays');
  assert.deepEqual(metaOf(state, 'Feierabend'), { translation: 'نهاية الدوام' });
  const restored = importBackup(JSON.parse(JSON.stringify(exportBackup(state, ctx))), ctx, day);
  assert.deepEqual(restored.wordMeta, state.wordMeta);
  addOwnWord(state, 'Feierabend', '<b>after work</b>', day);
  const [card] = libraryDeck(state, () => null, { de: 'x', ar: 'x' }).cards;
  assert.equal(card.ar, '<b>after work</b>');
  assert.equal(card.own, true);
  for (const lang of ['de', 'ar']) {
    setLang(lang);
    const html = vocab.render(fakeApp(ctx, state));
    assert.match(html, /<form class="lib-form"/);
    assert.match(html, /<p class="lib-ar own" dir="auto">&lt;b&gt;after work&lt;\/b&gt;<\/p>/);
  }
});

test('translations cover whole sentences, several sentences and pieces of one', () => {
  const ctx = context();
  const { translate } = buildTranslator({
    texts: { 'Der Eingang des Gebäudes ist zu.': 'مدخل المبنى مغلق.', 'Wir warten draußen.': 'ننتظر في الخارج.' },
    words: { Eingang: 'مدخل', des: 'أداة', Gebäudes: 'مبنى' }
  }, verbMeanings(ctx.verbs));
  assert.deepEqual(translate('Eingang'), { ar: 'مدخل', exact: true });
  assert.equal(translate('Der Eingang des Gebäudes ist zu').ar, 'مدخل المبنى مغلق.');
  assert.equal(translate('Der Eingang des Gebäudes ist zu. Wir warten draußen.').ar, 'مدخل المبنى مغلق. ننتظر في الخارج.');
  const part = translate('Eingang des Gebäudes');
  assert.equal(part.exact, false);
  assert.equal(part.context.ar, 'مدخل المبنى مغلق.');
  assert.deepEqual(part.words.map(([word]) => word), ['Eingang', 'des', 'Gebäudes']);
  assert.equal(translate('gegangen').ar, translate('gehen').ar, 'verb forms have the meaning of the verb');
  assert.equal(translate('Xyzzy'), null);
});

test('the library is a flashcard deck without buried entries', () => {
  const ctx = context();
  const state = freshState(ctx, day);
  const entries = ['Umzug', 'Laden', 'Ausweis', 'Wir ziehen um.', 'Schalter'];
  for (const text of entries) addWord(state, text, day);
  setLearned(state, 'Laden', day);
  setLearned(state, 'Ausweis', day);
  setBuried(state, 'Ausweis', true);
  const { translate } = buildTranslator({ texts: { 'Wir ziehen um.': 'ننتقل.' }, words: { Umzug: 'انتقال', Laden: 'متجر', Ausweis: 'هوية', Schalter: 'شباك' } });
  const deck = libraryDeck(state, translate, { de: 'x', ar: 'x' });
  assert.deepEqual(deck.cards.map(card => card.de), ['Schalter', 'Wir ziehen um.', 'Laden', 'Umzug']);
  F.grade(state, deck.cards[0], 'good', day);
  assert.equal(metaOf(state, 'Schalter').card.box, 1);
  assert.equal(F.deckStats(state, deck, day).learned, 1);
  assert.deepEqual(normalizeState(JSON.parse(JSON.stringify(state)), ctx, day).wordMeta, state.wordMeta);
  const route = parse('#vokabeln/karten', ctx);
  assert.deepEqual(route, { view: 'flashcards', key: 'library', hash: 'vokabeln/karten', tab: 'vocab' });
  for (const lang of ['ar', 'de']) {
    setLang(lang);
    const app = { ...fakeApp(ctx, state), state, route, translator: { translate }, reduceMotion: () => true, rerender() { this.html = flashcards.render(this, route); } };
    assert.match(flashcards.render(app, route), /data-action="fc-start"/);
    assert.ok(!/undefined|NaN/.test(flashcards.render(app, route)));
    assert.match(flashcards.render({ ...app, translator: null }, route), /role="status"/);
  }
});

test('every German text that can be selected has an Arabic translation', async () => {
  const { texts, words } = await missingTranslations();
  assert.deepEqual(texts.slice(0, 5), [], `${texts.length} texts without a translation; see README, "Translations"`);
  assert.deepEqual(words.slice(0, 5), [], `${words.length} words without a translation`);
});

test('Sprachbausteine part 1 has a dropdown in every gap, part 2 drop gaps and a word list', () => {
  setLang('de');
  const ctx = context();
  const state = freshState(ctx, day);
  const app = fakeApp(ctx, state);
  for (const set of ctx.sprachbausteine.values()) {
    const route = parse(`#sprachbausteine/${set.id}`, ctx);
    app.route = route;
    const html = sprachbausteine.render(app, route);
    if (set.bank) {
      assert.equal((html.match(/data-drop-gap="/g) || []).length, set.gaps.length, set.id);
      assert.equal((html.match(/class="bank-chip /g) || []).length, set.bank.length, set.id);
      assert.doesNotMatch(html, /<select/, set.id);
    } else {
      assert.equal((html.match(/data-sprach-gap="/g) || []).length, set.gaps.length, set.id);
      assert.doesNotMatch(html, /data-drop-gap/, set.id);
    }
  }
  const bankSet = [...ctx.sprachbausteine.values()].find(set => set.bank);
  state.sprach[bankSet.id] = { answers: bankSet.gaps.map((gap, i) => (i === 0 ? bankSet.bank[0] : '')), finished: false };
  const route = parse(`#sprachbausteine/${bankSet.id}`, ctx);
  app.route = route;
  const html = sprachbausteine.render(app, route);
  assert.match(html, new RegExp(`class="drop-gap filled" data-drop-gap="0" data-value="${bankSet.bank[0]}"`));
  assert.match(html, new RegExp(`class="bank-chip used" data-bank-value="${bankSet.bank[0]}"[^>]*disabled`));
});

for (const lang of ['de', 'ar']) {
  test(`mock exam Sprachbausteine fill their gaps in the text (${lang})`, () => {
    setLang(lang);
    const ctx = context();
    const state = freshState(ctx, day);
    const app = fakeApp(ctx, state);
    for (const model of ctx.modelTests.values()) {
      state.settings.level = model.level ?? 'B1';
      for (const id of ['sprache-1', 'sprache-2']) {
        const section = model.sections.find(part => part.id === id);
        const route = parse(`#model-exams/${model.id}/${id}`, ctx);
        app.route = route;
        const html = modelExams.render(app, route);
        if (section.placeholder) {
          assert.match(html, /class="panel exam-placeholder"/, `${model.id} ${id}: placeholder notice`);
          assert.doesNotMatch(html, /data-drop-gap=|data-exam-item=/);
          continue;
        }
        const gaps = id === 'sprache-1' ? /<select data-exam-item="/g : /data-drop-gap="/g;
        assert.equal((html.match(gaps) || []).length, section.items.length, `${model.id} ${id}`);
        assert.doesNotMatch(html, /class="exam-questions"/, `${model.id} ${id}: no separate answer list while working`);
        if (id === 'sprache-2') assert.equal((html.match(/class="bank-chip /g) || []).length, Object.keys(section.choices).length);
        assert.ok(!/undefined|NaN|\$\{/.test(html), `${model.id} ${id}: template holes`);
      }
    }
    state.settings.level = 'B1';
    const model = [...ctx.modelTests.values()][0];
    const section = model.sections.find(part => part.id === 'sprache-2');
    const [first, second] = section.items;
    state.modelExams[model.id] = { 'sprache-2': { responses: { [first.number]: first.answer, [second.number]: first.answer === 'a' ? 'b' : 'a' }, checked: true } };
    const route = parse(`#model-exams/${model.id}/sprache-2`, ctx);
    app.route = route;
    const checked = modelExams.render(app, route);
    assert.equal((checked.match(/class="exam-filled good"/g) || []).length, 1);
    assert.match(checked, /class="exam-filled bad"[^>]+aria-controls="exam-feedback-32"[^>]*>\s*<small aria-hidden="true">[^<]+<\/small><s>/);
    assert.match(checked, /class="exam-questions exam-gap-feedback"/, 'the answer list returns as feedback');
    assert.equal((checked.match(/class="exam-lesson-link"[^>]+target="_blank" rel="noopener"/g) || []).length, 10);
  });
}
