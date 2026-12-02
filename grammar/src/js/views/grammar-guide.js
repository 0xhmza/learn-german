import { getLang, t } from '../i18n/index.js';
import { crumbs, prose, germanLine } from '../components/html.js';

const text = (de, ar) => getLang() === 'ar' ? ar : de;
export const title = (app, route) => text(...app.ctx.examFeedback.guides[route.key].title);

export function render(app, route) {
  const guide = app.ctx.examFeedback.guides[route.key];
  return `<div class="training-page">${crumbs([['grammatik', t('courseGrammar')], [null, prose(title(app, route))]])}
    <section class="page-head"><h1>${prose(title(app, route))}</h1></section>
    ${guide.steps.map(([de, ar, example]) => `<section class="panel training-round grammar-guide-step">
      <p>${prose(text(de, ar))}</p><div class="example">${germanLine(example)}</div></section>`).join('')}
  </div>`;
}
