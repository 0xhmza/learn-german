// Dashboard: progress in the learning areas
// for the current level, with the level picker and streak beside it.
import { t, num } from '../i18n/index.js';
import { currentLevel, levelHasContent, grammarProgress, writingProgress, testsProgress, vocabProgress } from '../engine/areas.js';
import { courseProgress as writingCourseProgress } from '../engine/writing.js';
import { chaptersFor } from '../engine/listening.js';
import { h } from '../i18n/listening.js';
import { profile } from '../engine/listening-trainer.js';
import { totals } from '../engine/flashcards.js';
import { streakCard, levelCard, progressCard } from '../components/widgets.js';
import { icons } from '../components/icons.js';
import { skillsRadar } from '../components/skills-radar.js';

export const title = () => t('tabHome');

// Hören: the estimated listening level from the Hörtraining dictations.
function listeningCard(ctx, state, day) {
  const level = currentLevel(state);
  const card = { area: 'listen', href: 'hoeren', icon: icons.listen, title: t('navListening') };
  if (level === 'B2') {
    const scenes = chaptersFor(ctx, level).flatMap(chapter => chapter.scenes);
    const done = scenes.filter(scene => state.listening?.runs[scene.id]?.submitted).length;
    return progressCard({ ...card, detail: h('scenes'), value: `${num(done)} / ${num(scenes.length)}`,
      percent: Math.round(done / Math.max(1, scenes.length) * 100) });
  }
  const info = profile(ctx, state.listenTrainer, level, day);
  const detail = !state.listenTrainer.placed && !info.dictations ? t('lisCardStart')
    : info.due ? t('lisCardDue', num(info.due)) : t('lisCardMinutes', num(info.minutes));
  return progressCard({ ...card, detail,
    ...(info.measured ? { value: info.level } : {}) });
}

// Karteikarten: cards due today, or how many are already sure.
function flashCard(ctx, state, day) {
  const sum = totals(ctx, state, day, currentLevel(state));
  if (!sum.total) return progressCard({ area: 'flash', href: 'karten', icon: icons.cards, title: t('navFlash'), detail: t('fcEmpty') });
  return progressCard({ area: 'flash', href: sum.due ? 'karten/heute' : 'karten', icon: icons.cards, title: t('navFlash'),
    detail: sum.learned ? t('fcDashDue', num(sum.due)) : t('fcDashStart'), value: num(sum.mastered) + ' / ' + num(sum.total), percent: Math.round(sum.mastered / Math.max(1, sum.total) * 100) });
}

export function render(app) {
  const { ctx, state } = app;
  const ready = levelHasContent(currentLevel(state));
  const courseProgress = (measure, label) => {
    if (!ready) return { detail: t('comingSoon') };
    const { done, total } = measure(ctx, state);
    const percent = Math.round(done / Math.max(1, total) * 100);
    return { detail: t(label, num(done), num(total)), value: `${num(percent)} %`, percent };
  };
  const cards = [
    progressCard({ area: 'grammar', href: 'grammatik', icon: icons.learn, title: t('courseGrammar'),
      ...courseProgress(grammarProgress, 'grammarDone') }),
    progressCard({ area: 'vocab', href: 'vokabeln', icon: icons.vocab, title: t('navVocab'),
      detail: t('wordsSaved'), value: num(vocabProgress(state).words) }),
    listeningCard(ctx, state, app.day()),
    flashCard(ctx, state, app.day()),
    progressCard({ area: 'writing', href: 'schreiben', icon: icons.writing, title: t('navWriting'),
      ...courseProgress(ctx.writingCourse && currentLevel(state) === 'B1' ? () => writingCourseProgress(ctx.writingCourse, state) : writingProgress, 'writingDone') }),
    progressCard({ area: 'tests', href: 'model-exams', icon: icons.exam, title: t('areaTests'),
      ...courseProgress(testsProgress, 'testsDone') })
  ];
  return `<div class="dash">
    ${levelCard(state)}
    <section class="dash-main" aria-labelledby="dash-title">
      <h1 id="dash-title">${t('tabHome')}</h1>
      <div class="progress-cards" data-listing>${cards.join('')}</div>
      ${ready ? skillsRadar(ctx, state) : ''}
    </section>
    ${streakCard(state, app.day())}
  </div>`;
}
