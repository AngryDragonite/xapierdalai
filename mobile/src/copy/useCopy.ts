import { useCallback, useMemo } from 'react';
import { PROVISIONAL_DEFAULTS } from '../shared';
import { useSession } from '../state/session';
import { t, tAll, type CopyContext, type CopyKey, type CopyVars } from './index';

/** Copy bound to the current user's personality and roast level. */
export function useCopy() {
  const { me } = useSession();
  const ctx: CopyContext = useMemo(
    () => ({
      personality: me?.settings.personality ?? PROVISIONAL_DEFAULTS.personality,
      level: me?.settings.roastLevel ?? 1,
    }),
    [me?.settings.personality, me?.settings.roastLevel],
  );
  const tt = useCallback((key: CopyKey, vars?: CopyVars) => t(key, ctx, vars), [ctx]);
  const all = useCallback((key: CopyKey) => tAll(key, ctx), [ctx]);
  return { t: tt, tAll: all, ctx };
}
