/* Sync/backfill logic of src/native/screenTime.ts with mocked native module + API. */
import { Platform } from 'react-native';

// Factories must be self-contained (jest.mock is hoisted above imports); grab the mocks via requireMock.
jest.mock('@react-native-async-storage/async-storage', () => {
  const mem: Record<string, string> = {};
  return {
    __esModule: true,
    mem,
    default: {
      getItem: jest.fn(async (k: string) => (k in mem ? mem[k] : null)),
      setItem: jest.fn(async (k: string, v: string) => {
        mem[k] = v;
      }),
      removeItem: jest.fn(async (k: string) => {
        delete mem[k];
      }),
    },
  };
});
jest.mock('../../native/NativeScreenTime', () => ({
  __esModule: true,
  default: {
    isUsageAccessGranted: jest.fn(),
    openUsageAccessSettings: jest.fn(),
    listLaunchableApps: jest.fn(),
    getDailyUsage: jest.fn(),
  },
}));
jest.mock('../../api/client', () => ({
  api: { get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(), del: jest.fn() },
  ApiError: class ApiError extends Error {},
}));

import {
  STORAGE_KEYS,
  localDateString,
  pickDaysToSync,
  syncScreenTimeDetailed,
  syncScreenTimeNow,
} from '../../native/screenTime';
import { PROVISIONAL_BACKFILL_DAYS } from '../config';

const store: Record<string, string> = jest.requireMock('@react-native-async-storage/async-storage').mem;
const mockNative = jest.requireMock('../../native/NativeScreenTime').default as Record<string, jest.Mock>;
const mockApi = jest.requireMock('../../api/client').api as Record<string, jest.Mock>;

const NOW = new Date(2026, 11, 4, 15, 30); // 2026-12-04 local

function usage(complete: boolean) {
  return {
    dayStart: 0,
    dayEnd: 0,
    permissionGranted: true,
    complete,
    apps: [{ packageName: 'com.instagram.android', foregroundMs: 60000.4, launches: complete ? 3 : null, longestSessionMs: 30000, nightMs: 0, hourlyMs: new Array(24).fill(0) }],
  };
}

beforeAll(() => {
  Object.defineProperty(Platform, 'OS', { get: () => 'android', configurable: true });
});

beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  jest.clearAllMocks();
  mockApi.get.mockImplementation(async (path: string) => {
    if (path === '/screen-time/apps') return [{ packageName: 'com.instagram.android', label: 'Instagram', countsAsDistraction: true, dailyLimitMinutes: 30 }];
    if (path === '/me') return { settings: { trackingConsent: true } };
    throw new Error('unexpected GET ' + path);
  });
  mockApi.post.mockResolvedValue({ accepted: true, completeness: 'COMPLETE' });
});

describe('pickDaysToSync', () => {
  it('returns all backfill days + today when nothing synced (oldest first)', () => {
    const days = pickDaysToSync(NOW, [], 3).map(localDateString);
    expect(days).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
  });

  it('skips past days already synced but always includes today', () => {
    const days = pickDaysToSync(NOW, ['2026-12-02', '2026-12-04'], 3).map(localDateString);
    expect(days).toEqual(['2026-12-01', '2026-12-03', '2026-12-04']);
  });

  it('handles month boundaries', () => {
    const days = pickDaysToSync(new Date(2026, 2, 1, 1, 0), [], 2).map(localDateString);
    expect(days).toEqual(['2026-02-27', '2026-02-28', '2026-03-01']);
  });
});

