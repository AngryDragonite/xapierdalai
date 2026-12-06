import { computeProgress } from './progress-calc';
import { normalizePlan, validatePlan, isCyclic } from './goal-rules';

const plan = (p: object) => normalizePlan({ type: 'ONE_TIME', targetValue: null, unit: null, recurrencePeriod: null, timesPerPeriod: null, limitedPackages: [], restWeekdays: [], checkpointCount: 0, ...p } as never);

describe('goal rules', () => {
  it('per-type validation', () => {
    expect(validatePlan(plan({}))).toEqual([]);
    expect(validatePlan(plan({ type: 'RECURRING' }))).not.toEqual([]);
    expect(validatePlan(plan({ type: 'RECURRING', recurrencePeriod: 'WEEK', timesPerPeriod: 3 }))).toEqual([]);
    expect(validatePlan(plan({ type: 'QUANTITATIVE', targetValue: 300, unit: 'stron' }))).toEqual([]);
    expect(validatePlan(plan({ type: 'SCREEN_TIME_LIMIT', targetValue: 30, limitedPackages: ['com.instagram.android'] }))).toEqual([]);
    expect(validatePlan(plan({ type: 'ONE_TIME', limitedPackages: ['com.x.y'] }))).not.toEqual([]);
    expect(validatePlan(plan({ type: 'TIME_BASED', targetValue: 60, checkpointCount: 2 }))).not.toEqual([]);
    expect(validatePlan(plan({ restWeekdays: [0, 1, 2, 3, 4, 5, 6] }))).not.toEqual([]);
  });
  it('cyclic detection', () => {
    expect(isCyclic({ type: 'QUANTITATIVE', recurrencePeriod: null })).toBe(false);
    expect(isCyclic({ type: 'QUANTITATIVE', recurrencePeriod: 'WEEK' })).toBe(true);
    expect(isCyclic({ type: 'TIME_BASED', recurrencePeriod: null })).toBe(true);
  });
  it('progress computation', () => {
    const base = { status: 'ACTIVE' as const, targetValue: null, checkpoints: [], cycle: null, totalValue: 0 };
    expect(computeProgress({ ...base, type: 'ONE_TIME', cyclic: false, checkpoints: [{ completedAt: new Date() }, { completedAt: null }, { completedAt: null }, { completedAt: new Date() }] })).toBe(0.5);
    expect(computeProgress({ ...base, type: 'QUANTITATIVE', cyclic: false, targetValue: 300, totalValue: 75 })).toBe(0.25);
    expect(computeProgress({ ...base, type: 'RECURRING', cyclic: true, cycle: { target: 3, achieved: 1, completed: false } })).toBe(0.3333);
    expect(computeProgress({ ...base, type: 'SCREEN_TIME_LIMIT', cyclic: true, cycle: { target: 30, achieved: 45, completed: false } })).toBe(0);
    expect(computeProgress({ ...base, type: 'ONE_TIME', cyclic: false, status: 'COMPLETED' })).toBe(1);
  });
});
