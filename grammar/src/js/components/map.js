// The archipelago: ten islands on a sea route that ends at a treasure.
// The boat token sails between islands when the learner moves on.
import { t, num, getLang } from '../i18n/index.js';
import { courseLevel, inFilter, islandName } from '../content.js';
import { islandProgress } from '../engine/progress.js';
import { recommendedLesson } from '../engine/study.js';
import { esc } from './html.js';

export const LAYOUTS = {
  wide: { width: 1200, height: 800, scale: 1, treasure: [940, 650] },
  tall: { width: 500, height: 1980, scale: 1, treasure: [168, 1925] }
};
export const WIDE_MIN = 720;
const DOCK = 62;
const mapCourse = (ctx, state) => ({ ...ctx, islands: ctx.islands.filter(island =>
  inFilter(ctx.islandLessons(island.id)[0], state.settings.level || 'B1')) });

export function routePoints(ctx, layout, rtl = getLang() === 'ar') {
  const { scale, width, treasure } = LAYOUTS[layout];
  const points = [...ctx.islands.map(island => [island.pos[layout][0], island.pos[layout][1] + DOCK * scale]), treasure];
  return rtl ? points.map(([x, y]) => [width - x, y]) : points;
}

const r1 = value => Math.round(value * 10) / 10;

// Catmull-Rom through the dock points, one cubic Bézier per hop.
export function routeSegments(points) {
  return points.slice(0, -1).map((p1, i) => {
    const p0 = points[i - 1] || p1;
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    return `M${r1(p1[0])} ${r1(p1[1])}C${r1(c1[0])} ${r1(c1[1])} ${r1(c2[0])} ${r1(c2[1])} ${r1(p2[0])} ${r1(p2[1])}`;
  });
}

// Position of the token: the island of the given lesson, or the treasure.
export function stopIndex(ctx, lessonId) {
  const lesson = ctx.lessons.get(lessonId);
  if (!lesson) return ctx.islands.length;
  return ctx.islands.findIndex(island => island.id === lesson.island);
}

function waves(layout) {
  const { width, height } = LAYOUTS[layout];
  let seed = layout === 'wide' ? 11 : 29;
  const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  return Array.from({ length: layout === 'wide' ? 14 : 18 }, () => {
    const x = r1(40 + rand() * (width - 80));
    const y = r1(30 + rand() * (height - 60));
    return `<path class="wave" d="M${x} ${y}q7 -6 14 0t14 0t14 0"/>`;
  }).join('');
}

const SHORE = 'M-100 19C-106-14-80-51-42-58C-9-67 24-68 58-53C88-42 108-13 101 15C95 46 66 64 27 66C-27 69-91 59-100 19Z';

function islandArt(island) {
  return `<path class="isle-water" d="${SHORE}"/>
    <g class="isle-art" aria-hidden="true" style="--isle-tint:var(--t-${island.palette})">
      <path class="isle-ripple" d="M-88 33q10 14 29 19m103 4q24-2 39-17"/>
      <path class="isle-beach" d="M-84 9C-89-18-67-42-35-47C-2-53 23-57 51-43C77-33 88-12 84 11C81 36 52 48 23 49C-21 54-75 43-84 9Z"/>
      <path class="isle-land" d="M-76 3C-78-21-55-40-27-42C-2-44 23-50 48-37C70-27 79-8 74 11C68 29 47 32 25 32C-6 30-20 41-43 32C-62 27-72 22-76 3Z"/>
      <path class="isle-sand-detail" d="M-65 28h4m53 17h3m67-17h4"/>
      <g transform="scale(${island.order % 2 ? 1 : -1} 1)">
        <path class="isle-stem" d="M-52 7q4-14 0-23m0 12q3-8 10-9"/>
        <path class="isle-leaf" d="M-53-10q-12-3-10-10q11-2 10 10Zm1-4q-5-12 3-15q7 8-3 15Zm4 9q1-10 12-10q2 8-12 10Z"/>
        <ellipse class="isle-pebble" cx="55" cy="18" rx="8" ry="5"/>
        <ellipse class="isle-pebble" cx="66" cy="23" rx="4" ry="3"/>
        <path class="isle-bloom" d="M34-24h10m-5-5v10"/>
        <circle class="isle-bloom-center" cx="39" cy="-24" r="2.5"/>
      </g>
      <circle class="isle-emblem" cy="-5" r="26"/>
      <text class="isle-emoji" y="-4" text-anchor="middle" dominant-baseline="central">${island.emoji}</text>
    </g>`;
}

