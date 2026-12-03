import React from 'react';
import { View } from 'react-native';
import { T } from '../T/T';
import { colors } from '../../../theme';

/** Small outlined tag such as "HD". Pass a `height` for the fixed-height variant used on the player banner. */
export function Badge({ children, size = 13, height }: { children: string; size?: number; height?: number }) {
  return (
    <View style={{ borderWidth: 1, borderColor: colors.white, paddingHorizontal: 4, ...(height ? { height, justifyContent: 'center' as const } : null) }}>
      <T size={size} weight={600}>{children}</T>
    </View>
  );
}
