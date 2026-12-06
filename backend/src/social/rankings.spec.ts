import { completionPercent, computeRanking, goalFractionInPeriod, improvementMetric, membershipOverlaps, screenTimeMetric } from './rankings';
import type { GoalForRanking, MemberMetric } from './rankings';
import { mondayOf, weekPeriod, zonedStartOfDay, localDateKey } from './time';

describe('computeRanking', () => {
  it('incomplete screen-time user with 0 minutes is NEVER ranked first', () => {
    const metrics: MemberMetric[] = [
      { userId: 'lazy', status: 'INCOMPLETE_DATA', value: 0 },
      { userId: 'a', status: 'OK', value: 120 },
      { userId: 'b', status: 'OK', value: 30 },
      { userId: 'private', status: 'NOT_SHARED', value: null },
    ];
    const r = computeRanking('SCREEN_TIME', metrics);
    expect(r[0]).toMatchObject({ userId: 'b', position: 1, status: 'RANKED' });
    expect(r[1]).toMatchObject({ userId: 'a', position: 2 });
    expect(r.find((e) => e.userId === 'lazy')).toEqual({ userId: 'lazy', position: null, score: null, status: 'INCOMPLETE_DATA' });
    expect(r.find((e) => e.userId === 'private')).toEqual({ userId: 'private', position: null, score: null, status: 'NOT_SHARED' });
  });

  it('everyone incomplete → nobody has position 1', () => {
    const r = computeRanking('SCREEN_TIME', [{ userId: 'x', status: 'INCOMPLETE_DATA', value: null }]);
    expect(r.every((e) => e.position === null)).toBe(true);
  });

  it('higher is better for XP, ties share position', () => {
    const r = computeRanking('XP', [
      { userId: 'a', status: 'OK', value: 50 },
      { userId: 'b', status: 'OK', value: 100 },
      { userId: 'c', status: 'OK', value: 50 },
    ]);
    expect(r.map((e) => [e.userId, e.position])).toEqual([
      ['b', 1],
      ['a', 2],
      ['c', 2],
    ]);
  });
});

describe('screenTimeMetric', () => {
  const days = ['2026-11-30', '2026-12-01'];
  const base = { userId: 'u', visibility: 'TOTALS_ONLY' as const, trackingConsent: true, evaluatedDays: days, distractionMsByDay: { '2026-11-30': 60_000, '2026-12-01': 120_000 } };
  it('complete → minutes', () => {
    expect(screenTimeMetric({ ...base, syncs: days.map((date) => ({ date, permissionGranted: true, complete: true })) })).toEqual({ userId: 'u', status: 'OK', value: 3 });
  });
  it('one missing day → INCOMPLETE_DATA', () => {
    expect(screenTimeMetric({ ...base, syncs: [{ date: days[0], permissionGranted: true, complete: true }] }).status).toBe('INCOMPLETE_DATA');
  });
  it('no permission → INCOMPLETE_DATA', () => {
    expect(screenTimeMetric({ ...base, syncs: days.map((date) => ({ date, permissionGranted: false, complete: true })) }).status).toBe('INCOMPLETE_DATA');
  });
  it('PRIVATE → NOT_SHARED', () => {
    expect(screenTimeMetric({ ...base, visibility: 'PRIVATE', syncs: [] }).status).toBe('NOT_SHARED');
  });
  it('tracking consent withdrawn → INCOMPLETE_DATA', () => {
    expect(screenTimeMetric({ ...base, trackingConsent: false, syncs: days.map((date) => ({ date, permissionGranted: true, complete: true })) }).status).toBe('INCOMPLETE_DATA');
  });
});

