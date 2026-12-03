import React from 'react';
import { View } from 'react-native';
import { T } from '../../atoms/T/T';
import { Button } from '../../atoms/Button/Button';
import { colors } from '../../../theme';

/** Message + action for screens whose source isn't set up yet. */
export function Empty({ title, body, action, onAction, style }: { title: string; body: string; action?: string; onAction?: () => void; style?: object }) {
  return (
    <View style={[{ position: 'absolute', left: 380, top: 150, width: 760, gap: 14 }, style]}>
      <T size={32} weight={500}>{title}</T>
      <T size={20} weight={300} color={colors.textSoft} style={{ lineHeight: 28 }}>{body}</T>
      {action && (
        <Button label={action} onPress={onAction} paddingX={26} style={{ marginTop: 10, alignSelf: 'flex-start' }} />
      )}
    </View>
  );
}
