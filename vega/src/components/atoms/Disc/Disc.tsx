import React from 'react';
import { View } from 'react-native';

/** A filled circle placed on the stage, used for the decorative planets. */
export function Disc({ left, top, size, color }: { left: number; top: number; size: number; color: string }) {
  return <View style={{ position: 'absolute', left, top, width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
}
