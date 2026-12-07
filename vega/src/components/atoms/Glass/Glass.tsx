import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from '@amazon-devices/expo-linear-gradient';

// Real background blur on web; TV builds get a darker tint instead (no blur view is bundled).
const BLUR: any = Platform.OS === 'web' ? { backdropFilter: 'blur(22px) saturate(170%)', WebkitBackdropFilter: 'blur(22px) saturate(170%)' } : null;

/** "Liquid glass" panel: blurred video behind, a soft sheen, and a bright rim along the top edge. */
export function Glass({ style, children }: { style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  return (
    <View style={[{ overflow: 'hidden' }, style]}>
      <View style={[StyleSheet.absoluteFill, BLUR, { backgroundColor: Platform.OS === 'web' ? 'rgba(20,28,48,0.03)' : 'rgba(10,14,28,0.3)' }]} />
      <LinearGradient colors={['rgba(255,255,255,0.12)', 'rgba(255,255,255,0.02)', 'rgba(0,0,0,0.08)']} style={StyleSheet.absoluteFill} />
      <LinearGradient
        colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.9)', 'rgba(255,255,255,0.45)', 'rgba(255,255,255,0)']}
        locations={[0, 0.25, 0.75, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 2 }}
      />
      {children}
    </View>
  );
}
