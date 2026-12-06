import type { GoalStatus, GoalType } from '../shared';

export interface ProgressInput {
  type: GoalType;
  status: GoalStatus;
  cyclic: boolean;
  targetValue: number | null;
  /** non-deleted checkpoints */
  checkpoints: { completedAt: Date | string | null; weight?: number }[];
  cycle: { target: number; achieved: number; completed: boolean } | null;
  /** sum of non-reverted VALUE_ADDED for non-cyclic QUANTITATIVE */
  totalValue: number;
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0);
const round = (n: number) => Math.round(n * 10_000) / 10_000;

/** Goal progress 0..1 (spec §6). */
export function computeProgress(i: ProgressInput): number {
  if (!i.cyclic) {
    if (i.status === 'COMPLETED') return 1;
    if (i.type === 'QUANTITATIVE') return round(clamp01(i.targetValue ? i.totalValue / i.targetValue : 0));
    if (!i.checkpoints.length) return 0;
    // TODO(spec §6): checkpoint weighting undecided – equal weights (Checkpoint.weight ignored on purpose)
    const done = i.checkpoints.filter((c) => c.completedAt).length;
    return round(done / i.checkpoints.length);
  }
  if (!i.cycle) return 0;
  if (i.type === 'SCREEN_TIME_LIMIT') {
    // TODO(spec §6): meaning of "progress" for limit goals undecided – 1 while within the limit, 0 when exceeded
    return i.cycle.achieved <= i.cycle.target ? 1 : 0;
  }
  if (i.cycle.target <= 0) return 1;
  return round(clamp01(i.cycle.achieved / i.cycle.target));
}
