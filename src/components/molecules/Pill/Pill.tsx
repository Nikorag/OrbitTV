import React from 'react';
import { T } from '../../atoms/T/T';
import { Focusable } from '../../atoms/Focusable/Focusable';
import { colors } from '../../../theme';

/** Compact outlined button for toolbars (guide time shift). Doesn't grab focus when its screen opens. */
export function Pill({ label, onPress, wide }: { label: string; onPress: () => void; wide?: boolean }) {
  return (
    <Focusable
      noAutoFocus
      onPress={onPress}
      style={{ height: 34, paddingHorizontal: 14, minWidth: wide ? 150 : 56, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.outline }}
      focusedStyle={{ backgroundColor: colors.focusBg, borderColor: colors.focusBorder }}
    >
      <T size={15} weight={500} numberOfLines={1}>{label}</T>
    </Focusable>
  );
}
