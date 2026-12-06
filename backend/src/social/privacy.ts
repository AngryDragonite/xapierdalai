/**
 * Privacy filters (spec §15, §21) – PURE functions, the ONLY place that decides what another user may see.
 * Used by: feed rendering, member goal / screen-time endpoints, AI taunt sharedFacts.
 *
 * Rules:
 *  - Viewer must be self, a friend or share an active group, and neither side may block the other.
 *  - Goal visibility: PRIVATE → nothing (only anonymous aggregates), PERCENT_ONLY → percent only, FULL → title + percent.
 *  - Screen time: PRIVATE → nothing, TOTALS_ONLY → totals/day totals, PER_APP → + per-app breakdown.
 *  - Privacy only tightens: when stored (publish-time) and current visibility differ, the stricter wins.
 */
import type { ActivityType, DataCompleteness, ScreenTimeVisibility, Visibility } from '../shared';

export interface Relation {
  isSelf: boolean;
  isFriend: boolean;
  sharesGroup: boolean;
  /** either direction */
  blocked: boolean;
}

export function canViewUser(rel: Relation): boolean {
  if (rel.isSelf) return true;
  if (rel.blocked) return false;
  return rel.isFriend || rel.sharesGroup;
}

const VIS_ORDER: Record<Visibility, number> = { PRIVATE: 0, PERCENT_ONLY: 1, FULL: 2 };

/** Returns the stricter of two visibilities (undefined/null ignored). */
export function strictestVisibility(...vs: (Visibility | null | undefined)[]): Visibility {
  const present = vs.filter((v): v is Visibility => !!v && v in VIS_ORDER);
  if (!present.length) return 'PRIVATE';
  return present.reduce((a, b) => (VIS_ORDER[a] <= VIS_ORDER[b] ? a : b));
}

// ───────────── Goals

export interface GoalForPrivacy {
  id: string;
  title: string;
  visibility: Visibility;
  /** 0..1 */
  progress: number;
}

export type SharedGoalView = { id: string; visibility: 'PERCENT_ONLY'; percent: number } | { id: string; visibility: 'FULL'; title: string; percent: number };

export function toPercent(fraction: number): number {
  if (!Number.isFinite(fraction)) return 0;
  return Math.round(Math.min(1, Math.max(0, fraction)) * 100);
}

/** Single goal as seen by another user. null = must not be shown at all. */
export function filterGoalForViewer(goal: GoalForPrivacy, isSelf = false): SharedGoalView | null {
  const vis: Visibility = isSelf ? 'FULL' : goal.visibility;
  if (vis === 'PRIVATE') return null;
  if (vis === 'PERCENT_ONLY') return { id: goal.id, visibility: 'PERCENT_ONLY', percent: toPercent(goal.progress) };
  return { id: goal.id, visibility: 'FULL', title: goal.title, percent: toPercent(goal.progress) };
}

export interface SharedGoalsView {
  status: 'SHARED' | 'NOT_SHARED' | 'NO_GOALS';
  goals: SharedGoalView[];
  /**
   * Anonymous aggregate over ALL active goals incl. private ones (spec §6: private goals affect stats,
   * details hidden). null when nothing is shared, so a lone private goal is never revealed via the aggregate.
   * TODO(spec §15/§6): confirm aggregates may include private goals.
   */
  overallPercent: number | null;
}

export function filterGoalsForViewer(goals: GoalForPrivacy[], rel: Relation): SharedGoalsView {
  if (!canViewUser(rel)) return { status: 'NOT_SHARED', goals: [], overallPercent: null };
  if (!goals.length) return { status: 'NO_GOALS', goals: [], overallPercent: null };
  const shared = goals.map((g) => filterGoalForViewer(g, rel.isSelf)).filter((g): g is SharedGoalView => g !== null);
  if (!shared.length) return { status: 'NOT_SHARED', goals: [], overallPercent: null };
  const overall = goals.reduce((s, g) => s + Math.min(1, Math.max(0, g.progress || 0)), 0) / goals.length;
  return { status: 'SHARED', goals: shared, overallPercent: toPercent(overall) };
}

// ───────────── Screen time

export interface ScreenTimeDayForPrivacy {
  date: string;
  completeness: DataCompleteness;
  totalMs: number;
  apps: { packageName: string; label: string; foregroundMs: number }[];
}

export type SharedScreenTimeView =
  | { status: 'NOT_SHARED' }
  | {
      status: 'SHARED';
      visibility: 'TOTALS_ONLY' | 'PER_APP';
      completeness: DataCompleteness;
      totalMs: number;
      days: { date: string; completeness: DataCompleteness; totalMs: number; apps?: { packageName: string; label: string; foregroundMs: number }[] }[];
    };

/** Overall completeness for a range: worst status wins (NO_PERMISSION > MISSING > PARTIAL > COMPLETE). */
export function worstCompleteness(list: DataCompleteness[]): DataCompleteness {
  const order: DataCompleteness[] = ['NO_PERMISSION', 'MISSING', 'PARTIAL', 'COMPLETE'];
  if (!list.length) return 'MISSING';
  for (const c of order) if (list.includes(c)) return c;
  return 'COMPLETE';
}