export function renderMap({ ctx, state }, layout) {
  ctx = mapCourse(ctx, state);
  const lang = getLang();
  const { width, height, scale } = LAYOUTS[layout];
  const points = routePoints(ctx, layout);
  const treasure = points.at(-1);
  const segments = routeSegments(points);
  const target = recommendedLesson(ctx, state);
  const allConquered = ctx.islands.every(island => state.islands[island.id]?.conquered);
  const tokenAt = points[stopIndex(ctx, target?.id)];

  const route = segments.map((d, i) => `<path class="route-seg" d="${d}"/>`).join('');
  const sailed = segments.map((d, i) => (state.islands[ctx.islands[i]?.id]?.conquered ? `<path class="route-done" d="${d}"/>` : '')).join('');

  const islands = ctx.islands.map((island, i) => {
    const p = islandProgress(ctx, state, island.id);
    const [x, dockY] = points[i];
    const y = dockY - DOCK * scale;
    const stage = p.conquered ? 'conquered' : p.stars ? 'progress' : 'untouched';
    const share = p.maxStars ? p.stars / p.maxStars : 0;
    const circumference = 2 * Math.PI * 16;
    const name = islandName(island, lang);
    const labelWidth = Math.max(120, Math.round(name.length * (layout === 'tall' ? 10 : 8.6) + 32));
    return `<a href="#island/${island.id}" class="isle ${stage} ${target?.island === island.id ? 'next' : ''}" data-island="${island.id}"
        aria-label="${esc(t('islandAria', name, num(p.learnedAll), num(p.totalAll), Boolean(p.conquered)) + (target?.island === island.id ? ` · ${t('recommendedIsland')}` : ''))}">
      <g transform="translate(${x} ${y}) scale(${scale})">
        ${islandArt(island)}
        <g class="ring" transform="translate(${lang === 'ar' ? 72 : -72} -40)" aria-hidden="true">
          <circle class="ring-bg" r="19"/>
          <circle class="ring-track" r="16"/>
          ${share ? `<circle class="ring-arc" r="16" transform="rotate(-90)" stroke-dasharray="${r1(circumference * share)} ${r1(circumference)}"/>` : ''}
          <text class="ring-num" text-anchor="middle" dominant-baseline="central">${num(island.chapter ?? island.order)}</text>
        </g>
        ${p.conquered ? `<text class="flag" x="${lang === 'ar' ? -50 : 50}" y="-50" text-anchor="middle" dominant-baseline="central" aria-hidden="true">🚩</text>` : ''}
        <g class="plate" transform="translate(0 104)">
          <rect x="${-labelWidth / 2}" y="-24" width="${labelWidth}" height="48" rx="12"/>
          <text class="plate-name" y="-8" text-anchor="middle" dominant-baseline="central" ${lang === 'ar' ? 'direction="rtl"' : ''}>${esc(name)}</text>
          <text class="plate-sub" y="13" text-anchor="middle" dominant-baseline="central" direction="ltr">${num(p.learnedAll)}/${num(p.totalAll)} · ★ ${num(p.stars)}</text>
        </g>
      </g>
    </a>`;
  }).join('');

  return `<svg class="map-svg ${layout}" viewBox="0 0 ${width} ${height}" role="group" aria-label="${esc(t('mapTitle'))}">
    <rect class="sea" width="${width}" height="${height}" rx="24"/>
    <g aria-hidden="true">${waves(layout)}</g>
    <g class="route" aria-hidden="true">${route}${sailed}</g>
    ${islands}
    <g class="treasure ${allConquered ? 'open' : ''}" transform="translate(${treasure[0]} ${treasure[1]})" role="img" aria-label="${esc(t('treasureAria'))}">
      <circle r="32"/><text text-anchor="middle" dominant-baseline="central" aria-hidden="true">🏆</text>
    </g>
    <g class="token" transform="translate(${r1(tokenAt[0])} ${r1(tokenAt[1])})" aria-hidden="true">
      <circle r="23"/><text class="boat" text-anchor="middle" dominant-baseline="central">⛵</text>
    </g>
  </svg>`;
}

