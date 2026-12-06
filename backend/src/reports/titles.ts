/**
 * Weekly titles (spec §18) – pure function over aggregated stats.
 * Provisional rules (TODO(spec §18)): comparative titles need ≥ minCandidates eligible members,
 * ties give the title to every tied member unless ALL candidates are tied (no distinction → nobody),
 * one person may get several titles. Screen-time titles only for members with COMPLETE data –
 * DIGITAL_MONK is never awarded for missing data.
 */
import type { WeeklyTitleCode } from '../shared';
import { PROVISIONAL_TITLE_RULES as R } from './reports.config';
import type { DataStatus } from './report-types';

export interface TitleInput {
  userId: string;
  screenStatus: DataStatus;
  totalMinutes: number;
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

export function computeWeeklyTitles(members: TitleInput[]): AwardedTitle[] {
  const out: AwardedTitle[] = [];
  const screen = members.filter((m) => m.screenStatus === 'COMPLETE');
  const withCompletion = members.filter((m) => m.completionPercent !== null);
  const withTrend = withCompletion.filter((m) => m.prevCompletionPercent !== null);

  out.push(...award('BRAINROT_KING', screen, (m) => m.socialMinutes, 'max', (v) => v >= R.brainrotMinMinutes));
  out.push(...award('SCROLL_CEO', screen, (m) => m.totalMinutes, 'max', (v) => v >= R.scrollCeoMinMinutes));
  out.push(...award('META_EMPLOYEE', screen, (m) => m.metaMinutes, 'max', (v) => v >= R.metaMinMinutes));
  out.push(...award('NIGHT_SCROLLER', screen, (m) => m.nightMinutes, 'max', (v) => v >= R.nightMinMinutes));
  out.push(...award('DIGITAL_MONK', screen, (m) => m.totalMinutes, 'min'));
  out.push(...award('EXCUSE_MINISTER', members, (m) => m.postponedCount, 'max', (v) => v >= R.excuseMinPostponed));
  out.push(...award('GHOST', members, (m) => m.activityCount, 'min'));
  out.push(...award('EMPIRE_FALL', withTrend, (m) => m.prevCompletionPercent! - m.completionPercent!, 'max', (v) => v >= R.empireFallMinDropPts));
  out.push(...award('REDEMPTION_ARC', withTrend, (m) => m.completionPercent! - m.prevCompletionPercent!, 'max', (v) => v >= R.redemptionMinGainPts));
  out.push(...award('MACHINE', withCompletion, (m) => m.completionPercent!, 'max', (v) => v >= R.machineMinPercent));
  return out;
}