export function filterScreenTimeForViewer(visibility: ScreenTimeVisibility, days: ScreenTimeDayForPrivacy[], rel: Relation): SharedScreenTimeView {
  if (!canViewUser(rel)) return { status: 'NOT_SHARED' };
  const vis: ScreenTimeVisibility = rel.isSelf ? 'PER_APP' : visibility;
  if (vis === 'PRIVATE') return { status: 'NOT_SHARED' };
  const perApp = vis === 'PER_APP';
  return {
    status: 'SHARED',
    visibility: perApp ? 'PER_APP' : 'TOTALS_ONLY',
    completeness: worstCompleteness(days.map((d) => d.completeness)),
    totalMs: days.reduce((s, d) => s + d.totalMs, 0),
    days: days.map((d) => ({
      date: d.date,
      completeness: d.completeness,
      totalMs: d.totalMs,
      ...(perApp ? { apps: d.apps.map((a) => ({ packageName: a.packageName, label: a.label, foregroundMs: a.foregroundMs })) } : {}),
    })),
  };
}

// ───────────── Activity feed payloads

export type FeedPayload = { goalTitle?: string; percent?: number; level?: number; rank?: string; streak?: number; reportId?: string; achievement?: string };

const GOAL_TYPES: ActivityType[] = ['TASK_DONE', 'LONG_GOAL_DONE', 'STREAK_RECORD', 'STREAK_LOST'];

function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}
function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.length ? v : undefined;
}

/**
 * Render a stored event payload for a viewer. Whitelists keys; goal-related details depend on visibility.
 * Goal-less events of goal types (e.g. global streak) carry no goal details anyway.
 * PRIVATE goal → generic event ("ukończył zadanie") – no title, no percent.
 */
export function renderActivityPayload(type: ActivityType, raw: Record<string, unknown> | null | undefined, visibility: Visibility, hasGoal: boolean, isSelf = false): FeedPayload {
  const p = raw ?? {};
  const out: FeedPayload = {};
  const level = num(p.level);
  const rank = str(p.rank);
  const streak = num(p.streak);
  const reportId = str(p.reportId);
  const achievement = str(p.achievement);
  if (level !== undefined) out.level = level;
  if (rank) out.rank = rank;
  if (reportId) out.reportId = reportId;
  if (achievement) out.achievement = achievement;

  if (GOAL_TYPES.includes(type) && hasGoal) {
    const vis: Visibility = isSelf ? 'FULL' : visibility;
    if (vis === 'PRIVATE') return out; // streak of a private goal is also a detail → hidden
    if (streak !== undefined) out.streak = streak;
    const percent = num(p.percent);
    if (percent !== undefined) out.percent = Math.round(Math.min(100, Math.max(0, percent)));
    if (vis === 'FULL') {
      const title = str(p.goalTitle);
      if (title) out.goalTitle = title;
    }
    return out;
  }
  if (streak !== undefined) out.streak = streak;
  return out;
}

// ───────────── AI taunt facts

export interface TauntFactsInput {
  rel: Relation;
  target: { username: string; level: number; rank: string; globalStreak: number };
  goals: GoalForPrivacy[];
  screenTimeVisibility: ScreenTimeVisibility;
  screenTimeDays: ScreenTimeDayForPrivacy[];
}

/**
 * sharedFacts passed to AiService.generateTaunt – built ONLY from the privacy-filtered views,
 * so private goal titles / private screen time never reach the model.
 */
export function buildTauntSharedFacts(input: TauntFactsInput): Record<string, unknown> {
  if (!canViewUser(input.rel)) return {};
  const goals = filterGoalsForViewer(input.goals, { ...input.rel, isSelf: false });
  const st = filterScreenTimeForViewer(input.screenTimeVisibility, input.screenTimeDays, { ...input.rel, isSelf: false });
  const facts: Record<string, unknown> = {
    targetUsername: input.target.username,
    level: input.target.level,
    rank: input.target.rank,
    globalStreak: input.target.globalStreak,
    goals: goals.goals.map((g) => (g.visibility === 'FULL' ? { title: g.title, percent: g.percent } : { percent: g.percent })),
  };
  if (goals.overallPercent !== null) facts.overallGoalPercent = goals.overallPercent;
  if (st.status === 'SHARED') {
    facts.screenTimeLast7Days = {
      completeness: st.completeness,
      totalMinutes: Math.round(st.totalMs / 60000),
      ...(st.visibility === 'PER_APP'
        ? {
            perApp: aggregateApps(st.days.flatMap((d) => d.apps ?? [])),
          }
        : {}),
    };
  }
  return facts;
}

function aggregateApps(apps: { label: string; foregroundMs: number }[]): { app: string; minutes: number }[] {
  const m = new Map<string, number>();
  for (const a of apps) m.set(a.label, (m.get(a.label) ?? 0) + a.foregroundMs);
  return [...m.entries()].map(([app, ms]) => ({ app, minutes: Math.round(ms / 60000) })).sort((a, b) => b.minutes - a.minutes);
}

/** Defense in depth for AI output (spec §21): reject text that contains any private goal title. */
export function leaksPrivateText(text: string, privateStrings: string[]): boolean {
  const t = text.toLowerCase();
  return privateStrings.some((s) => s.trim().length >= 3 && t.includes(s.trim().toLowerCase()));
}