describe('syncScreenTimeDetailed', () => {
  it('uploads only missing days, marks complete past days as synced, keeps incomplete for retry', async () => {
    mockNative.isUsageAccessGranted.mockResolvedValue(true);
    const synced = ['2026-12-01', '2026-12-02'];
    store[STORAGE_KEYS.syncedDays] = JSON.stringify([...synced, '2026-11-01' /* outside window → pruned */]);
    // 2026-11-28 incomplete (OS retention), others complete
    mockNative.getDailyUsage.mockImplementation(async (ms: number) => usage(localDateString(new Date(ms)) !== '2026-11-28'));

    const res = await syncScreenTimeDetailed({ trackingConsent: true, now: NOW });

    const uploadedDates = mockApi.post.mock.calls.map((c: any[]) => c[1].date);
    const expected = pickDaysToSync(NOW, synced).map(localDateString);
    expect(uploadedDates).toEqual(expected);
    expect(uploadedDates).not.toContain('2026-12-01');
    expect(uploadedDates).not.toContain('2026-12-02');
    expect(uploadedDates[uploadedDates.length - 1]).toBe('2026-12-04');
    expect(expected.length).toBe(PROVISIONAL_BACKFILL_DAYS - synced.length + 1);

    // body shape
    const body = mockApi.post.mock.calls[0][1];
    expect(mockApi.post.mock.calls[0][0]).toBe('/screen-time/upload');
    expect(body.permissionGranted).toBe(true);
    expect(typeof body.deviceId).toBe('string');
    expect(body.apps[0].foregroundMs).toBe(60000);
    // same deviceId for all days
    expect(new Set(mockApi.post.mock.calls.map((c: any[]) => c[1].deviceId)).size).toBe(1);

    const stored: string[] = JSON.parse(store[STORAGE_KEYS.syncedDays]);
    expect(stored).not.toContain('2026-11-01');
    expect(stored).not.toContain('2026-11-28'); // incomplete → retried next time
    expect(stored).not.toContain('2026-12-04'); // today never final
    expect(stored).toEqual(expect.arrayContaining(['2026-12-01', '2026-12-02', '2026-11-29', '2026-11-30', '2026-12-03']));
    expect(res.permissionGranted).toBe(true);
  });

  it('second sync only re-uploads today + incomplete days', async () => {
    mockNative.isUsageAccessGranted.mockResolvedValue(true);
    mockNative.getDailyUsage.mockImplementation(async (ms: number) => usage(localDateString(new Date(ms)) !== '2026-11-28'));
    await syncScreenTimeDetailed({ trackingConsent: true, now: NOW });
    mockApi.post.mockClear();
    await syncScreenTimeDetailed({ trackingConsent: true, now: NOW });
    expect(mockApi.post.mock.calls.map((c: any[]) => c[1].date)).toEqual(['2026-11-28', '2026-12-04']);
  });

  it('sends permissionGranted=false (today, no apps) when usage access is revoked', async () => {
    mockNative.isUsageAccessGranted.mockResolvedValue(false);
    const res = await syncScreenTimeDetailed({ trackingConsent: true, now: NOW });
    expect(mockNative.getDailyUsage).not.toHaveBeenCalled();
    expect(mockApi.post).toHaveBeenCalledTimes(1);
    const [path, body] = mockApi.post.mock.calls[0];
    expect(path).toBe('/screen-time/upload');
    expect(body).toMatchObject({ date: '2026-12-04', permissionGranted: false, complete: false, apps: [] });
    expect(res.permissionGranted).toBe(false);
  });

  it('does nothing without tracking consent (checks /me when not given)', async () => {
    mockApi.get.mockImplementation(async (path: string) => (path === '/me' ? { settings: { trackingConsent: false } } : []));
    const res = await syncScreenTimeDetailed({ now: NOW });
    expect(res.skipped).toBe('NO_CONSENT');
    expect(mockApi.post).not.toHaveBeenCalled();
    expect(mockNative.isUsageAccessGranted).not.toHaveBeenCalled();
  });

  it('contract syncScreenTimeNow() resolves to void and propagates API errors', async () => {
    mockNative.isUsageAccessGranted.mockResolvedValue(true);
    mockNative.getDailyUsage.mockResolvedValue(usage(true));
    mockApi.post.mockRejectedValueOnce(new Error('boom'));
    await expect(syncScreenTimeNow({ trackingConsent: true, now: NOW })).rejects.toThrow('boom');
    // nothing marked as synced after failure
    expect(store[STORAGE_KEYS.syncedDays]).toBeUndefined();
  });
});
