// The progress is downloaded as a backup file on the first visit of each day.
// The day of the last download is kept outside the learner state, so it is not
// copied by a restore.
export const AUTO_BACKUP_KEY = 'gi-auto-backup';

// The settings and the day of the first visit do not count as progress.
const progressOf = state => JSON.stringify({ ...state, settings: null, createdAt: null });

export function backupDue(state, fresh, lastDay, day) {
  return state.settings.autoBackup && lastDay !== day && progressOf(state) !== progressOf(fresh);
}
