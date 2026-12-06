/* Smoke render of feature screens with mocked API/navigation (catches runtime errors in render paths). */
import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}), removeItem: jest.fn(async () => {}) },
}));
jest.mock('../../native/NativeScreenTime', () => ({ __esModule: true, default: null }));
jest.mock('react-native-share', () => ({ __esModule: true, default: { open: jest.fn() } }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true }),
  useRoute: () => ({ params: { groupId: 'g1', reportId: 'r1' } }),
  useFocusEffect: () => undefined,
}));
jest.mock('../../api/client', () => ({
  api: { get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(), del: jest.fn() },
  ApiError: class ApiError extends Error {},
}));

import ScreenTimeScreen from '../../screens/screentime/ScreenTimeScreen';
import SocialScreen from '../../screens/social/SocialScreen';
import GroupDetailScreen from '../../screens/social/GroupDetailScreen';
import ReportsScreen from '../../screens/reports/ReportsScreen';
import ReportDetailScreen from '../../screens/reports/ReportDetailScreen';

const api = jest.requireMock('../../api/client').api as Record<string, jest.Mock>;
const user = { id: 'u2', username: 'bartek', avatar: null, level: 3, rank: 'Minister Wymówek', weeklyTitle: 'Król Brainrotu' };

beforeEach(() => {
  api.get.mockImplementation(async (p: string) => {
    if (p.startsWith('/screen-time/summary'))
      return {
        range: 'DAY', from: '2026-12-04', to: '2026-12-04', totalMs: 0, previousTotalMs: null, completeness: 'NO_PERMISSION',
        days: [], exceededLimits: [], aiComment: { id: 'a', content: 'Hmm.', isFallback: true },
      };
    if (p === '/friends') return [{ user, status: 'FRIENDS' }];
    if (p === '/groups') return [{ id: 'g1', name: 'Ekipa', inviteCode: 'ABC', ownerId: 'u1', members: [], muted: false }];
    if (p === '/groups/g1') return { id: 'g1', name: 'Ekipa', inviteCode: 'ABC', ownerId: 'u1', muted: false, members: [{ ...user, role: 'MEMBER', roastOptIn: true }] };
    if (p.startsWith('/groups/g1/rankings'))
      return { groupId: 'g1', type: 'COMPLETION', periodStart: '2026-11-30', periodEnd: '2026-12-06', entries: [{ user, position: null, score: null, status: 'INCOMPLETE_DATA' }] };
    if (p.startsWith('/reports/r1'))
      return {
        id: 'r1', groupId: 'g1', groupName: 'Ekipa', periodStart: '2026-11-30', periodEnd: '2026-12-06', status: 'PUBLISHED', intro: 'Intro',
        sections: [{ userId: 'u2', heading: 'bartek', body: 'roast' }], summary: 'Sum', titles: [{ user, code: 'BRAINROT_KING', label: 'Król Brainrotu' }],
        reactions: [{ emoji: '💀', count: 2, mine: false }], publishedAt: '2026-12-06',
      };
    if (p.startsWith('/reports')) return [];
    return [];
  });
});

function text(tree: ReactTestRenderer.ReactTestRenderer) {
  const out: string[] = [];
  const walk = (n: any) => {
    if (n == null) return;
    if (typeof n === 'string') out.push(n);
    else if (Array.isArray(n)) n.forEach(walk);
    else if (typeof n === 'object') walk(n.children);
  };
  walk(tree.toJSON());
  return out.join(' ');
}

it.each([
  ['ScreenTime', ScreenTimeScreen, 'Brak uprawnień'],
  ['Social', SocialScreen, 'bartek'],
  ['GroupDetail', GroupDetailScreen, 'Niekompletne dane'],
  ['Reports', ReportsScreen, 'Brak raportów'],
  ['ReportDetail', ReportDetailScreen, 'Król Brainrotu'],
] as const)('%s renders', async (_n, Comp, expected) => {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<Comp />);
  });
  await ReactTestRenderer.act(async () => {
    await new Promise<void>(r => setTimeout(r, 0));
  });
  expect(text(tree)).toContain(expected);
  // ScreenTime with NO_PERMISSION must not render "0 min"
  if (_n === 'ScreenTime') expect(text(tree)).not.toContain('0 min');
  await ReactTestRenderer.act(async () => tree.unmount());
});
