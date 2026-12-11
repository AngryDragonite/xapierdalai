/**
 * Weekly titles (spec §18) – pure function over aggregated stats.
 * Provisional rules (TODO(spec §18)): comparative titles need ≥ minCandidates eligible members,
 * ties give the title to every tied member unless ALL candidates are tied (no distinction → nobody),
 * a member gets at most ONE title (TITLE_PRIORITY), positive titles (DIGITAL_MONK, REDEMPTION_ARC, MACHINE) use fixed
 * thresholds. Screen-time titles only for members with COMPLETE data – DIGITAL_MONK is never awarded for missing data.
 */
import type { WeeklyTitleCode } from '../shared';
import { PROVISIONAL_TITLE_RULES as R } from './reports.config';
import type { DataStatus } from './report-types';

export interface TitleInput {
  userId: string;
  screenStatus: DataStatus;
  totalMinutes: number;
  /** minutes in apps marked as distraction */
  distractionMinutes: number;
  socialMinutes: number;
  metaMinutes: number;
  nightMinutes: number;
  completionPercent: number | null;
  prevCompletionPercent: number | null;
  activityCount: number;
  postponedCount: number;
}

export interface AwardedTitle {
  userId: string;
  code: WeeklyTitleCode;
}

function award(
  code: WeeklyTitleCode,
  candidates: TitleInput[],
  value: (t: TitleInput) => number,
  mode: 'max' | 'min',
  accept: (v: number) => boolean = () => true,
): AwardedTitle[] {
  if (candidates.length < R.minCandidates) return [];
  const vals = candidates.map((c) => ({ c, v: value(c) }));
  const best = mode === 'max' ? Math.max(...vals.map((x) => x.v)) : Math.min(...vals.map((x) => x.v));
  if (!accept(best)) return [];
  const winners = vals.filter((x) => x.v === best);
  if (winners.length === vals.length) return [];
  return winners.map((w) => ({ userId: w.c.userId, code }));
}

/** Order in which titles are handed out – a member keeps only the FIRST title they qualify for. TODO(spec §18). */
export const TITLE_PRIORITY: WeeklyTitleCode[] = [
  'EMPIRE_FALL',
  'REDEMPTION_ARC',
  'MACHINE',
  'EXCUSE_MINISTER',
  'BRAINROT_KING',
  'NIGHT_SCROLLER',
  'META_EMPLOYEE',
  'SCROLL_CEO',
  'DIGITAL_MONK',
  'GHOST',
];

/** Positive titles use fixed thresholds (not "best in the group"), so nobody becomes a monk just by being least bad. */
const absolute = (code: WeeklyTitleCode, candidates: TitleInput[], ok: (t: TitleInput) => boolean): AwardedTitle[] =>
  candidates.filter(ok).map((c) => ({ userId: c.userId, code }));

export function computeWeeklyTitles(members: TitleInput[]): AwardedTitle[] {
  const all: AwardedTitle[] = [];
  const screen = members.filter((m) => m.screenStatus === 'COMPLETE');
  const withCompletion = members.filter((m) => m.completionPercent !== null);
  const withTrend = withCompletion.filter((m) => m.prevCompletionPercent !== null);

  all.push(...award('BRAINROT_KING', screen, (m) => m.socialMinutes, 'max', (v) => v >= R.brainrotMinMinutes));
  all.push(...award('SCROLL_CEO', screen, (m) => m.distractionMinutes, 'max', (v) => v >= R.scrollCeoMinMinutes));
  all.push(...award('META_EMPLOYEE', screen, (m) => m.metaMinutes, 'max', (v) => v >= R.metaMinMinutes));
  all.push(...award('NIGHT_SCROLLER', screen, (m) => m.nightMinutes, 'max', (v) => v >= R.nightMinMinutes));
  all.push(...absolute('DIGITAL_MONK', screen, (m) => m.distractionMinutes <= R.digitalMonkMaxMinutes));
  all.push(...award('EXCUSE_MINISTER', members, (m) => m.postponedCount, 'max', (v) => v >= R.excuseMinPostponed));
  all.push(...award('GHOST', members, (m) => m.activityCount, 'min'));
  all.push(...award('EMPIRE_FALL', withTrend, (m) => m.prevCompletionPercent! - m.completionPercent!, 'max', (v) => v >= R.empireFallMinDropPts));
  all.push(...absolute('REDEMPTION_ARC', withTrend, (m) => m.completionPercent! - m.prevCompletionPercent! >= R.redemptionMinGainPts));
  all.push(...absolute('MACHINE', withCompletion, (m) => m.completionPercent! >= R.machineMinPercent));

  // one title per member (TODO(spec §18) – provisional): the highest-priority one wins
  const out: AwardedTitle[] = [];
  const taken = new Set<string>();
  for (const code of TITLE_PRIORITY) {
    for (const a of all.filter((x) => x.code === code)) {
      if (taken.has(a.userId)) continue;
      taken.add(a.userId);
      out.push(a);
    }
  }
  return out;
}
