import type { DataCompleteness } from '../shared';
import { copy } from './copy';

export type BadgeTone = 'ok' | 'warn' | 'bad' | 'muted';

export interface CompletenessInfo {
  label: string;
  explain: string;
  tone: BadgeTone;
  /** true when totals can be shown as real numbers (0 min is then a real 0) */
  hasData: boolean;
}

const TONES: Record<DataCompleteness, BadgeTone> = {
  COMPLETE: 'ok',
  PARTIAL: 'warn',
  MISSING: 'muted',
  NO_PERMISSION: 'bad',
};

/** Spec §19.3: 0 min ≠ no data – MISSING/NO_PERMISSION never render as "0 min". */
export function completenessInfo(c: DataCompleteness | null | undefined): CompletenessInfo {
  const key: DataCompleteness = c && c in TONES ? c : 'MISSING';
  return { ...copy.completeness[key], tone: TONES[key], hasData: key === 'COMPLETE' || key === 'PARTIAL' };
}
