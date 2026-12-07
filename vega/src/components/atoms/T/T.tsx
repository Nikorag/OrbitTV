import React from 'react';
import { Text, TextProps } from 'react-native';
import { colors, fonts } from '../../../theme';

type Props = TextProps & {
  size?: number;
  weight?: 300 | 400 | 500 | 600;
  color?: string;
};

export function T({ size = 18, weight = 400, color = colors.text, style, ...rest }: Props) {
  return (
    <Text
      {...rest}
      style={[{ fontFamily: fonts[weight], fontSize: size, color, includeFontPadding: false }, style]}
    />
  );
}
