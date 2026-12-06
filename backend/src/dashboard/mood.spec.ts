import { deriveMood } from './mood';

const base = { localMinute: 10 * 60, planItems: 3, planPercent: 0, limitExceeded: false, isRestDay: false };

describe('deriveMood', () => {
  it('limit exceeded → FURIOUS (even if everything is done)', () => {
    expect(deriveMood({ ...base, limitExceeded: true, planPercent: 100 })).toBe('FURIOUS');
  });
  it('nothing done in the afternoon → DISAPPOINTED, in the morning → NEUTRAL', () => {
    expect(deriveMood({ ...base, localMinute: 15 * 60 })).toBe('DISAPPOINTED');
    expect(deriveMood(base)).toBe('NEUTRAL');
  });
  it('all done → GRUDGING_RESPECT (never sincere praise)', () => {
    expect(deriveMood({ ...base, planPercent: 100 })).toBe('GRUDGING_RESPECT');
  });
  it('rest day / empty plan → NEUTRAL', () => {
    expect(deriveMood({ ...base, isRestDay: true, localMinute: 20 * 60 })).toBe('NEUTRAL');
    expect(deriveMood({ ...base, planItems: 0, localMinute: 20 * 60 })).toBe('NEUTRAL');
  });
});
