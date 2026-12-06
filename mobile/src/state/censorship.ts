import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Device-local "tryb z cenzurą" switch (persisted in AsyncStorage, not on the backend: it only changes
 * how texts are displayed on this phone). Read by components/Text.tsx.
 */
const KEY = 'xap.settings.censorship';

let enabled = false;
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

const getSnapshot = () => enabled;

export function useCensorship(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function setCensorship(value: boolean) {
  loaded = true;
  enabled = value;
  emit();
  AsyncStorage.setItem(KEY, value ? '1' : '0').catch(() => undefined);
}
