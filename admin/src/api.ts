import type { ApiErrorDto, AuthResponseDto } from '@shared';

/**
 * Same backend as the mobile app. Tokens are kept in sessionStorage (closing the tab logs the admin out).
 * On 401 the token pair is refreshed once and the request retried.
 */
const ACCESS = 'xap.admin.access';
const REFRESH = 'xap.admin.refresh';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export const session = {
  get hasTokens() {
    return !!sessionStorage.getItem(ACCESS);
  },
  set(a: AuthResponseDto) {
    sessionStorage.setItem(ACCESS, a.accessToken);
    sessionStorage.setItem(REFRESH, a.refreshToken);
  },
  clear() {
    sessionStorage.removeItem(ACCESS);
    sessionStorage.removeItem(REFRESH);
  },
};

let onSignedOut: () => void = () => undefined;
export const setSignedOutHandler = (fn: () => void) => {
  onSignedOut = fn;
};

let refreshing: Promise<boolean> | null = null;
function refresh(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      const token = sessionStorage.getItem(REFRESH);
      if (!token) return false;
      const res = await fetch('/api/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: token }) });
      if (!res.ok) return false;
      session.set((await res.json()) as AuthResponseDto);
      return true;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

async function request<T>(method: string, path: string, body?: unknown, retry = true): Promise<T> {
  const token = sessionStorage.getItem(ACCESS);
  const res = await fetch(`/api${path}`, {
    method,
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && retry && path !== '/auth/login') {
    if (await refresh()) return request<T>(method, path, body, false);
    session.clear();
    onSignedOut();
  }
  if (!res.ok) {
    let err: Partial<ApiErrorDto> = {};
    try {
      err = await res.json();
    } catch {
      /* not JSON */
    }
    const msg = Array.isArray(err.message) ? err.message.join(', ') : (err.message ?? res.statusText);
    throw new ApiError(res.status, err.code ?? `HTTP_${res.status}`, msg);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const api = {
  get: <T>(p: string) => request<T>('GET', p),
  post: <T>(p: string, b: unknown = {}) => request<T>('POST', p, b),
  patch: <T>(p: string, b: unknown) => request<T>('PATCH', p, b),
  del: <T = void>(p: string) => request<T>('DELETE', p),
};

export const errorText = (e: unknown) => (e instanceof ApiError ? `${e.message} (${e.code})` : e instanceof Error ? e.message : String(e));
