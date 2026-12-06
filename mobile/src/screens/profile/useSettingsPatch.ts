import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import type { UserSettingsDto } from '../../shared';
import { describeError } from '../../api/client';
import { useSession } from '../../state/session';

/** Immediate PATCH /me/settings with a clear technical error message on failure. */
export function useSettingsPatch() {
  const { updateSettings } = useSession();
  const [saving, setSaving] = useState<string | null>(null);
  const patch = useCallback(
    async (p: Partial<UserSettingsDto>) => {
      const key = Object.keys(p).join(',');
      setSaving(key);
      try {
        await updateSettings(p);
        return true;
      } catch (e) {
        Alert.alert('Nie zapisano ustawień', describeError(e), [{ text: 'OK' }]);
        return false;
      } finally {
        setSaving(null);
      }
    },
    [updateSettings],
  );
  return { patch, saving };
}
