import test from 'node:test';
import assert from 'node:assert/strict';
import { context, freshState } from './support/context.js';
import { backupDue } from '../src/js/engine/auto-backup.js';
import { addWord } from '../src/js/engine/words.js';

test('the backup is due once a day, only with progress and while switched on', () => {
  const ctx = context();
  const day = '2026-12-23';
  const fresh = freshState(ctx, day);
  const state = freshState(ctx, '2026-12-01');
  state.settings.level = 'B2';
  assert.equal(backupDue(state, fresh, null, day), false, 'nothing to save yet');
  addWord(state, 'Umzug', day);
  assert.equal(backupDue(state, fresh, null, day), true);
  assert.equal(backupDue(state, fresh, '2026-12-22', day), true);
  assert.equal(backupDue(state, fresh, day, day), false);
  state.settings.autoBackup = false;
  assert.equal(backupDue(state, fresh, null, day), false);
});
