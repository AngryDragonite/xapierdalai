import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError, api } from '../api/client';
import { Outbox, type FailureVerdict } from './outbox';

/** App-wide outbox instance backed by AsyncStorage. */
export const outbox = new Outbox(AsyncStorage);

export function classifyOutboxError(e: unknown): FailureVerdict {
  if (e instanceof ApiError) {
    if (e.isNetwork || e.status >= 500 || e.status === 401 || e.status === 429) return 'RETRY';
    return 'DROP'; // 4xx: validation / goal deleted – retrying will never succeed
  }
  return 'RETRY';
}

export function replayOutbox() {
  return outbox.replay(op => api.post(op.path, op.body), classifyOutboxError);
}

// ───────── simple JSON cache for offline display (last MeDto / dashboard)
export const CACHE_KEYS = { me: 'xap.cache.me', dashboard: 'xap.cache.dashboard' } as const;

export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
export async function cacheSet(key: string, value: unknown) {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* cache is best-effort */
  }
}
export async function cacheClear() {
  await Promise.all(Object.values(CACHE_KEYS).map(k => AsyncStorage.removeItem(k).catch(() => undefined)));
}
