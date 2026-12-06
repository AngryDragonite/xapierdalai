import {
  buildTauntSharedFacts,
  canViewUser,
  filterGoalForViewer,
  filterGoalsForViewer,
  filterScreenTimeForViewer,
  leaksPrivateText,
  renderActivityPayload,
  strictestVisibility,
} from './privacy';
import type { GoalForPrivacy, Relation, ScreenTimeDayForPrivacy } from './privacy';
import type { ScreenTimeVisibility, Visibility } from '../shared';

const friend: Relation = { isSelf: false, isFriend: true, sharesGroup: false, blocked: false };
const coMember: Relation = { isSelf: false, isFriend: false, sharesGroup: true, blocked: false };
const stranger: Relation = { isSelf: false, isFriend: false, sharesGroup: false, blocked: false };
const blockedFriend: Relation = { isSelf: false, isFriend: true, sharesGroup: true, blocked: true };
const self: Relation = { isSelf: true, isFriend: false, sharesGroup: false, blocked: false };

const goal = (visibility: Visibility, title = 'Tajny projekt X'): GoalForPrivacy => ({ id: `g-${visibility}`, title, visibility, progress: 0.456 });

describe('privacy – viewer relation', () => {
  it.each([
    ['friend', friend, true],
    ['co-member', coMember, true],
    ['stranger', stranger, false],
    ['blocked', blockedFriend, false],
    ['self', self, true],
  ])('%s → %s', (_n, rel, expected) => {
    expect(canViewUser(rel)).toBe(expected);
  });
});

describe('privacy – goal visibility matrix', () => {
  const cases: [Visibility, Relation, 'none' | 'percent' | 'full'][] = [
    ['PRIVATE', friend, 'none'],
    ['PRIVATE', coMember, 'none'],
    ['PERCENT_ONLY', friend, 'percent'],
    ['PERCENT_ONLY', coMember, 'percent'],
    ['FULL', friend, 'full'],
    ['FULL', coMember, 'full'],
    ['FULL', stranger, 'none'],
    ['FULL', blockedFriend, 'none'],
    ['PRIVATE', self, 'full'],
  ];
  it.each(cases)('%s seen by %o → %s', (vis, rel, expected) => {
    const view = filterGoalsForViewer([goal(vis)], rel);
    const json = JSON.stringify(view);
    if (expected === 'none') {
      expect(view.goals).toHaveLength(0);
      expect(view.overallPercent).toBeNull();
      expect(json).not.toContain('Tajny projekt X');
    } else if (expected === 'percent') {
      expect(view.goals).toEqual([{ id: 'g-PERCENT_ONLY', visibility: 'PERCENT_ONLY', percent: 46 }]);
      expect(json).not.toContain('Tajny projekt X');
    } else {
      expect(view.goals[0]).toMatchObject({ visibility: 'FULL', title: 'Tajny projekt X', percent: 46 });
    }
  });

  it('private goals only contribute to the anonymous aggregate', () => {
    const view = filterGoalsForViewer([{ ...goal('PRIVATE'), progress: 0 }, { ...goal('FULL', 'Czytanie'), progress: 1 }], friend);
    expect(view.goals).toHaveLength(1);
    expect(view.overallPercent).toBe(50);
    expect(JSON.stringify(view)).not.toContain('Tajny projekt X');
  });

  it('single goal filter', () => {
    expect(filterGoalForViewer(goal('PRIVATE'))).toBeNull();
  });

  it('strictest visibility wins', () => {
    expect(strictestVisibility('FULL', 'PRIVATE')).toBe('PRIVATE');
    expect(strictestVisibility('PERCENT_ONLY', undefined)).toBe('PERCENT_ONLY');
    expect(strictestVisibility('FULL', 'PERCENT_ONLY')).toBe('PERCENT_ONLY');
  });
});

