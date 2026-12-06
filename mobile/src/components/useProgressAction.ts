import { useCallback, useRef } from 'react';
import { Alert } from 'react-native';
import type { DashboardDto, ProgressResultDto } from '../shared';
import { describeError } from '../api/client';
import { uuidv4 } from '../api/uuid';
import type { RealStats } from '../copy';
import { useCopy } from '../copy/useCopy';
import { submitProgress, type ProgressAction } from '../state/progress';
import { CACHE_KEYS, cacheGet } from '../state/storage';
import { useCompletionGate } from './antiCheat/CompletionGate';
import { useRewards } from './rewards/RewardsProvider';

const COMPLETIONS: ProgressAction['kind'][] = ['completeGoal', 'completeCheckpoint'];

/** Real numbers only (spec §11) – incomplete / missing screen time is left out. */
export function statsFromDashboard(d: DashboardDto | null | undefined): RealStats | null {
  if (!d) return null;
  const st = d.screenTimeToday;
  return {
    screenMinutesToday: st && st.completeness !== 'NO_PERMISSION' && st.completeness !== 'MISSING' ? st.totalMs / 60000 : null,
    planPercent: d.todayPlanPercent,
    exceededLimits: d.exceededLimits.length,
    streak: d.profile.globalStreak,
  };
}

export type ProgressOutcome = { status: 'done'; result: ProgressResultDto } | { status: 'queued' } | { status: 'cancelled' } | { status: 'error' };

/**
 * Runs a progress mutation: completions go through the fake anti-cheat gate; ONE clientOpId per intent;
 * shows rewards; offline → queued in the outbox.
 */
export function useProgressAction() {
  const { requestCompletion } = useCompletionGate();
  const { showResult, toast } = useRewards();
  const { t } = useCopy();
  const inFlight = useRef(new Set<string>());

  return useCallback(
    async (action: ProgressAction, opts?: { stats?: RealStats | null }): Promise<ProgressOutcome> => {
      const key = JSON.stringify(action);
      if (inFlight.current.has(key)) return { status: 'cancelled' }; // double tap on the same thing
      inFlight.current.add(key);
      let outcome: ProgressOutcome = { status: 'cancelled' };
      const run = async (clientOpId: string) => {
        const out = await submitProgress(action, clientOpId);
        if (out.status === 'queued') {
          toast(t('offlineQueued'), 'warning');
          outcome = { status: 'queued' };
        } else {
          showResult(out.result, { completion: COMPLETIONS.includes(action.kind) });
          outcome = { status: 'done', result: out.result };
        }
      };
      try {
        if (COMPLETIONS.includes(action.kind)) {
          // errors inside the gate UI are shown there with retry (same clientOpId); without UI they throw here
          await requestCompletion({ stats: opts?.stats, onConfirmed: run });
        } else {
          await run(uuidv4());
        }
      } catch (e) {
        Alert.alert('Nie udało się zapisać', describeError(e));
        outcome = { status: 'error' };
      } finally {
        inFlight.current.delete(key);
      }
      return outcome;
    },
    [requestCompletion, showResult, toast, t],
  );
}

/** Real stats from the dashboard cached TODAY (local date) – null otherwise, so nothing stale is shown. */
export async function cachedTodayStats(): Promise<RealStats | null> {
  const cached = await cacheGet<{ savedAt: string; data: DashboardDto }>(CACHE_KEYS.dashboard);
  if (!cached) return null;
  const saved = new Date(cached.savedAt);
  const now = new Date();
  if (saved.toDateString() !== now.toDateString()) return null;
  return statsFromDashboard(cached.data);
}
