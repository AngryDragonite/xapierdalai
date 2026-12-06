import { addDays, localParts, localToUtc } from './local-time';
import { allowedMinutes, deriveTriggers, inRange, isAllowedMinute, nextAllowedMinute, pickTrigger, planSlots, remainingBudget } from './planner';

const win = { windowStart: 9 * 60, windowEnd: 21 * 60, quietHours: [{ startMinute: 12 * 60, endMinute: 14 * 60 }] };
const seq = (vals: number[]) => {
  let i = 0;
  return () => vals[i++ % vals.length];
};

describe('planner (pure)', () => {
  it('inRange handles ranges wrapping midnight', () => {
    expect(inRange(23 * 60, { startMinute: 22 * 60, endMinute: 7 * 60 })).toBe(true);
    expect(inRange(6 * 60, { startMinute: 22 * 60, endMinute: 7 * 60 })).toBe(true);
    expect(inRange(12 * 60, { startMinute: 22 * 60, endMinute: 7 * 60 })).toBe(false);
  });

  it('plans exactly the remaining budget inside the window and outside quiet hours', () => {
    for (const r of [0, 0.5, 0.999]) {
      const slots = planSlots(win, remainingBudget(5, 0), -1, () => r);
      expect(slots).toHaveLength(5);
      for (const m of slots) {
        expect(m).toBeGreaterThanOrEqual(9 * 60);
        expect(m).toBeLessThan(21 * 60);
        expect(m >= 12 * 60 && m < 14 * 60).toBe(false);
      }
      expect([...slots].sort((a, b) => a - b)).toEqual(slots);
    }
  });

  it('spreads slots (jitter) across the window and varies by randomness', () => {
    const a = planSlots(win, 5, -1, () => 0);
    const b = planSlots(win, 5, -1, () => 0.9);
    expect(a).not.toEqual(b);
    expect(a[4] - a[0]).toBeGreaterThan(6 * 60);
  });

  it('respects used budget and current time', () => {
    expect(remainingBudget(5, 3)).toBe(2);
    expect(remainingBudget(5, 7)).toBe(0);
    expect(planSlots(win, 0, -1)).toEqual([]);
    const later = planSlots(win, 2, 18 * 60, seq([0.3, 0.7]));
    expect(later.every((m) => m > 18 * 60 && m < 21 * 60)).toBe(true);
    expect(planSlots(win, 3, 21 * 60)).toEqual([]);
  });

  it('never plans more slots than allowed minutes', () => {
    const tiny = { windowStart: 600, windowEnd: 603, quietHours: [] };
    expect(planSlots(tiny, 5, -1)).toHaveLength(3);
    expect(allowedMinutes(tiny)).toEqual([600, 601, 602]);
  });

  it('nextAllowedMinute defers out of quiet hours / before window', () => {
    expect(nextAllowedMinute(win, 12 * 60 + 30)).toBe(14 * 60);
    expect(nextAllowedMinute(win, 7 * 60)).toBe(9 * 60);
    expect(nextAllowedMinute(win, 22 * 60)).toBeNull();
    expect(isAllowedMinute(10 * 60, win)).toBe(true);
  });

  it('pickTrigger: highest priority, deduped per day, suppressed goal triggers on rest days', () => {
    expect(pickTrigger(['NO_PROGRESS', 'LIMIT_EXCEEDED', 'DEADLINE_SOON'], new Set(), false)).toBe('LIMIT_EXCEEDED');
    expect(pickTrigger(['NO_PROGRESS', 'LIMIT_EXCEEDED'], new Set(['LIMIT_EXCEEDED']), false)).toBe('NO_PROGRESS');
    expect(pickTrigger(['NO_PROGRESS', 'DEADLINE_SOON'], new Set(), true)).toBe('RANDOM_REMINDER');
    expect(pickTrigger([], new Set(), false)).toBe('RANDOM_REMINDER');
  });

  it('deriveTriggers respects rest days', () => {
    const f = { isRestDay: false, activeGoalsCount: 2, progressEntriesToday: 0, globalStreak: 3, exceededLimits: [], goals: [{ deadlineInDays: 1, progressPercent: 10 }] };
    expect(deriveTriggers(f, 19 * 60).sort()).toEqual(['DEADLINE_SOON', 'NO_PROGRESS', 'STREAK_AT_RISK']);
    expect(deriveTriggers({ ...f, isRestDay: true }, 19 * 60)).toEqual([]);
    expect(deriveTriggers({ ...f, exceededLimits: [{}], isRestDay: true }, 10 * 60)).toEqual(['LIMIT_EXCEEDED']);
  });
});

describe('local-time', () => {
  it('converts local ↔ UTC incl. DST', () => {
    const d = localToUtc('2026-07-01', 9 * 60, 'Europe/Warsaw');
    expect(d.toISOString()).toBe('2026-07-01T07:00:00.000Z');
    const w = localToUtc('2026-12-04', 9 * 60, 'Europe/Warsaw');
    expect(w.toISOString()).toBe('2026-12-04T08:00:00.000Z');
    expect(localParts(w, 'Europe/Warsaw')).toEqual({ dayKey: '2026-12-04', minuteOfDay: 540, weekday: 5 });
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});
