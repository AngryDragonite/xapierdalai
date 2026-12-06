import type { Personality, RoastLevel } from '../shared';
import { COPY, type Band, type BandLines, type CopyKey } from './texts';

export { COPY, UI } from './texts';
export type { Band, CopyKey } from './texts';
export { PERSONALITY_INFO, ROAST_LEVEL_INFO, LOCAL_SAMPLE_ROASTS } from './meta';

export interface CopyContext {
  personality: Personality;
  level: RoastLevel | number;
}
export type CopyVars = Record<string, string | number>;

/** Level 1 → L1, 2–3 → L23, 4–5 → L45. Unknown / out-of-range values fall to the SAFEST band. */
export function bandFor(level: number): Band {
  if (level >= 4 && level <= 5) return 'L45';
  if (level >= 2 && level <= 3) return 'L23';
  return 'L1';
}

/**
 * All candidate lines for a key in the given context. A missing band falls back DOWNWARDS only
 * (L45 → L23 → L1), so a lower level can never receive a harsher text.
 */
export function tAll(key: CopyKey, ctx: CopyContext): string[] {
  const byP: Record<string, BandLines> = COPY[key];
  const entry: BandLines = byP[ctx.personality] ?? byP.TRAINER;
  const band = bandFor(ctx.level);
  if (band === 'L45') return entry.L45 ?? entry.L23 ?? entry.L1;
  if (band === 'L23') return entry.L23 ?? entry.L1;
  return entry.L1;
}

/** Replaces {name} placeholders. Returns null if any placeholder has no value (never invent numbers). */
export function fill(template: string, vars: CopyVars = {}): string | null {
  let missing = false;
  const out = template.replace(/\{(\w+)\}/g, (_m, name: string) => {
    const v = vars[name];
    if (v === undefined || v === null || (typeof v === 'number' && !Number.isFinite(v))) {
      missing = true;
      return '';
    }
    return String(v);
  });
  return missing ? null : out;
}

/** Random line for key × personality × roast-level band, with {vars} filled in. */
export function t(key: CopyKey, ctx: CopyContext, vars?: CopyVars, rng: () => number = Math.random): string {
  const lines = tAll(key, ctx);
  const line = lines[Math.min(lines.length - 1, Math.floor(rng() * lines.length))];
  return fill(line, vars) ?? line.replace(/\{\w+\}/g, '?');
}

/** Real numbers available for the stats confrontation – every field optional, absent = not shown. */
export interface RealStats {
  screenMinutesToday?: number | null;
  planPercent?: number | null;
  exceededLimits?: number | null;
  streak?: number | null;
}

/**
 * Stats confrontation lines built ONLY from the real numbers provided (spec §11).
 * Returns [] if there are no real numbers → the mechanic must not be used.
 * The outro always states it is not a proof of cheating.
 */
export function statsConfrontation(ctx: CopyContext, stats: RealStats, rng: () => number = Math.random): string[] {
  const lines: string[] = [];
  const num = (v: number | null | undefined) => typeof v === 'number' && Number.isFinite(v);
  if (num(stats.screenMinutesToday) && (stats.screenMinutesToday as number) > 0)
    lines.push(t('acStatsScreen', ctx, { minutes: Math.round(stats.screenMinutesToday as number) }, rng));
  if (num(stats.planPercent)) lines.push(t('acStatsPlan', ctx, { percent: Math.round(stats.planPercent as number) }, rng));
  if (num(stats.exceededLimits) && (stats.exceededLimits as number) > 0)
    lines.push(t('acStatsLimits', ctx, { count: stats.exceededLimits as number }, rng));
  if (num(stats.streak) && (stats.streak as number) > 0) lines.push(t('acStatsStreak', ctx, { streak: stats.streak as number }, rng));
  if (lines.length === 0) return [];
  lines.push(t('acStatsOutro', ctx, undefined, rng));
  return lines;
}

export function hasRealStats(stats: RealStats | null | undefined): boolean {
  if (!stats) return false;
  return statsConfrontation({ personality: 'TRAINER', level: 1 }, stats, () => 0).length > 0;
}
