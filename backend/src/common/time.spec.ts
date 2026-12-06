import { addDays, localDateKey, localDayLengthMs, localMinuteOfDay, periodBounds, previousPeriodBounds, startOfLocalDay, weekdayOf, isValidTimeZone } from './time';

describe('time helpers', () => {
  it('week starts on Monday, Sunday belongs to the previous week', () => {
    expect(periodBounds('WEEK', '2026-12-06')).toEqual({ start: '2026-11-30', end: '2026-12-06' }); // Sunday
    expect(periodBounds('WEEK', '2026-12-07')).toEqual({ start: '2026-12-07', end: '2026-12-13' }); // Monday
    expect(weekdayOf('2026-12-06')).toBe(0);
  });

  it('month bounds incl. year rollover and leap years', () => {
    expect(periodBounds('MONTH', '2026-12-15')).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(periodBounds('MONTH', '2028-02-10')).toEqual({ start: '2028-02-01', end: '2028-02-29' });
    expect(previousPeriodBounds('MONTH', '2027-01-05')).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(previousPeriodBounds('WEEK', '2026-12-07')).toEqual({ start: '2026-11-30', end: '2026-12-06' });
  });

  it('local date depends on the timezone (Sunday 23:30 UTC is already Monday in Warsaw)', () => {
    const instant = new Date('2026-12-06T23:30:00Z');
    expect(localDateKey(instant, 'UTC')).toBe('2026-12-06');
    expect(localDateKey(instant, 'Europe/Warsaw')).toBe('2026-12-07');
    expect(localDateKey(instant, 'America/New_York')).toBe('2026-12-06');
    expect(localMinuteOfDay(instant, 'Europe/Warsaw')).toBe(30);
  });

  it('start of local day and DST day lengths', () => {
    expect(startOfLocalDay('2026-12-07', 'Europe/Warsaw').toISOString()).toBe('2026-12-06T23:00:00.000Z');
    expect(startOfLocalDay('2026-07-01', 'Europe/Warsaw').toISOString()).toBe('2026-06-30T22:00:00.000Z');
    expect(localDayLengthMs('2026-03-29', 'Europe/Warsaw')).toBe(23 * 3_600_000);
    expect(localDayLengthMs('2026-10-25', 'Europe/Warsaw')).toBe(25 * 3_600_000);
    expect(localDayLengthMs('2026-12-07', 'Europe/Warsaw')).toBe(24 * 3_600_000);
  });

  it('misc', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(isValidTimeZone('Europe/Warsaw')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
  });
});