function fitPlates(svg) {
  for (const plate of svg.querySelectorAll('.plate')) {
    try {
      const textWidth = Math.max(...[...plate.querySelectorAll('text')].map(text => text.getBBox().width));
      const rect = plate.querySelector('rect');
      if (textWidth > 0) {
        const width = Math.max(120, textWidth + 30);
        rect.setAttribute('x', String(-width / 2));
        rect.setAttribute('width', String(width));
      }
    } catch { /* not rendered yet */ }
  }
}

const ease = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

function sail(svg, from, to, onDone) {
  const segments = [...svg.querySelectorAll('.route-seg')];
  const lengths = segments.map(path => path.getTotalLength());
  const offsets = lengths.reduce((list, length) => [...list, list[list.length - 1] + length], [0]);
  const token = svg.querySelector('.token');
  const boat = token.querySelector('.boat');
  const start = offsets[from];
  const end = offsets[to];
  const duration = Math.min(2400, 900 * Math.abs(to - from));
  const pointAt = distance => {
    let k = 0;
    while (k < segments.length - 1 && offsets[k + 1] < distance) k++;
    return segments[k].getPointAtLength(Math.max(0, Math.min(lengths[k], distance - offsets[k])));
  };
  let last = pointAt(start);
  const began = performance.now();
  const frame = time => {
    if (!token.isConnected) return;
    const progress = Math.min(1, (time - began) / duration);
    const point = pointAt(start + (end - start) * ease(progress));
    token.setAttribute('transform', `translate(${r1(point.x)} ${r1(point.y)})`);
    if (Math.abs(point.x - last.x) > 0.2) boat.setAttribute('transform', point.x > last.x ? 'scale(-1 1)' : '');
    last = point;
    if (progress < 1) requestAnimationFrame(frame);
    else onDone?.();
  };
  requestAnimationFrame(frame);
}

// Draws the map into the host, picks the layout from the host's width and
// plays the pending boat trip once.
export function mountMap(host, app) {
  const course = mapCourse(app.ctx, app.state);
  let layout = null;
  let trip = null;
  const { player } = app.state;
  if (player.animate) {
    const from = stopIndex(course, player.from);
    const to = stopIndex(course, recommendedLesson(app.ctx, app.state)?.id);
    if (from >= 0 && from !== to && !app.reduceMotion() &&
      courseLevel(app.ctx.lessons.get(player.from)?.level) === (app.state.settings.level || 'B1')) trip = [from, to];
    app.store.update(state => { state.player.animate = false; });
  }
  const draw = () => {
    const next = host.clientWidth >= WIDE_MIN ? 'wide' : 'tall';
    if (next === layout) return;
    layout = next;
    host.innerHTML = renderMap(app, layout);
    const svg = host.querySelector('svg');
    fitPlates(svg);
    document.fonts?.ready.then(() => { if (svg.isConnected) fitPlates(svg); });
    if (trip) {
      const [from, to] = trip;
      trip = null;
      const points = routePoints(course, layout);
      svg.querySelector('.token').setAttribute('transform', `translate(${points[from][0]} ${points[from][1]})`);
      sail(svg, from, to);
    }
  };
  draw();
  if (typeof ResizeObserver === 'undefined') return () => {};
  const observer = new ResizeObserver(draw);
  observer.observe(host);
  return () => observer.disconnect();
}
