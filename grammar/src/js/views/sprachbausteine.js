import { dictionaries, t, num, getLang } from '../i18n/index.js';
import { lessonTitle } from '../content.js';
import { esc, de, prose, link, button, crumbs } from '../components/html.js';
import { dropGap, wordChips, mountDragDrop, focusAfterPlacing } from '../components/dragdrop.js';
import { levelSoonCard } from '../components/widgets.js';
import { currentLevel, levelHasContent } from '../engine/areas.js';
import { eachLanguage, rememberMistake } from '../engine/mistakes.js';
import { listingStatus } from '../components/listing.js';

export const title = (app, route) => app.ctx.sprachbausteine.get(route.key)?.title[getLang()] ?? t('sprachTitle');

function attempt(set, state) {
  return state.sprach[set.id] || { answers: set.gaps.map(() => ''), finished: false };
}

const gapNumber = (set, index) => (set.bank ? 31 : 21) + index;

export function render(app, route) {
  const { ctx, state } = app;
  const lang = getLang();
  const set = ctx.sprachbausteine.get(route.key);
  if (!set) {
    const heading = `${crumbs([['practice', t('practice')], [null, prose(t('sprachTitle'))]])}
      <section class="simple-banner practice-head"><h1>${prose(t('sprachTitle'))}</h1><p>${prose(t('sprachIntro'))}</p></section>`;
    if (!levelHasContent(currentLevel(state))) return heading + levelSoonCard();
    if (currentLevel(state) === 'B2') return `${heading}<div class="study-grid">${[...ctx.modelTests.values()].filter(model => model.level === 'B2' && !model.archive).flatMap(model =>
      model.sections.filter(section => section.id.startsWith('sprache-') && !section.placeholder && !section.scanOnly).map(section => `<article class="panel study-tile">
        <h2>${t('examPartTitle')[section.part ?? section.id]}</h2><p>${esc(model.title[lang])}</p>
        ${link(`model-exams/${model.id}/${section.id}`, t('sprachStart'))}</article>`)).join('')}</div>`;
    return `${heading}
      <div class="study-grid" data-listing>${[...ctx.sprachbausteine.values()].map(item => {
        const saved = attempt(item, state);
        const status = saved.finished ? 'done' : saved.answers.some(Boolean) ? 'started' : 'new';
        const action = t({ done: 'showResult', started: 'resumeRun', new: 'sprachStart' }[status]);
        return `<article class="panel study-tile"><span class="study-meta">${t(item.bank ? 'sprachPart2' : 'sprachPart1')} · ${t('difficulty')[item.difficulty]}</span>
          <h2>${prose(item.title[lang])}</h2><p>${prose(item.summary[lang])}</p>${listingStatus(status)}${link(`sprachbausteine/${item.id}`, action)}</article>`;
      }).join('')}</div>`;
  }
  const { answers, finished } = attempt(set, state);
  const correct = set.gaps.filter((gap, index) => gap.answer === answers[index]).length;
  const bank = !set.bank ? '' : finished
    ? `<div class="sprach-bank"><h2>${t('wordBank')}</h2><ul lang="de" dir="ltr">${set.bank.map((word, i) => `<li><small aria-hidden="true">${String.fromCharCode(97 + i)}</small> ${esc(word)}</li>`).join('')}</ul></div>`
    : wordChips(set.bank.map(word => [word, word, answers.includes(word)]), t('wordBank'));
  return `${crumbs([['practice', t('practice')], ['sprachbausteine', prose(t('sprachTitle'))], [null, prose(set.title[lang])]])}
    <section class="simple-banner practice-head"><span class="study-meta">${t(set.bank ? 'sprachPart2' : 'sprachPart1')} · ${t('difficulty')[set.difficulty]}</span>
      <h1>${prose(set.title[lang])}</h1><p>${t(set.bank ? 'sprachBankHelp' : 'sprachChoiceHelp')}</p></section>
    <section class="panel study-page">
      ${finished ? `<h2 id="sprach-result" tabindex="-1">${t('sprachScore', num(correct), num(set.gaps.length))}</h2>` : ''}
      <div class="${set.bank && !finished ? 'drag-layout' : ''}">${bank}
      <div class="sprach-text" lang="de" dir="ltr">${set.paragraphs.map(paragraph => `<p>${paragraph.split(/(\{\d+\})/g).map((part, position, parts) => {
        if (!/^\{\d+\}$/.test(part)) return esc(part);
        const i = Number(part.slice(1, -1)) - 1;
        const gap = set.gaps[i];
        const number = gapNumber(set, i);
        if (finished) {
          const before = parts[position - 1].trimEnd();
          const startsSentence = !before || /[.!?]$/.test(before);
          const word = startsSentence ? gap.answer[0].toLocaleUpperCase('de') + gap.answer.slice(1) : gap.answer;
          return `<a href="#sprach-feedback-${number}" data-action="gap-feedback" data-gap="${number}" class="sprach-solution ${answers[i] === gap.answer ? 'good' : 'bad'}"><small aria-hidden="true">${number}</small> ${esc(word)}</a>`;
        }
        if (set.bank) return dropGap({ key: String(i), number, value: answers[i], label: answers[i] });
        const options = gap.options.map((word, j) => `<option value="${esc(word)}" ${word === answers[i] ? 'selected' : ''}>${String.fromCharCode(97 + j)} · ${esc(word)}</option>`).join('');
        return `<label class="sprach-gap"><span aria-hidden="true">${number}</span><select data-sprach-gap="${i}" aria-label="${esc(t('blank', num(number)))}" required><option value="">—</option>${options}</select></label>`;
      }).join('')}</p>`).join('')}</div></div>
      <div class="actions study-actions">${finished ? button('sprach-reset', t('newRun'), 'primary') : button('sprach-check', t('check'), 'primary')}</div>
      <p id="sprach-status" class="study-status" role="status"></p>
    </section>
    ${finished ? `<section class="panel study-page study-followup"><h2>${t('answersTitle')}</h2>${set.gaps.map((gap, i) => `<section class="sprach-feedback" id="sprach-feedback-${gapNumber(set, i)}" tabindex="-1">
      <h3>${num(gapNumber(set, i))} · ${de(gap.answer)}</h3>
      <p class="${answers[i] === gap.answer ? 'sprach-good' : 'sprach-bad'}">${answers[i] === gap.answer ? t('correct') : `${t('yourAnswer')} · ${de(answers[i])}`}</p>
      <p>${prose(gap.explain[lang])}</p>${gap.lesson ? `<a href="#lesson/${gap.lesson}" target="_blank" rel="noopener">${prose(lessonTitle(ctx.lessons.get(gap.lesson), lang))} ↗<span class="sr-only"> · ${t('examOpenLesson')}</span></a>` : ''}
    </section>`).join('')}</section>` : ''}`;
}

