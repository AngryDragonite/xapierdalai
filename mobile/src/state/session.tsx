import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type {
  AuthResponseDto,
  Gender,
  MeDto,
  PasswordResetConfirmDto,
  PasswordResetRequestDto,
  RegisterRequestDto,
  UserProfileDto,
  UserSettingsDto,
} from '../shared';
import { setCensorshipForced } from './censorship';
import { ApiError, api, describeError, getRefreshToken, hasStoredSession, setAuthListener, setTokens } from '../api/client';
import type { ReplayResult } from './outbox';
import { CACHE_KEYS, cacheClear, cacheGet, cacheSet, outbox, replayOutbox as runReplay } from './storage';
import { PROVISIONAL_OUTBOX_RETRY_MS } from './provisional';

/**
 * CONTRACT (owner: mobile-core). Features read the current user/settings via useSession().
 * `me`, `refreshMe`, `signOut` are the stable part of the contract; the rest is additive.
 */
export type SessionStatus = 'loading' | 'signedOut' | 'onboarding' | 'ready';

export type ProfilePatch = Partial<Pick<UserProfileDto, 'username' | 'avatar' | 'onboardingCompleted'>>;

export interface SessionValue {
  me: MeDto | null;
  refreshMe: () => Promise<void>;
  signOut: () => Promise<void>;
  status: SessionStatus;
  /** last /me call failed because of the network – UI shows cached data */
  offline: boolean;
  /** /me could not be loaded at boot and nothing is cached (technical message) */
  bootError: string | null;
  /** queued offline progress operations */
  pendingOps: number;
  /** increments whenever queued ops were synced – screens may reload */
  syncVersion: number;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, username: string, age: number, gender: Gender) => Promise<void>;
  /** "Nie pamiętam hasła" step 1 – e-mail with a 6-digit code (no error for unknown e-mails) */
  requestPasswordReset: (email: string) => Promise<void>;
  /** step 2 – code + new password; signs the user in */
  confirmPasswordReset: (email: string, code: string, newPassword: string) => Promise<void>;
  updateSettings: (patch: Partial<UserSettingsDto>) => Promise<MeDto>;
  updateProfile: (patch: ProfilePatch) => Promise<MeDto>;
  deleteAccount: () => Promise<void>;
  replayOutbox: () => Promise<ReplayResult | null>;
  setMe: (me: MeDto) => void;
}

const notReady = async () => {
  throw new Error('SessionProvider missing');
};

export const SessionContext = createContext<SessionValue>({
  me: null,
  refreshMe: async () => {},
  signOut: async () => {},
  status: 'loading',
  offline: false,
  bootError: null,
  pendingOps: 0,
  syncVersion: 0,
  login: notReady,
  register: notReady,
  requestPasswordReset: notReady,
  confirmPasswordReset: notReady,
  updateSettings: notReady,
  updateProfile: notReady,
  deleteAccount: notReady,
  replayOutbox: async () => null,
  setMe: () => {},
});

