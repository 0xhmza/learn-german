import { hasWord } from '../engine/words.js';
import { t, num, getLang } from '../i18n/index.js';
import { lessonTitle } from '../content.js';
import { button, esc, de, prose, link, crumbs } from '../components/html.js';
import { readingWords } from '../reading-words.js';
import { levelSoonCard } from '../components/widgets.js';
import { currentLevel, levelHasContent } from '../engine/areas.js';
import { rememberMistake } from '../engine/mistakes.js';
import { listingStatus } from '../components/listing.js';

export const title = (app, route) => app.ctx.readings.get(route.key)?.title[getLang()] ?? t('readingsTitle');

export function render(app, route) {
  const { ctx } = app;
  const reading = ctx.readings.get(route.key);
  const lang = getLang();
  if (!reading) {
    const heading = `${crumbs([['practice', t('practice')], [null, prose(t('readingsTitle'))]])}
      <section class="simple-banner practice-head"><h1>${prose(t('readingsTitle'))}</h1><p>${t('readingsIntro')}</p></section>`;
    if (!levelHasContent(currentLevel(app.state))) return heading + levelSoonCard();
    if (currentLevel(app.state) === 'B2') return `${heading}<div class="study-grid">${[...ctx.modelTests.values()].filter(model => model.level === 'B2' && !model.archive).flatMap(model =>
      model.sections.filter(section => section.id.startsWith('lesen-') && !section.placeholder && !section.scanOnly).map(section => `<article class="panel study-tile">
        <h2>${t('examPartTitle')[section.part ?? section.id]}</h2><p>${esc(model.title[lang])}</p>
        ${link(`model-exams/${model.id}/${section.id}`, t('openReading'))}</article>`)).join('')}</div>`;
    return `${heading}
      <div class="study-grid" data-listing>${[...ctx.readings.values()].map(item => {
        const done = app.state.readingChecks[item.id]?.length ?? 0;
        const total = item.checks.length;
        return `<article class="panel study-tile">
          <h2>${prose(item.title[lang])}</h2>${lang === 'ar' ? `<p>${de(item.title.de)}</p>` : ''}
          <p>${prose(item.summary[lang])}</p>
          <p class="study-meta">${listingStatus(done === total ? 'done' : done ? 'started' : 'new')} <bdi dir="ltr">${num(done)} / ${num(total)}</bdi></p>
          ${link(`readings/${item.id}`, t('openReading'))}</article>`;
      }).join('')}</div>`;
  }
  return `${crumbs([['practice', t('practice')], ['readings', prose(t('readingsTitle'))], [null, prose(reading.title[lang])]])}
    <section class="simple-banner practice-head"><h1>${prose(reading.title[lang])}</h1><p>${prose(t('wordHelp'))}</p></section>
    <article class="panel study-page passage-panel" aria-label="${esc(reading.title[lang])}">
      ${lang === 'ar' ? `<h2 class="passage-title" lang="de" dir="ltr">${esc(reading.title.de)}</h2>` : ''}
      <div class="gloss-row"><div class="gloss-box" role="status" aria-live="polite" aria-atomic="true">
        <bdi id="gloss-word" dir="ltr" lang="de" hidden></bdi><span id="gloss-meaning" lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">${t('wordPlaceholder')}</span>
      </div><button type="button" class="btn quiet gloss-save" id="gloss-save" data-action="save-word" hidden>${t('wordAdd')}</button></div>
      ${reading.paragraphs.map(({ de: line, ar }, paragraph) => {
        let index = 0;
        const words = readingWords(line, ctx.glossary).map(({ text, gloss }) => gloss
          ? `<button type="button" class="gloss-word" data-action="gloss" data-gloss="${esc(gloss)}" aria-pressed="false" tabindex="${index++ === 0 ? '0' : '-1'}">${esc(text)}</button>`
          : esc(text)).join('');
        return `<section class="passage-section"><p class="passage-text" lang="de" dir="ltr">${words}</p>
          <details class="passage-translation"><summary>${t('paragraphTranslation', paragraph + 1)}</summary><p lang="ar" dir="rtl">${esc(ar)}</p></details></section>`;
      }).join('')}
    </article>
    <section class="panel study-page study-followup"><h2>${t('readingCheck')}</h2>
      ${reading.checks.map((item, index) => `<details class="result-row"><summary>${prose(item.prompt[lang])}</summary><div class="mistake-details">
        <p>${prose(item.answer[lang])}</p><div class="actions">
        ${button('reading-rate', t('selfYes'), 'secondary', `data-check-index="${index}" data-right="true"`)}
        ${button('reading-rate', t('selfNo'), 'quiet', `data-check-index="${index}"`)}</div></div></details>`).join('')}
    </section>
    <section class="panel study-page study-followup"><h2>${t('readingRules')}</h2><ul class="study-rules">
      ${reading.lessons.map(id => `<li><a href="#lesson/${id}">${prose(lessonTitle(ctx.lessons.get(id), lang))}</a></li>`).join('')}</ul></section>`;
}

function showGloss(target, app) {
  const previous = document.querySelector('.gloss-word[aria-pressed="true"]');
  if (previous) previous.setAttribute('aria-pressed', 'false');
  const paragraph = target.closest('.passage-text');
  paragraph.querySelector('[tabindex="0"]').tabIndex = -1;
  target.tabIndex = 0;
  target.setAttribute('aria-pressed', 'true');
  const word = document.querySelector('#gloss-word');
  word.textContent = target.textContent;
  word.hidden = false;
  const meaning = document.querySelector('#gloss-meaning');
  meaning.lang = 'ar';
  meaning.dir = 'rtl';
  meaning.textContent = target.dataset.gloss;
  const save = document.querySelector('#gloss-save');
  const saved = hasWord(app.state, target.textContent);
  save.hidden = false;
  save.dataset.word = target.textContent;
  save.disabled = saved;
  save.textContent = t(saved ? 'wordSaved' : 'wordAdd');
  save.setAttribute('aria-label', t(saved ? 'wordSavedNamed' : 'wordAddNamed', target.textContent));
}

export const actions = {
  gloss: (app, target) => showGloss(target, app),
  'reading-rate'(app, target) {
    const reading = app.ctx.readings.get(app.route.key);
    const index = Number(target.dataset.checkIndex);
    const item = reading?.checks[index];
    if (!item) return;
    app.store.update(state => {
      const checked = state.readingChecks[reading.id] ||= [];
      if (!checked.includes(index)) checked.push(index);
      rememberMistake(state, app.day(), {
        source: 'reading', topic: reading.id, id: String(index), level: 'B1', title: reading.title,
        prompt: item.prompt, answer: item.answer, self: true, href: `readings/${reading.id}`
      }, target.dataset.right === 'true');
    });
    for (const control of target.parentElement.querySelectorAll('button')) control.disabled = true;
    target.closest('details').querySelector('summary').focus();
  }
};

export function onKey(app, event) {
  const word = event.target.closest('.gloss-word');
  if (!word || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  const words = [...word.closest('p').querySelectorAll('.gloss-word')];
  const next = words[words.indexOf(word) + (event.key === 'ArrowRight' ? 1 : -1)];
  if (next) {
    event.preventDefault();
    showGloss(next);
    next.focus();
  }
}
