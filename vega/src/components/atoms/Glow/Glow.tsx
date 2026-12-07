import React from 'react';
import { View } from 'react-native';
import { LinearGradient } from '@amazon-devices/expo-linear-gradient';
import { colors as palette } from '../../../theme';

/** The soft white highlight lines above and below a focused item. */
export function Glow() {
  const line = { position: 'absolute' as const, left: '18%' as const, width: '64%' as const, height: 2 };
  const grad = ['rgba(255,255,255,0)', palette.white, 'rgba(255,255,255,0)'] as const;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      <LinearGradient colors={grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[line, { top: -2 }]} />
      <LinearGradient colors={grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[line, { bottom: -2 }]} />
    </View>
  );
}
