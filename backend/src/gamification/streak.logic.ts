import { PROVISIONAL_STREAK_RECORD_MIN, STREAK_HISTORY_MAX } from './gamification.config';

/** One run of a streak, stored in Streak.history (JSON). The current run is the last entry with open=true. */
export interface StreakRun {
  start: string;
  end: string;
  length: number;
  open?: boolean;
  recordAnnounced?: boolean;
}

export interface StreakState {
  current: number;
  longest: number;
  lastPeriodKey: string | null;
  history: StreakRun[];
}

export interface StreakChange {
  state: StreakState;
  /** false when the period was already counted (idempotent replay) */
  changed: boolean;
  /** length of the previous run that this registration found broken (0 = none) */
  lostLength: number;
  /** true when this registration set a new record worth announcing (once per run) */
  recordSet: boolean;
}

export function parseHistory(raw: unknown): StreakRun[] {
  return Array.isArray(raw) ? (raw.filter((r) => r && typeof r === 'object') as StreakRun[]) : [];
}

function closeOpenRun(history: StreakRun[]): StreakRun[] {
  return history.map((r) => (r.open ? { ...r, open: false } : r));
}

/**
 * Count period `key` into the streak. `continues` = the previous required period was counted
 * (caller decides, taking rest days / neutral days / goal frequency into account).
 */
export function registerPeriod(prev: StreakState, key: string, continues: boolean): StreakChange {
  if (prev.lastPeriodKey && key <= prev.lastPeriodKey) {
    return { state: prev, changed: false, lostLength: 0, recordSet: false };
  }
  let history = [...prev.history];
  let current: number;
  let lostLength = 0;
  if (prev.current > 0 && continues) {
    current = prev.current + 1;
    const idx = history.findIndex((r) => r.open);
    if (idx >= 0) history[idx] = { ...history[idx], end: key, length: current };
    else history.push({ start: key, end: key, length: current, open: true });
  } else {
    lostLength = prev.current > 0 ? prev.current : 0;
    history = closeOpenRun(history);
    current = 1;
    history.push({ start: key, end: key, length: 1, open: true });
  }
  const longest = Math.max(prev.longest, current);
  let recordSet = false;
  const openIdx = history.findIndex((r) => r.open);
  if (current > prev.longest && current >= PROVISIONAL_STREAK_RECORD_MIN && openIdx >= 0 && !history[openIdx].recordAnnounced) {
    recordSet = true;
    history[openIdx] = { ...history[openIdx], recordAnnounced: true };
  }
  if (history.length > STREAK_HISTORY_MAX) history = history.slice(-STREAK_HISTORY_MAX);
  return { state: { current, longest, lastPeriodKey: key, history }, changed: true, lostLength, recordSet };
}

/** Break the current run (detected by the daily close). Returns lost length 0 when nothing to break. */
export function breakStreak(prev: StreakState): { state: StreakState; lostLength: number } {
  if (prev.current <= 0) return { state: prev, lostLength: 0 };
  return {
    state: { ...prev, current: 0, history: closeOpenRun(prev.history) },
    lostLength: prev.current,
  };
}
