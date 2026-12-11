import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

jest.mock('../../api/client', () => ({
  api: { get: jest.fn(), post: jest.fn() },
  ApiError: class ApiError extends Error {
    status: number;
    code: string;
    constructor(status: number, code: string, message: string) {
      super(message);
      this.status = status;
      this.code = code;
    }
    get isNetwork() {
      return this.status === 0;
    }
  },
  describeError: (e: { status: number; code: string }) =>
    jest.requireActual('../../api/errorMessages').friendlyErrorMessage(e.status, e.code),
}));
jest.mock('@react-native-firebase/messaging', () => ({
  getMessaging: jest.fn(),
  onNotificationOpenedApp: jest.fn(() => () => {}),
  getInitialNotification: jest.fn(async () => null),
}));

import FragmentCard from '../FragmentCard';
import { fetchMyFragment, toFragmentCardData } from '../shareFragment';
import { completenessInfo } from '../completeness';
import { aggregateApps, parseLimit } from '../screenTimeModel';
import { routeNotification } from '../push';
import { copy, describeError } from '../copy';
import { ApiError } from '../../api/client';

const mockApi = jest.requireMock('../../api/client').api as Record<string, jest.Mock>;

function allText(tree: ReactTestRenderer.ReactTestRenderer): string {
  const out: string[] = [];
  const walk = (n: any) => {
    if (n == null) return;
    if (typeof n === 'string') out.push(n);
    else if (Array.isArray(n)) n.forEach(walk);
    else walk(n.children);
  };
  walk(tree.toJSON());
  return out.join(' ');
}

describe('share fragment card', () => {
  it('fetches only /my-fragment and whitelists own fields', async () => {
    mockApi.get.mockResolvedValueOnce({
      heading: 'Ania',
      body: 'Twoje 14h na TikToku to nowy rekord.',
      title: 'Król Brainrotu',
      // anything extra the backend might add must not reach the card
      sections: [{ userId: 'u2', heading: 'Bartek', body: 'SEKRET BARTKA' }],
      otherMembers: ['Bartek'],
    });
    const data = await fetchMyFragment('r1', '30.11 – 06.12');
    expect(mockApi.get).toHaveBeenCalledWith('/reports/r1/my-fragment');
    expect(Object.keys(data!).sort()).toEqual(['body', 'heading', 'periodLabel', 'title']);

    let tree!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(() => {
      tree = ReactTestRenderer.create(<FragmentCard data={data!} />);
    });
    const text = allText(tree);
    expect(text).toContain('Ania');
    expect(text).toContain('Król Brainrotu');
    expect(text).not.toContain('Bartek');
    expect(text).not.toContain('SEKRET');
  });

  it('returns null when the caller has no section', async () => {
    mockApi.get.mockResolvedValueOnce(null);
    expect(await fetchMyFragment('r2')).toBeNull();
  });

  it('toFragmentCardData keeps title null when absent', () => {
    expect(toFragmentCardData({ heading: 'h', body: 'b' })).toEqual({ heading: 'h', body: 'b', title: null, periodLabel: null });
  });
});

describe('completeness labels', () => {
  it.each([
    ['COMPLETE', 'Dane kompletne', 'ok', true],
    ['PARTIAL', 'Dane częściowe', 'warn', true],
    ['MISSING', 'Brak danych', 'muted', false],
    ['NO_PERMISSION', 'Brak uprawnień', 'bad', false],
  ] as const)('%s → %s', (c, label, tone, hasData) => {
    const i = completenessInfo(c);
    expect(i.label).toBe(label);
    expect(i.tone).toBe(tone);
    expect(i.hasData).toBe(hasData);
    expect(i.explain.length).toBeGreaterThan(10);
  });

  it('unknown/null is treated as MISSING (never as 0 min)', () => {
    expect(completenessInfo(null).label).toBe('Brak danych');
    expect(completenessInfo(undefined).hasData).toBe(false);
    expect(copy.completeness.MISSING.explain).toMatch(/NIE znaczy 0 minut/);
  });
});

describe('screen time model', () => {
  it('aggregates apps across days; launches null if any day unknown', () => {
    const res = aggregateApps({
      range: 'WEEK', from: '2026-11-30', to: '2026-12-06', totalMs: 0, previousTotalMs: null, completeness: 'PARTIAL', exceededLimits: [], aiComment: null,
      days: [
        { date: 'a', completeness: 'COMPLETE', totalMs: 0, apps: [{ packageName: 'ig', label: 'IG', foregroundMs: 100, launches: 2, limitMinutes: 30 }, { packageName: 'yt', label: 'YT', foregroundMs: 500, launches: 1, limitMinutes: null }] },
        { date: 'b', completeness: 'PARTIAL', totalMs: 0, apps: [{ packageName: 'ig', label: 'IG', foregroundMs: 50, launches: null, limitMinutes: 30 }] },
      ],
    });
    expect(res.map(a => a.packageName)).toEqual(['yt', 'ig']);
    expect(res[1]).toMatchObject({ foregroundMs: 150, launches: null, limitMinutes: 30 });
    expect(res[0].launches).toBe(1);
  });

  it('parseLimit validates', () => {
    expect(parseLimit('')).toBeNull();
    expect(parseLimit(' 30 ')).toBe(30);
    expect(parseLimit('0')).toBeUndefined();
    expect(parseLimit('abc')).toBeUndefined();
    expect(parseLimit('2000')).toBeUndefined();
  });
});

describe('push routing', () => {
  const nav = () => ({ isReady: () => true, navigate: jest.fn() });
  it('REPORT → ReportDetail', () => {
    const n = nav();
    expect(routeNotification(n, { type: 'REPORT', reportId: 'r9' })).toBe(true);
    expect(n.navigate).toHaveBeenCalledWith('ReportDetail', { reportId: 'r9' });
  });
  it('TAUNT → Social taunts', () => {
    const n = nav();
    expect(routeNotification(n, { type: 'TAUNT' })).toBe(true);
    expect(n.navigate).toHaveBeenCalledWith('Social', { section: 'taunts' });
  });
  it('unknown / not ready → not handled', () => {
    const n = nav();
    expect(routeNotification(n, { type: 'LEVEL_UP' })).toBe(false);
    expect(routeNotification({ isReady: () => false, navigate: jest.fn() }, { type: 'REPORT', reportId: 'x' })).toBe(false);
  });
});

describe('error copy', () => {
  it('shows a readable message, never codes or HTTP statuses (TODO 6)', () => {
    const d = describeError(new (ApiError as any)(429, 'RATE_LIMITED', 'Too many taunts'));
    expect(d.headline).toBe(copy.errors.rateLimited);
    expect(d.details).toBe('Za dużo naraz. Odczekaj chwilę i spróbuj ponownie.');
    expect(d.details).not.toContain('RATE_LIMITED');
    expect(d.details).not.toContain('429');
  });

  it('wrong password, unknown code and server errors get plain Polish', () => {
    expect(describeError(new (ApiError as any)(401, 'INVALID_CREDENTIALS', 'Invalid email or password')).details).toBe('Zły e-mail lub hasło.');
    expect(describeError(new (ApiError as any)(404, 'SOMETHING_NEW', 'x')).details).toBe('Nie znaleziono – możliwe, że to już zostało usunięte.');
    expect(describeError(new (ApiError as any)(500, 'HTTP_500', 'Refresh failed')).details).toBe('Serwer ma gorszy dzień. Spróbuj ponownie za chwilę.');
    expect(describeError(new (ApiError as any)(0, 'NETWORK', 'Network request failed')).details).toContain('Brak połączenia');
  });
});