export const useSession = () => useContext(SessionContext);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [me, setMeState] = useState<MeDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [pendingOps, setPendingOps] = useState(0);
  const [syncVersion, setSyncVersion] = useState(0);
  const signedIn = useRef(false);

  const setMe = useCallback((m: MeDto) => {
    signedIn.current = true;
    setMeState(m);
    cacheSet(CACHE_KEYS.me, m);
  }, []);

  const clearLocal = useCallback(async () => {
    signedIn.current = false;
    await setTokens(null, null);
    await outbox.clear();
    await cacheClear();
    setMeState(null);
    setOffline(false);
    setBootError(null);
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const fresh = await api.get<MeDto>('/me');
      setMe(fresh);
      setOffline(false);
      setBootError(null);
    } catch (e) {
      if (e instanceof ApiError && e.isNetwork) {
        setOffline(true);
        if (!signedIn.current) setBootError(describeError(e));
        return;
      }
      if (e instanceof ApiError && e.status === 401) {
        await clearLocal();
        return;
      }
      if (!signedIn.current) setBootError(describeError(e));
      throw e;
    }
  }, [setMe, clearLocal]);

  const replayOutbox = useCallback(async () => {
    if (!signedIn.current) return null;
    const res = await runReplay();
    if (res.sent.length || res.dropped.length) {
      setSyncVersion(v => v + 1);
      setOffline(res.stoppedEarly);
    }
    return res;
  }, []);

  // boot
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (await hasStoredSession()) {
          const cached = await cacheGet<MeDto>(CACHE_KEYS.me);
          if (cached && alive) {
            signedIn.current = true;
            setMeState(cached);
          }
          await refreshMe().catch(() => undefined);
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [refreshMe]);

  // auth events from api client (refresh failed → signed out)
  useEffect(() => {
    setAuthListener((event, auth) => {
      if (event === 'expired') {
        signedIn.current = false;
        outbox.clear();
        cacheClear();
        setMeState(null);
      } else if (auth?.user) {
        setMe(auth.user);
      }
    });
    return () => setAuthListener(null);
  }, [setMe]);

  // outbox: count + replay on foreground / interval
  useEffect(() => {
    const unsub = outbox.subscribe(setPendingOps);
    outbox.count().then(setPendingOps);
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active') replayOutbox().catch(() => undefined);
    });
    return () => {
      unsub();
      sub.remove();
    };
  }, [replayOutbox]);

  useEffect(() => {
    if (!me || pendingOps === 0) return;
    replayOutbox().catch(() => undefined);
    const id = setInterval(() => replayOutbox().catch(() => undefined), PROVISIONAL_OUTBOX_RETRY_MS);
    return () => clearInterval(id);
  }, [me, pendingOps, replayOutbox]);

  const onAuth = useCallback(
    async (auth: AuthResponseDto) => {
      await setTokens(auth.accessToken, auth.refreshToken);
      setMe(auth.user);
      setOffline(false);
      setBootError(null);
    },
    [setMe],
  );

  const login = useCallback(
    async (email: string, password: string) => {
      await clearLocal();
      await onAuth(await api.post<AuthResponseDto>('/auth/login', { email, password }));
    },
    [onAuth, clearLocal],
  );

  const register = useCallback(
    async (email: string, password: string, username: string, age: number, gender: Gender) => {
      await clearLocal();
      const body: RegisterRequestDto = { email, password, username, age, gender };
      await onAuth(await api.post<AuthResponseDto>('/auth/register', body));
    },
    [onAuth, clearLocal],
  );

  const requestPasswordReset = useCallback(async (email: string) => {
    const body: PasswordResetRequestDto = { email };
    await api.post<void>('/auth/password-reset/request', body);
  }, []);

  const confirmPasswordReset = useCallback(
    async (email: string, code: string, newPassword: string) => {
      await clearLocal();
      const body: PasswordResetConfirmDto = { email, code, newPassword };
      await onAuth(await api.post<AuthResponseDto>('/auth/password-reset/confirm', body));
    },
    [onAuth, clearLocal],
  );

  // accounts under 18 always see censored texts (TODO 8)
  const isMinor = !!me?.profile.isMinor;
  useEffect(() => {
    setCensorshipForced(isMinor);
  }, [isMinor]);

  const signOut = useCallback(async () => {
    const refreshToken = await getRefreshToken();
    if (refreshToken) await api.post('/auth/logout', { refreshToken }).catch(() => undefined);
    await clearLocal();
  }, [clearLocal]);

  const deleteAccount = useCallback(async () => {
    await api.del('/me');
    await clearLocal();
  }, [clearLocal]);

  const updateSettings = useCallback(
    async (patch: Partial<UserSettingsDto>) => {
      const next = await api.patch<MeDto>('/me/settings', patch);
      setMe(next);
      return next;
    },
    [setMe],
  );

  const updateProfile = useCallback(
    async (patch: ProfilePatch) => {
      const next = await api.patch<MeDto>('/me/profile', patch);
      setMe(next);
      return next;
    },
    [setMe],
  );

  const status: SessionStatus = loading
    ? 'loading'
    : !me
      ? 'signedOut'
      : me.profile.onboardingCompleted
        ? 'ready'
        : 'onboarding';

  const value = useMemo<SessionValue>(
    () => ({
      me,
      refreshMe,
      signOut,
      status,
      offline,
      bootError,
      pendingOps,
      syncVersion,
      login,
      register,
      requestPasswordReset,
      confirmPasswordReset,
      updateSettings,
      updateProfile,
      deleteAccount,
      replayOutbox,
      setMe,
    }),
    [me, refreshMe, signOut, status, offline, bootError, pendingOps, syncVersion, login, register, requestPasswordReset, confirmPasswordReset, updateSettings, updateProfile, deleteAccount, replayOutbox, setMe],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
