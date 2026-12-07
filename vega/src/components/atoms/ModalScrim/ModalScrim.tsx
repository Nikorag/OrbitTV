import React from 'react';
import { View } from 'react-native';
import { colors } from '../../../theme';

/**
 * Full-stage tinted layer that hosts a dialog. Marked as a modal so the browser's arrow-key shim only
 * moves focus between the dialog's own controls.
 */
export function ModalScrim({ tint = colors.scrim, children }: { tint?: string; children?: React.ReactNode }) {
  return (
    <View {...({ dataSet: { modal: '1' } } as any)} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, padding: 20, backgroundColor: tint, zIndex: 100, elevation: 100, alignItems: 'center', justifyContent: 'center' }}>
      {children}
    </View>
  );
}
