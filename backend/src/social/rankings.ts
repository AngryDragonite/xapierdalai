/**
 * Group ranking computation (spec §16) – PURE functions. Data loading lives in RankingsService.
 * Invariant: members with incomplete data or data they do not share are NEVER ranked (position null),
 * so missing data can never win (spec §16, §19.3).
 */
import type { DataCompleteness, RankingType } from '../shared';
import { PROVISIONAL_MIN_SCREEN_TIME_COMPLETE_DAY_RATIO } from './social.config';

export type MetricStatus = 'OK' | 'INCOMPLETE_DATA' | 'NOT_SHARED';

export interface MemberMetric {
  userId: string;
  status: MetricStatus;
  value: number | null;
}

export interface ComputedEntry {
  userId: string;
  position: number | null;
  score: number | null;
  status: 'RANKED' | 'INCOMPLETE_DATA' | 'NOT_SHARED';
}

/** Lower is better only for SCREEN_TIME. */
export function lowerIsBetter(type: RankingType): boolean {
  return type === 'SCREEN_TIME';
}

/**
 * Sort + assign positions. TODO(spec §16): tie rules – provisional shared position ("1,1,3").
 * Unranked members are appended (INCOMPLETE_DATA before NOT_SHARED), score hidden.
 */
export function computeRanking(type: RankingType, metrics: MemberMetric[]): ComputedEntry[] {
  const asc = lowerIsBetter(type);
  const ranked = metrics
    .filter((m) => m.status === 'OK' && m.value !== null && Number.isFinite(m.value))
    .sort((a, b) => (asc ? a.value! - b.value! : b.value! - a.value!) || a.userId.localeCompare(b.userId));
  const out: ComputedEntry[] = [];
  let prev: number | null = null;
  let prevPos = 0;
  ranked.forEach((m, i) => {
    const score = round2(m.value!);
    const pos = prev !== null && score === prev ? prevPos : i + 1;
    out.push({ userId: m.userId, position: pos, score, status: 'RANKED' });
    prev = score;
    prevPos = pos;
  });
  const unranked = metrics.filter((m) => !(m.status === 'OK' && m.value !== null && Number.isFinite(m.value)));
  for (const m of unranked.filter((x) => x.status !== 'NOT_SHARED')) out.push({ userId: m.userId, position: null, score: null, status: 'INCOMPLETE_DATA' });
  for (const m of unranked.filter((x) => x.status === 'NOT_SHARED')) out.push({ userId: m.userId, position: null, score: null, status: 'NOT_SHARED' });
  return out;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ───────────── Membership interval

export interface MembershipInterval {
  joinedAt: Date;
  leftAt: Date | null;
}

/** Membership overlaps [start, end) – mid-week joiners/leavers are included (provisional, see config). */
export function membershipOverlaps(m: MembershipInterval, start: Date, end: Date): boolean {
  return m.joinedAt.getTime() < end.getTime() && (m.leftAt === null || m.leftAt.getTime() > start.getTime());
}

// ───────────── Goal completion in a period

export interface CycleForRanking {
  periodStart: string; // date key
  periodEnd: string;
  target: number;
  achieved: number;
  completed: boolean;
  dataComplete: boolean;
}

export interface GoalForRanking {
  id: string;
  type: 'ONE_TIME' | 'RECURRING' | 'QUANTITATIVE' | 'TIME_BASED' | 'SCREEN_TIME_LIMIT';
  createdAt: Date;
  deletedAt: Date | null;
  completedAt: Date | null;
  /** target valid at the end of the period (from GoalVersion snapshot, falling back to the goal) */
  targetAtPeriod: number | null;
  cycles: CycleForRanking[];
  /** checkpoints with state as of the period end */
  checkpoints: { weight: number; completedAt: Date | null; deletedAt: Date | null; createdAt?: Date }[];
  /** sum of non-reverted VALUE_ADDED progress up to period end */
  valueUpToEnd: number;
}

/** Was the goal active (existing, not finished/deleted before) during [start, end)? */
export function goalActiveInPeriod(g: GoalForRanking, start: Date, end: Date): boolean {
  if (g.createdAt.getTime() >= end.getTime()) return false;
  if (g.deletedAt && g.deletedAt.getTime() < start.getTime()) return false;
  if (g.completedAt && g.completedAt.getTime() < start.getTime()) return false;
  return true;
}

function clamp01(n: number): number {
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
}

/**
 * Fraction 0..1 of a goal's plan done in the period, or null when it cannot be judged (incomplete data).
 * Uses the cycle target frozen in GoalCycle (the plan valid in that period – spec §19.1) – never the
 * currently edited value, so lowering a target later cannot retroactively improve a ranking.
 * TODO(spec §6): checkpoint weighting – uses Checkpoint.weight (currently equal).
 */
export function goalFractionInPeriod(g: GoalForRanking, startKey: string, endKey: string, endInstant: Date): number | null {
  const cycles = g.cycles.filter((c) => c.periodStart <= endKey && c.periodEnd >= startKey);
  if (cycles.length) {
    const judged = cycles.filter((c) => c.dataComplete);
    if (!judged.length) return null;
    const fr = judged.map((c) => {
      if (c.completed) return 1;
      if (g.type === 'SCREEN_TIME_LIMIT') return 0; // limit cycles: success = completed flag only
      return c.target > 0 ? clamp01(c.achieved / c.target) : 0;
    });
    return fr.reduce((a, b) => a + b, 0) / fr.length;
  }
  if (g.completedAt && g.completedAt.getTime() < endInstant.getTime()) return 1;
  const cps = g.checkpoints.filter((c) => (!c.deletedAt || c.deletedAt.getTime() >= endInstant.getTime()) && (!c.createdAt || c.createdAt.getTime() < endInstant.getTime()));
  if (cps.length) {
    const total = cps.reduce((s, c) => s + (c.weight > 0 ? c.weight : 1), 0);
    const done = cps.filter((c) => c.completedAt && c.completedAt.getTime() < endInstant.getTime()).reduce((s, c) => s + (c.weight > 0 ? c.weight : 1), 0);
    return total > 0 ? clamp01(done / total) : 0;
  }
  if (g.type === 'QUANTITATIVE' || g.type === 'TIME_BASED') {
    if (g.targetAtPeriod && g.targetAtPeriod > 0) return clamp01(g.valueUpToEnd / g.targetAtPeriod);
    return null;
  }
  return 0;
}

/** Average completion % (0..100) of goals active in the period; null = no judgeable goals → INCOMPLETE_DATA. */
export function completionPercent(goals: GoalForRanking[], startKey: string, endKey: string, start: Date, end: Date): number | null {
  const fr = goals
    .filter((g) => goalActiveInPeriod(g, start, end))
    .map((g) => goalFractionInPeriod(g, startKey, endKey, end))
    .filter((f): f is number => f !== null);
  if (!fr.length) return null;
  return round2((fr.reduce((a, b) => a + b, 0) / fr.length) * 100);
}

// ───────────── Screen time

export interface ScreenTimeSyncRow {
  date: string;
  permissionGranted: boolean;
  complete: boolean;
}

/** Completeness of one day across devices: one complete, permitted device suffices (TODO(spec §10): multi-device). */
export function dayCompleteness(rows: ScreenTimeSyncRow[]): DataCompleteness {
  if (!rows.length) return 'MISSING';
  if (rows.some((r) => r.permissionGranted && r.complete)) return 'COMPLETE';
  if (rows.some((r) => r.permissionGranted)) return 'PARTIAL';
  return 'NO_PERMISSION';
}

export interface ScreenTimeMetricInput {
  userId: string;
  visibility: 'PRIVATE' | 'TOTALS_ONLY' | 'PER_APP';
  trackingConsent: boolean;
  /** date keys that must be judged (past days of the period) */
  evaluatedDays: string[];
  syncs: ScreenTimeSyncRow[];
  /** distraction-app ms per date key (all devices summed) */
  distractionMsByDay: Record<string, number>;
}

/** Screen-time metric: minutes of distraction apps. PRIVATE → NOT_SHARED; any missing/partial/no-permission day → INCOMPLETE_DATA. */
export function screenTimeMetric(i: ScreenTimeMetricInput): MemberMetric {
  if (i.visibility === 'PRIVATE') return { userId: i.userId, status: 'NOT_SHARED', value: null };
  if (!i.trackingConsent || !i.evaluatedDays.length) return { userId: i.userId, status: 'INCOMPLETE_DATA', value: null };
  const complete = i.evaluatedDays.filter((d) => dayCompleteness(i.syncs.filter((s) => s.date === d)) === 'COMPLETE');
  if (complete.length / i.evaluatedDays.length < PROVISIONAL_MIN_SCREEN_TIME_COMPLETE_DAY_RATIO || complete.length === 0) {
    return { userId: i.userId, status: 'INCOMPLETE_DATA', value: null };
  }
  const ms = i.evaluatedDays.reduce((s, d) => s + (i.distractionMsByDay[d] ?? 0), 0);
  return { userId: i.userId, status: 'OK', value: round2(ms / 60000) };
}

/** IMPROVEMENT: percentage-point change vs previous period; either side missing → INCOMPLETE_DATA. */
export function improvementMetric(userId: string, current: number | null, previous: number | null): MemberMetric {
  if (current === null || previous === null) return { userId, status: 'INCOMPLETE_DATA', value: null };
  return { userId, status: 'OK', value: round2(current - previous) };
}
