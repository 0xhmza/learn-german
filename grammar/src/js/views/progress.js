// Progress: rank, totals, activity calendar and badges.
import { t, num, getLang } from '../i18n/index.js';
import { overall, pendingErrors } from '../engine/progress.js';
import { courseFilter } from '../content.js';
import { currentLevel } from '../engine/areas.js';
import { levelFor, displayStreak } from '../engine/gamification.js';
import { icons, flame, bolt } from '../components/icons.js';
import { addDays, diffDays } from '../dates.js';
import { esc, link, button, formatDay, meter } from '../components/html.js';
import { downloadBackup } from './settings.js';

export const title = () => t('navProfile');

function calendar(state, day) {
  // 12 full weeks ending with the current week; weeks start on Monday.
  const [y, m, d] = day.split('-').map(Number);
  const weekday = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  const start = addDays(day, -weekday - 7 * 11);
  const level = xp => (xp <= 0 ? 0 : xp < 15 ? 1 : xp < 30 ? 2 : xp < 60 ? 3 : 4);
  const days = Array.from({ length: 84 }, (_, i) => {
    const date = addDays(start, i);
    return { date, xp: state.xp.byDay[date] || 0, future: diffDays(day, date) > 0 };
  });
  const active = days.filter(entry => !entry.future && entry.xp > 0).reverse();
  const earnedXp = active.reduce((sum, entry) => sum + entry.xp, 0);
  const cells = days.map(({ date, future, xp }) => future ? '<span class="cal-cell future"></span>'
    : `<span class="cal-cell l${level(xp)}${date === day ? ' today' : ''}" title="${esc(t('calendarDay', formatDay(date), num(xp)))}"></span>`).join('');
  return `<section class="panel activity-panel" aria-labelledby="activity-title">
    <div class="activity-header">
      <div><h2 id="activity-title">${t('calendar')}</h2><p>${t('activityDates', formatDay(start, 'short'), formatDay(day, 'short'))}</p></div>
      <dl class="activity-stats">
        <div><dt>${t('activityDays')}</dt><dd>${num(active.length)}</dd></div>
        <div><dt lang="en">XP</dt><dd>${num(earnedXp)}</dd></div>
      </dl>
    </div>
    <div class="activity-plot" aria-hidden="true">
      <div class="calendar">${cells}</div>
      <div class="cal-legend"><span>${t('less')}</span>${[0, 1, 2, 3, 4].map(n => `<span class="cal-cell l${n}"></span>`).join('')}<span>${t('more')}</span></div>
    </div>
    ${active.length ? `<details class="activity-history"><summary>${t('activityHistory')}</summary><ul>${active.map(({ date, xp }) =>
      `<li><time datetime="${date}">${esc(formatDay(date))}</time><bdi>${t('totalXp', num(xp))}</bdi></li>`).join('')}</ul></details>`
      : `<p class="activity-empty">${t('activityEmpty')}</p>`}
  </section>`;
}

export function render(app) {
  const { ctx, state, store } = app;
  const lang = getLang();
  const day = app.day();
  const stats = overall(ctx, state, currentLevel(state));
  const mistakes = pendingErrors(ctx, state, courseFilter(state)).length;
  const level = levelFor(state.xp.total);
  const earnedCount = ctx.badges.filter(badge => state.badges[badge.id]).length;
  const badges = [...ctx.badges].sort((a, b) => (state.badges[b.id] || '').localeCompare(state.badges[a.id] || '')).map(badge => {
    const earned = state.badges[badge.id];
    return `<li class="badge ${earned ? 'earned' : 'locked'}"><span class="badge-icon" aria-hidden="true">${badge.emoji}</span>
      <span><strong>${esc(badge.name[lang])}</strong><small>${esc(badge.text[lang])}</small><em>${earned ? t('badgeEarned', formatDay(earned)) : t('badgeLocked')}</em></span></li>`;
  }).join('');
  const streak = displayStreak(state, day);
  const tiles = [
    ['streak', flame, num(streak), t('streakTitle')],
    ['xp', bolt, num(state.xp.total), t('totalXp', '').trim()],
    ['lessons', icons.learn, t('of', num(stats.learned), num(stats.lessons)), t('lessonsDone')],
    ['stars', icons.sparkle, t('of', num(stats.stars), num(stats.maxStars)), t('starsTotal')],
    ['islands', icons.trophy, t('of', num(stats.conquered), num(stats.islands)), t('islandsConquered')],
    ['answers', icons.check, t('of', num(stats.correct), num(stats.questions)), t('rightAnswers')]
  ].map(([kind, icon, value, label]) => `<div class="stat-tile ${kind}"><span class="stat-icon" aria-hidden="true">${icon}</span>
    <span><strong>${value}</strong><small>${label}</small></span></div>`).join('');
  return `
    <section class="profile-head">
      <span class="profile-avatar" aria-hidden="true">${num(level.level)}</span>
      <div class="profile-copy">
        <small>${t('profileTitle')} · ${t('rank')}</small>
        <h1>${esc(level.rank[lang])}</h1>
        <p>${t('totalXp', num(state.xp.total))} · ${t('streakBest', num(state.streak.best))}</p>
        ${meter(Math.round(level.progress * 100), 100, t('rankProgress'))}
        <p class="widget-note">${level.to === null ? t('maxRank') : t('toNextRank', num(level.to - state.xp.total))}</p>
      </div>
      <div class="profile-actions">${button('backup', t('backup'))}${link('settings', t('settings'), 'quiet')}</div>
    </section>
    <p class="muted profile-note">${store.available ? t('localBackup') : t('progressNoStore')}</p>
    <section class="home-section"><div class="section-row"><h2>${t('completedMilestones')}</h2>
      ${mistakes ? button('run', t('reviewMistakes'), 'secondary', `data-key="${currentLevel(state) === 'B2' ? 'b2-' : ''}mistakes"`) : ''}</div>
      <div class="stat-tiles" data-listing>${tiles}</div>
      <p class="muted section-note">${t('milestoneInfo')}</p></section>
    ${calendar(state, day)}
    <section class="panel">
      <div class="section-row"><h2>${t('badges')}</h2><span class="badge-total">${t('badgesEarnedOf', num(earnedCount), num(ctx.badges.length))}</span></div>
      <ul class="badges" data-listing>${badges}</ul>
    </section>`;
}

export const actions = {
  backup: app => downloadBackup(app)
};
