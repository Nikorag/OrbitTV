import React from 'react';
import { View } from 'react-native';
import { Disc } from '../Disc/Disc';
import { colors, H, W } from '../../../theme';

/** The two decorative discs top-right (the page gradient itself is painted full-window by App). */
export function Backdrop({ disc2Top = 120 }: { disc2Top?: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }}>
      <Disc left={1010} top={-70} size={260} color={colors.disc} />
      <Disc left={1180} top={disc2Top} size={120} color={colors.disc2} />
    </View>
  );
}
