import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ApiErrorDto, AuthResponseDto } from '../shared';
import { CLIENT_ERROR_MESSAGE, friendlyErrorMessage } from './errorMessages';

/**
 * Minimal API client – CONTRACT shared by both mobile agents (owner: mobile-core).
 * Keep `api.get/post/patch/put/del`, `ApiError` and `setAccessToken` signatures stable.
 * On 401 the client refreshes the token pair ONCE (single-flight) and retries the request once.
 * TODO(spec §2): base URL per build flavor.
 * localhost works on a USB-connected phone and on the emulator after `adb reverse tcp:3000 tcp:3000`
 * (forwards the device's port 3000 to the backend on this computer).
 */
export const API_BASE_URL = 'http://localhost:3000/api';
const TOKEN_KEY = 'xap.accessToken';
const REFRESH_KEY = 'xap.refreshToken';

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message);
  }
  /** network failure (no response) */
  get isNetwork() {
    return this.status === 0;
  }
}

export async function setAccessToken(token: string | null) {
  if (token) await AsyncStorage.setItem(TOKEN_KEY, token);
  else await AsyncStorage.removeItem(TOKEN_KEY);
}

export async function setTokens(accessToken: string | null, refreshToken: string | null) {
  await setAccessToken(accessToken);
  if (refreshToken) await AsyncStorage.setItem(REFRESH_KEY, refreshToken);
  else await AsyncStorage.removeItem(REFRESH_KEY);
}

export async function getRefreshToken(): Promise<string | null> {
  return AsyncStorage.getItem(REFRESH_KEY);
}

export async function hasStoredSession(): Promise<boolean> {
  return !!(await AsyncStorage.getItem(REFRESH_KEY)) || !!(await AsyncStorage.getItem(TOKEN_KEY));
}

type AuthListener = (event: 'refreshed' | 'expired', auth?: AuthResponseDto) => void;
let authListener: AuthListener | null = null;
/** Session provider subscribes here: 'expired' = refresh failed → sign out. */
export function setAuthListener(l: AuthListener | null) {
  authListener = l;
}

let refreshing: Promise<boolean> | null = null;

/** Single-flight refresh. Returns true if new tokens were stored. Throws ApiError on network failure. */
export function refreshTokens(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      const refreshToken = await getRefreshToken();
      if (!refreshToken) return false;
      let res: Response;
      try {
        res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
      } catch (e) {
        throw new ApiError(0, 'NETWORK', (e as Error).message ?? 'Network request failed');
      }
      if (!res.ok) {
        if (res.status >= 500) {
          console.log(`[api] POST /auth/refresh → ${res.status}`);
          throw new ApiError(res.status, 'HTTP_' + res.status, res.statusText || 'Refresh failed');
        }
        await setTokens(null, null);
        authListener?.('expired');
        return false;
      }
      const auth = (await res.json()) as AuthResponseDto;
      await setTokens(auth.accessToken, auth.refreshToken);
      authListener?.('refreshed', auth);
      return true;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

async function rawRequest(method: string, path: string, body?: unknown): Promise<Response> {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    console.log(`[api] ${method} ${path} → network error: ${(e as Error).message}`);
    throw new ApiError(0, 'NETWORK', (e as Error).message ?? 'Network request failed');
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res = await rawRequest(method, path, body);
  if (res.status === 401 && !path.startsWith('/auth/')) {
    const ok = await refreshTokens();
    if (ok) res = await rawRequest(method, path, body);
  }
  if (res.status === 204) return undefined as T;
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (json ?? {}) as Partial<ApiErrorDto>;
    const msg = Array.isArray(err.message) ? err.message.join(', ') : err.message;
    const code = err.code ?? 'HTTP_' + res.status;
    const message = msg ?? (res.statusText || `HTTP ${res.status}`);
    // technical details only in the logs – the UI shows describeError() (TODO 6)
    console.log(`[api] ${method} ${path} → ${res.status} ${code}: ${message}`);
    throw new ApiError(res.status, code, message);
  }
  return json as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body ?? {}),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body ?? {}),
  del: <T>(path: string) => request<T>('DELETE', path),
};

/**
 * Readable message for the user (TODO 6): no codes, statuses or raw server text – those are logged.
 * Humor (if any) is added on top by the UI, never instead of this message (spec §20).
 */
export function describeError(e: unknown): string {
  if (e instanceof ApiError) return friendlyErrorMessage(e.status, e.code);
  console.log('[app] unexpected error', e);
  return CLIENT_ERROR_MESSAGE;
}

/** Worth a "Spróbuj ponownie" button: network trouble or a server error (not wrong input). */
export function isRetryableError(e: unknown): boolean {
  return !(e instanceof ApiError) || e.isNetwork || e.status >= 500 || e.status === 429;
}
