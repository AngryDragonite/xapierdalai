import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * "Tryb z cenzurą" (read by components/Text.tsx).
 * - the user's own switch is device-local (AsyncStorage): it only changes how texts are displayed on this phone;
 * - for accounts under 18 (MeDto.profile.isMinor) it is forced on – SessionProvider calls setCensorshipForced.
 * TODO 9: three levels (none / asterisks / no swearing) and storing the choice on the account.
 */
const KEY = 'xap.settings.censorship';

let enabled = false;
let forced = false;
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach(l => l());
}

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(KEY)
    .then(v => {
      if (v === '1' && !enabled) {
        enabled = true;
        emit();
      }
    })
    .catch(() => undefined);
}

function subscribe(listener: () => void) {
  ensureLoaded();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getEffective = () => enabled || forced;
const getForced = () => forced;

/** Whether texts are censored right now (user's switch OR forced for minors). */
export function useCensorship(): boolean {
  return useSyncExternalStore(subscribe, getEffective, getEffective);
}

/** True when the account is under 18 – the switch is locked on. */
export function useCensorshipForced(): boolean {
  return useSyncExternalStore(subscribe, getForced, getForced);
}

export function setCensorship(value: boolean) {
  loaded = true;
  enabled = value;
  emit();
  AsyncStorage.setItem(KEY, value ? '1' : '0').catch(() => undefined);
}

export function setCensorshipForced(value: boolean) {
  if (forced === value) return;
  forced = value;
  emit();
}