describe('privacy – screen time matrix', () => {
  const days: ScreenTimeDayForPrivacy[] = [
    { date: '2026-11-30', completeness: 'COMPLETE', totalMs: 60_000, apps: [{ packageName: 'com.instagram.android', label: 'Instagram', foregroundMs: 60_000 }] },
    { date: '2026-12-01', completeness: 'PARTIAL', totalMs: 0, apps: [] },
  ];
  const cases: [ScreenTimeVisibility, Relation, 'none' | 'totals' | 'apps'][] = [
    ['PRIVATE', friend, 'none'],
    ['TOTALS_ONLY', friend, 'totals'],
    ['PER_APP', coMember, 'apps'],
    ['PER_APP', blockedFriend, 'none'],
    ['PER_APP', stranger, 'none'],
    ['PRIVATE', self, 'apps'],
  ];
  it.each(cases)('%s → %s', (vis, rel, expected) => {
    const v = filterScreenTimeForViewer(vis, days, rel);
    const json = JSON.stringify(v);
    if (expected === 'none') {
      expect(v).toEqual({ status: 'NOT_SHARED' });
      return;
    }
    expect(v).toMatchObject({ status: 'SHARED', totalMs: 60_000, completeness: 'PARTIAL' });
    if (expected === 'totals') expect(json).not.toContain('Instagram');
    else expect(json).toContain('Instagram');
  });
});

describe('privacy – feed payload', () => {
  const raw = { goalTitle: 'Tajny projekt X', percent: 80, streak: 4, junk: 'x' };
  it('PRIVATE goal → generic event without title/percent', () => {
    expect(renderActivityPayload('TASK_DONE', raw, 'PRIVATE', true)).toEqual({});
  });
  it('PERCENT_ONLY → percent only', () => {
    expect(renderActivityPayload('TASK_DONE', raw, 'PERCENT_ONLY', true)).toEqual({ percent: 80, streak: 4 });
  });
  it('FULL → title + percent; unknown keys dropped', () => {
    expect(renderActivityPayload('TASK_DONE', raw, 'FULL', true)).toEqual({ goalTitle: 'Tajny projekt X', percent: 80, streak: 4 });
  });
  it('non-goal events keep whitelisted fields', () => {
    expect(renderActivityPayload('LEVEL_UP', { level: 5, rank: 'Minister Wymówek', goalTitle: 'x' }, 'PERCENT_ONLY', false)).toEqual({ level: 5, rank: 'Minister Wymówek' });
  });
});

describe('privacy – AI taunt facts', () => {
  it('never contains private goal titles nor private screen time', () => {
    const facts = buildTauntSharedFacts({
      rel: friend,
      target: { username: 'janek', level: 3, rank: 'r', globalStreak: 2 },
      goals: [goal('PRIVATE', 'Terapia u dr X'), goal('PERCENT_ONLY', 'Ukryty tytuł'), goal('FULL', 'Czytanie 300 stron')],
      screenTimeVisibility: 'PRIVATE',
      screenTimeDays: [{ date: '2026-12-01', completeness: 'COMPLETE', totalMs: 9_000_000, apps: [{ packageName: 'p', label: 'TikTok', foregroundMs: 9_000_000 }] }],
    });
    const json = JSON.stringify(facts);
    expect(json).not.toContain('Terapia');
    expect(json).not.toContain('Ukryty tytuł');
    expect(json).toContain('Czytanie 300 stron');
    expect(json).not.toContain('TikTok');
    expect(facts.screenTimeLast7Days).toBeUndefined();
  });

  it('blocked viewer gets no facts', () => {
    expect(buildTauntSharedFacts({ rel: blockedFriend, target: { username: 'a', level: 1, rank: '', globalStreak: 0 }, goals: [goal('FULL')], screenTimeVisibility: 'PER_APP', screenTimeDays: [] })).toEqual({});
  });

  it('leak detector', () => {
    expect(leaksPrivateText('Jak tam TERAPIA u dr x?', ['Terapia u dr X'])).toBe(true);
    expect(leaksPrivateText('Halo, żyjesz?', ['Terapia u dr X'])).toBe(false);
  });
});
