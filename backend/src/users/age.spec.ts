import { currentAge, isMinorAge, effectiveRoastLevel } from './age';

describe('currentAge', () => {
  const declaredAt = new Date('2026-12-08T12:00:00Z');

  it('null when age was never declared', () => {
    expect(currentAge(null, null, new Date())).toBeNull();
    expect(isMinorAge(null)).toBe(false);
  });

  it('adds only full years since the declaration (lower bound)', () => {
    expect(currentAge(17, declaredAt, new Date('2026-12-08T12:00:00Z'))).toBe(
      17,
    );
    expect(currentAge(17, declaredAt, new Date('2027-12-08T11:59:59Z'))).toBe(
      17,
    );
    expect(currentAge(17, declaredAt, new Date('2027-12-08T12:00:00Z'))).toBe(
      18,
    );
    expect(currentAge(16, declaredAt, new Date('2029-01-01T00:00:00Z'))).toBe(
      18,
    );
  });

  it('minor below 18', () => {
    expect(isMinorAge(17)).toBe(true);
    expect(isMinorAge(18)).toBe(false);
  });

  it('minors get at most roast level 2', () => {
    expect(effectiveRoastLevel(5, true)).toBe(2);
    expect(effectiveRoastLevel(1, true)).toBe(1);
    expect(effectiveRoastLevel(5, false)).toBe(5);
  });
});