describe('membershipOverlaps (mid-week join/leave)', () => {
  const p = weekPeriod('2026-11-30', 'Europe/Warsaw');
  it('joined Wednesday → included', () => {
    expect(membershipOverlaps({ joinedAt: new Date('2026-12-02T10:00:00Z'), leftAt: null }, p.startInstant, p.endInstant)).toBe(true);
  });
  it('left Tuesday → included for that week', () => {
    expect(membershipOverlaps({ joinedAt: new Date('2026-11-01T10:00:00Z'), leftAt: new Date('2026-12-01T10:00:00Z') }, p.startInstant, p.endInstant)).toBe(true);
  });
  it('left before week → excluded', () => {
    expect(membershipOverlaps({ joinedAt: new Date('2026-11-01T10:00:00Z'), leftAt: new Date('2026-11-29T10:00:00Z') }, p.startInstant, p.endInstant)).toBe(false);
  });
  it('joined after week → excluded', () => {
    expect(membershipOverlaps({ joinedAt: new Date('2026-12-08T10:00:00Z'), leftAt: null }, p.startInstant, p.endInstant)).toBe(false);
  });
});

describe('goal completion uses plan valid in the period', () => {
  const p = weekPeriod('2026-11-30', 'Europe/Warsaw');
  const g = (over: Partial<GoalForRanking>): GoalForRanking => ({
    id: 'g',
    type: 'RECURRING',
    createdAt: new Date('2026-11-01T00:00:00Z'),
    deletedAt: null,
    completedAt: null,
    targetAtPeriod: null,
    cycles: [],
    checkpoints: [],
    valueUpToEnd: 0,
    ...over,
  });

  it('recurring: uses the frozen cycle target, not the current goal', () => {
    const goal = g({ cycles: [{ periodStart: '2026-11-30', periodEnd: '2026-12-06', target: 4, achieved: 2, completed: false, dataComplete: true }] });
    expect(goalFractionInPeriod(goal, p.startKey, p.endKey, p.endInstant)).toBe(0.5);
  });

  it('quantitative: target from the version valid at period end', () => {
    const goal = g({ type: 'QUANTITATIVE', targetAtPeriod: 300, valueUpToEnd: 150 });
    expect(goalFractionInPeriod(goal, p.startKey, p.endKey, p.endInstant)).toBe(0.5);
  });

  it('screen-time limit cycle with incomplete data is not judged', () => {
    const goal = g({ type: 'SCREEN_TIME_LIMIT', cycles: [{ periodStart: '2026-12-01', periodEnd: '2026-12-01', target: 30, achieved: 0, completed: false, dataComplete: false }] });
    expect(goalFractionInPeriod(goal, p.startKey, p.endKey, p.endInstant)).toBeNull();
  });

  it('goal completed before period / deleted before period does not count; no goals → null', () => {
    const old = g({ type: 'ONE_TIME', completedAt: new Date('2026-11-10T00:00:00Z') });
    expect(completionPercent([old], p.startKey, p.endKey, p.startInstant, p.endInstant)).toBeNull();
    const cp = g({ type: 'ONE_TIME', checkpoints: [{ weight: 1, completedAt: new Date('2026-12-01T00:00:00Z'), deletedAt: null }, { weight: 1, completedAt: null, deletedAt: null }] });
    expect(completionPercent([old, cp], p.startKey, p.endKey, p.startInstant, p.endInstant)).toBe(50);
  });

  it('improvement needs both weeks', () => {
    expect(improvementMetric('u', 60, null).status).toBe('INCOMPLETE_DATA');
    expect(improvementMetric('u', 60, 40)).toEqual({ userId: 'u', status: 'OK', value: 20 });
  });
});

describe('time helpers', () => {
  it('week boundaries in Warsaw (CET, UTC+1 in winter)', () => {
    expect(zonedStartOfDay('2026-11-30', 'Europe/Warsaw').toISOString()).toBe('2026-11-29T23:00:00.000Z');
    expect(mondayOf('2026-12-06')).toBe('2026-11-30');
    expect(mondayOf('2026-11-30')).toBe('2026-11-30');
    expect(localDateKey(new Date('2026-11-29T23:30:00Z'), 'Europe/Warsaw')).toBe('2026-11-30');
  });
  it('summer time offset', () => {
    expect(zonedStartOfDay('2026-07-06', 'Europe/Warsaw').toISOString()).toBe('2026-07-05T22:00:00.000Z');
  });
});
