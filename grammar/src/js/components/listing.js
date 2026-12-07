import { t } from '../i18n/index.js';
import { safeGet, safeSet } from '../state.js';
import { icons } from './icons.js';
import { esc } from './html.js';

const KEY = 'gi-listing-view';
const labels = { new: 'listingNew', started: 'listingStarted', done: 'topicDone' };

export const statusLabel = status => t(labels[status]);

export function listingStatus(status) {
  return `<span class="listing-status ${status}">${status === 'done' ? icons.check : ''}${esc(statusLabel(status))}</span>`;
}

export function completionPercent(done, total) {
  return total ? Math.floor(100 * done / total) : 0;
}

// Keep the choice across learning pages without redrawing an open exercise.
export function bindListingView(root, storage) {
  const views = [['cards', 'listingCards', icons.dashboard], ['list', 'listingList', icons.list]];
  let preference = safeGet(storage, KEY) === 'list' ? 'list' : 'cards';
  let mode = preference;
  const hashParts = () => {
    const [path = '', search] = location.hash.slice(1).split('?');
    return [path || 'home', new URLSearchParams(search)];
  };
  const sync = () => {
    root.dataset.listingView = mode;
    for (const button of root.querySelectorAll('[data-listing-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.listingMode === mode));
    }
  };
  root.addEventListener('click', event => {
    const button = event.target.closest('button[data-listing-mode]');
    if (!button || mode === button.dataset.listingMode) return;
    mode = button.dataset.listingMode;
    preference = mode;
    safeSet(storage, KEY, preference);
    const [path, params] = hashParts();
    params.set('view', mode);
    history.replaceState(history.state, '', `#${path}?${params}`);
    sync();
  });
  return () => {
    const first = root.querySelector('[data-listing]');
    const slot = root.querySelector('[data-listing-controls]');
    if (!first && !slot) return;
    const explicit = hashParts()[1].get('view');
    mode = explicit === 'list' || explicit === 'cards' ? explicit : preference;
    const control = `<div class="listing-tools"><div class="seg listing-toggle" role="group" aria-label="${esc(t('listingView'))}">
      ${views.map(([name, label, icon]) => `<button type="button" data-listing-mode="${name}" aria-pressed="${name === mode}">${icon}${esc(t(label))}</button>`).join('')}
    </div></div>`;
    if (slot) slot.innerHTML = control;
    else {
      // Keep the switch reachable when the first collection is inside a disclosure.
      const before = first.closest('details') || first;
      before.insertAdjacentHTML('beforebegin', control);
    }
    sync();
  };
}
