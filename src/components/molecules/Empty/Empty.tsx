import React from 'react';
import { View } from 'react-native';
import { T } from '../../atoms/T/T';
import { Focusable } from '../../atoms/Focusable/Focusable';
import { colors } from '../../../theme';

/** Message + action for screens whose source isn't set up yet. */
export function Empty({ title, body, action, onAction, style }: { title: string; body: string; action?: string; onAction?: () => void; style?: object }) {
  return (
    <View style={[{ position: 'absolute', left: 380, top: 150, width: 760, gap: 14 }, style]}>
      <T size={32} weight={500}>{title}</T>
      <T size={20} weight={300} color={colors.textSoft} style={{ lineHeight: 28 }}>{body}</T>
      {action && (
        <Focusable
          onPress={onAction}
          style={{ marginTop: 10, alignSelf: 'flex-start', height: 48, paddingHorizontal: 26, justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)' }}
          focusedStyle={{ backgroundColor: colors.focusBg, borderColor: colors.focusBorder }}
        >
          <T size={19} weight={500}>{action}</T>
        </Focusable>
      )}
    </View>
  );
}
