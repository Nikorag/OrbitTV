import React from 'react';
import { Image, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from '@amazon-devices/expo-linear-gradient';
import type { Grad } from '../../../data';

/** Gradient placeholder with an optional remote image on top. */
export function Art({ uri, placeholder, colors, style, contain, children }: { uri?: string; /** Local image shown until/unless `uri` loads. */ placeholder?: number; colors: Grad; style?: StyleProp<ViewStyle>; contain?: boolean; children?: React.ReactNode }) {
  return (
    <View style={[{ overflow: 'hidden' }, style]}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {placeholder ? <Image source={placeholder} style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' }} resizeMode="cover" /> : null}
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode={contain ? 'contain' : 'cover'} /> : null}
      {children}
    </View>
  );
}