export const actions = {
  'sprach-check'(app) {
    const set = app.ctx.sprachbausteine.get(app.route.key);
    const { answers, finished } = attempt(set, app.state);
    if (finished) return;
    const empty = answers.findIndex(answer => !answer);
    if (empty >= 0) {
      const incomplete = document.querySelector(`[data-sprach-gap="${empty}"], [data-drop-gap="${empty}"]`);
      incomplete?.focus();
      incomplete?.reportValidity?.();
      const status = document.querySelector('#sprach-status');
      if (status) status.textContent = t('sprachIncomplete');
      return;
    }
    app.store.update(state => {
      state.sprach[set.id].finished = true;
      set.gaps.forEach((gap, i) => {
        const lesson = app.ctx.lessons.get(gap.lesson);
        const marker = `{${i + 1}}`;
        const paragraph = set.paragraphs.find(line => line.includes(marker)) ?? marker;
        const at = paragraph.indexOf(marker);
        const parts = [paragraph.slice(0, at), paragraph.slice(at + marker.length)]
          .map(part => part.replace(/\{(\d+)\}/g, (_, number) => set.gaps[Number(number) - 1].answer));
        rememberMistake(state, app.day(), {
          source: 'sprach', topic: lesson?.id ?? (set.bank ? 'part2' : 'part1'), id: `${set.id}-${i}`, level: 'B1',
          title: lesson ? eachLanguage(lang => lessonTitle(lesson, lang)) : eachLanguage(lang => dictionaries[lang][set.bank ? 'sprachPart2' : 'sprachPart1']),
          prompt: parts.join('…'), answer: gap.answer, actual: answers[i], explain: gap.explain,
          choices: set.bank ? undefined : gap.options, parts: set.bank ? parts : undefined,
          solutions: set.bank ? [[gap.answer]] : undefined, href: `sprachbausteine/${set.id}`
        }, answers[i] === gap.answer);
      });
    });
    app.rerender({ keepScroll: false });
    document.querySelector('#sprach-result')?.focus();
  },
  'sprach-reset'(app) {
    app.store.update(state => { delete state.sprach[app.route.key]; });
    app.rerender();
    document.querySelector('[data-sprach-gap], [data-drop-gap]')?.focus();
  },
  'gap-feedback'(app, target) {
    document.getElementById(`sprach-feedback-${target.dataset.gap}`)?.focus();
  }
};

export function onChange(app, event) {
  const select = event.target;
  if (!select.matches('[data-sprach-gap]')) return;
  const set = app.ctx.sprachbausteine.get(app.route.key);
  app.store.update(state => {
    const current = state.sprach[set.id] ||= attempt(set, state);
    current.answers[Number(select.dataset.sprachGap)] = select.value;
  });
  const status = document.querySelector('#sprach-status');
  if (status) status.textContent = '';
}

// Part 2: drag words into the gaps.
export function mount(app, root, route) {
  const set = app.ctx.sprachbausteine.get(route.key);
  if (!set?.bank || attempt(set, app.state).finished) return null;
  const write = (key, value, keyboard) => {
    app.store.update(state => {
      const current = state.sprach[set.id] ||= attempt(set, state);
      current.answers = current.answers.map(answer => (value && answer === value ? '' : answer));
      current.answers[Number(key)] = value;
    });
    const status = document.querySelector('#sprach-status');
    if (status) status.textContent = '';
    app.rerender();
    if (keyboard) focusAfterPlacing(document.querySelector('#content'), key);
  };
  return mountDragDrop(root, { place: write, clear: (key, keyboard) => write(key, '', keyboard) });
}
