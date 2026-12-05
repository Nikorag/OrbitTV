import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { T } from '../T/T';
import { Focusable } from '../Focusable/Focusable';
import { colors } from '../../../theme';

type Props = {
  label: string;
  onPress?: () => void;
  /** Takes focus when the screen or dialog opens. */
  preferred?: boolean;
  /** Destructive action: turns red when focused. */
  danger?: boolean;
  /** Greyed out and not pressable. */
  disabled?: boolean;
  /** `default` is the standard 48px button; `large` the 50px one used in dialogs. */
  size?: 'default' | 'large';
  onFocusChange?: (focused: boolean) => void;
  /** Overrides for the few places that differ from the standard look. */
  height?: number;
  paddingX?: number;
  borderColor?: string;
  textSize?: number;
  textWeight?: 300 | 400 | 500 | 600;
  style?: StyleProp<ViewStyle>;
};

const SIZES = { default: { height: 48, paddingX: 28, textSize: 19 }, large: { height: 50, paddingX: 26, textSize: 20 } } as const;

/** The outlined, square D-pad button used across screens and dialogs. */
export function Button({ label, onPress, preferred, danger, disabled, size = 'default', onFocusChange, height, paddingX, borderColor, textSize, textWeight = 500, style }: Props) {
  const base = SIZES[size];
  return (
    <Focusable
      onPress={disabled ? undefined : onPress}
      aria-label={label}
      // Announced as disabled by TalkBack / VoiceView. (react-native-web derives this attribute from Pressable's own `disabled`,
      // which is not used here because a disabled Pressable can't take D-pad focus.)
      aria-disabled={!!disabled}
      hasTVPreferredFocus={preferred}
      onFocusChange={onFocusChange}
      style={[{ height: height ?? base.height, paddingHorizontal: paddingX ?? base.paddingX, justifyContent: 'center', borderWidth: 1, borderColor: borderColor ?? colors.outline, opacity: disabled ? 0.45 : 1 }, style]}
      focusedStyle={{ backgroundColor: danger ? colors.dangerBg : colors.focusBg, borderColor: danger ? colors.dangerBorder : colors.focusBorder }}
    >
      <T size={textSize ?? base.textSize} weight={textWeight}>{label}</T>
    </Focusable>
  );
}
