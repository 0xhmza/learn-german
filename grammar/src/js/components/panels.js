// The panels the learner can hide: the main navigation and the index of an
// open exam. The choice stays in this browser; the script in index.html reads
// it before the first paint. Wide and small screens keep their own choice for
// the exam index, because it starts open on one and closed on the other.
import { t } from '../i18n/index.js';
import { safeGet, safeSet } from '../state.js';
import { icons } from './icons.js';

export const RAIL_KEY = 'gi-rail';
export const INDEX_KEYS = { wide: 'gi-exam-index', small: 'gi-exam-index-small' };
const SMALL = '(max-width: 1100px)';
const storage = (() => { try { return globalThis.localStorage; } catch { return null; } })();

export function bindRail(root, button) {
  const draw = () => {
    const hidden = root.dataset.rail === 'hidden';
    const label = t(hidden ? 'railShow' : 'railHide');
    button.setAttribute('aria-expanded', String(!hidden));
    button.setAttribute('aria-label', label);
    button.title = label;
  };
  button.addEventListener('click', () => {
    if (root.dataset.rail === 'hidden') delete root.dataset.rail;
    else root.dataset.rail = 'hidden';
    safeSet(storage, RAIL_KEY, root.dataset.rail ?? 'shown');
    draw();
  });
  return draw;
}

const indexOpen = () => {
  const small = matchMedia(SMALL).matches;
  const choice = document.documentElement.dataset[small ? 'indexSmall' : 'indexWide'] ?? safeGet(storage, INDEX_KEYS[small ? 'small' : 'wide']);
  return { small, open: small ? choice === 'open' : choice !== 'closed' };
};

export const examIndexButton = () => `<button type="button" class="btn secondary exam-index-toggle" data-action="exam-index" aria-controls="exam-index" aria-expanded="true">${icons.panel}<span>${t('examParts')}</span></button>`;

export function syncExamIndex(root) {
  const button = root.querySelector?.('.exam-index-toggle');
  if (button) button.setAttribute('aria-expanded', String(indexOpen().open));
}

export function toggleExamIndex() {
  const { small, open } = indexOpen();
  const choice = open ? 'closed' : 'open';
  document.documentElement.dataset[small ? 'indexSmall' : 'indexWide'] = choice;
  safeSet(storage, INDEX_KEYS[small ? 'small' : 'wide'], choice);
  syncExamIndex(document);
}

// The same button controls two layouts, so its state follows the width.
export function watchExamIndex() {
  matchMedia(SMALL).addEventListener?.('change', () => syncExamIndex(document));
}
