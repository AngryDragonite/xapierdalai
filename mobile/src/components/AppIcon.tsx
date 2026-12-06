import React, { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { getAppIconUri } from '../native/screenTime';
import { colors, radii } from '../theme';
import { Text } from './Text';

/** Launcher icon of an installed Android app (native, cached); letter tile while loading / when unavailable. */
export function AppIcon({ packageName, label, size = 36 }: { packageName: string; label: string; size?: number }) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    getAppIconUri(packageName, Math.round(size * 3)).then(u => alive && setUri(u));
    return () => {
      alive = false;
    };
  }, [packageName, size]);

  if (uri) return <Image source={{ uri }} style={{ width: size, height: size }} accessibilityIgnoresInvertColors />;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radii.sm,
        backgroundColor: colors.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Text style={{ color: colors.textDim, fontWeight: '800', fontSize: size * 0.45 }}>{label.trim().charAt(0).toUpperCase() || '?'}</Text>
    </View>
  );
}
