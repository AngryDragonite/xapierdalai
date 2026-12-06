import { dayCompleteness, rangeCompleteness, validateUpload } from './screen-time.rules';

const app = (p: Partial<{ packageName: string; foregroundMs: number; hourlyMs: number[]; longestSessionMs: number; nightMs: number; launches: number | null }> = {}) => ({
  packageName: 'com.instagram.android',
  foregroundMs: 3_600_000,
  launches: 10,
  longestSessionMs: 600_000,
  nightMs: 0,
  hourlyMs: [...Array(23).fill(0), 3_600_000],
  ...p,
});

describe('validateUpload', () => {
  it('accepts a sane upload', () => {
    expect(validateUpload({ date: '2026-12-04', apps: [app()] }, { elapsedMs: 86_400_000 })).toEqual({ errors: [], anomalies: [] });
  });
  it('rejects foreground time beyond the elapsed part of the day and reports an anomaly', () => {
    const r = validateUpload({ date: '2026-12-04', apps: [app({ foregroundMs: 5 * 3_600_000, hourlyMs: Array(24).fill(0) })] }, { elapsedMs: 3 * 3_600_000 });
    expect(r.errors.join()).toMatch(/elapsed/);
    expect(r.anomalies[0].type).toBe('IMPOSSIBLE_SCREEN_TIME');
  });
  it('rejects wrong hourly array length, hourly sum > total, duplicates', () => {
    expect(validateUpload({ date: 'd', apps: [app({ hourlyMs: [1, 2] })] }, { elapsedMs: 86_400_000 }).errors.join()).toMatch(/24 values/);
    expect(validateUpload({ date: 'd', apps: [app({ foregroundMs: 0 })] }, { elapsedMs: 86_400_000 }).errors.join()).toMatch(/hourly sum/);
    expect(validateUpload({ date: 'd', apps: [app(), app()] }, { elapsedMs: 86_400_000 }).errors.join()).toMatch(/duplicate/);
  });
  it('flags (but accepts) a total over the day length – split screen is possible', () => {
    const hourly = Array(24).fill(0);
    hourly[10] = 3_600_000;
    const r = validateUpload(
      { date: 'd', apps: [app({ foregroundMs: 3_600_000, hourlyMs: hourly }), app({ packageName: 'com.b.c', foregroundMs: 3_600_000, hourlyMs: hourly })] },
      { elapsedMs: 4_000_000 },
    );
    expect(r.errors).toEqual([]);
    expect(r.anomalies.map((a) => a.type)).toEqual(['SCREEN_TIME_TOTAL_EXCEEDS_DAY']);
  });
});

describe('completeness', () => {
  it('distinguishes 0 minutes (COMPLETE) vs missing data vs no permission', () => {
    expect(dayCompleteness([{ permissionGranted: true, complete: true }], true)).toBe('COMPLETE');
    expect(dayCompleteness([{ permissionGranted: true, complete: false }], true)).toBe('PARTIAL');
    expect(dayCompleteness([], true)).toBe('MISSING');
    expect(dayCompleteness([], false)).toBe('NO_PERMISSION');
    expect(dayCompleteness([{ permissionGranted: false, complete: false }], true)).toBe('NO_PERMISSION');
    expect(rangeCompleteness(['COMPLETE', 'COMPLETE'])).toBe('COMPLETE');
    expect(rangeCompleteness(['COMPLETE', 'MISSING'])).toBe('PARTIAL');
    expect(rangeCompleteness(['MISSING', 'NO_PERMISSION'])).toBe('MISSING');
  });
});
