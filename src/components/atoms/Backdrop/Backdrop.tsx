import React from 'react';
import { View } from 'react-native';
import { colors, H, W } from '../../../theme';

/** The two decorative discs top-right (the page gradient itself is painted full-window by App). */
export function Backdrop({ disc2Top = 120 }: { disc2Top?: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }}>
      <View style={{ position: 'absolute', left: 1010, top: -70, width: 260, height: 260, borderRadius: 130, backgroundColor: colors.disc }} />
      <View style={{ position: 'absolute', left: 1180, top: disc2Top, width: 120, height: 120, borderRadius: 60, backgroundColor: colors.disc2 }} />
    </View>
  );
}
