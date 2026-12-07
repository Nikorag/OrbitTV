import React from 'react';
import { View } from 'react-native';
import { LinearGradient } from '@amazon-devices/expo-linear-gradient';
import { Art } from '../../atoms/Art/Art';
import { Focusable } from '../../atoms/Focusable/Focusable';
import { T } from '../../atoms/T/T';
import type { Grad } from '../../../data';
import { colors as palette } from '../../../theme';

type Props = {
  width: number;
  height: number;
  title: string;
  subtitle?: string;
  colors: Grad;
  uri?: string;
  placeholder?: number;
  badge?: { label: string; color: string };
  /** Greyed out (not available yet). */
  dim?: boolean;
  /** 0..1 watch progress bar. */
  progress?: number;
  onPress?: () => void;
  onLongPress?: () => void;
  preferred?: boolean;
  onFocusChange?: (focused: boolean) => void;
};

/** Focusable artwork tile used for picks, posters and episodes. */
export function Tile({ width, height, title, subtitle, colors, uri, placeholder, badge, progress, dim, onPress, onLongPress, preferred, onFocusChange }: Props) {
  return (
    <Focusable
      onPress={onPress}
      onLongPress={onLongPress}
      hasTVPreferredFocus={preferred}
      onFocusChange={onFocusChange}
      style={{ width, height, borderWidth: 3, borderColor: 'transparent', opacity: dim ? 0.6 : 1 }}
      focusedStyle={{ borderColor: palette.white, transform: [{ scale: 1.04 }] }}
    >
      <Art uri={uri} placeholder={placeholder} colors={colors} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
        <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.75)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: height * 0.6 }} />
        <View style={{ position: 'absolute', left: 10, right: 10, bottom: progress != null ? 14 : 10 }}>
          {badge && (
            // In the same column as the title, so a two-line title pushes it up instead of running over it.
            <View style={{ alignSelf: 'flex-start', backgroundColor: badge.color, paddingHorizontal: 8, paddingVertical: 2, marginBottom: 4 }}>
              <T size={14} weight={600}>{badge.label}</T>
            </View>
          )}
          <T size={width > 200 ? 22 : 16} weight={500} numberOfLines={subtitle ? 1 : 2}>{title}</T>
          {subtitle ? <T size={15} weight={300} color="#dbe7ff" numberOfLines={1}>{subtitle}</T> : null}
        </View>
        {progress != null && (
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: 'rgba(255,255,255,0.3)' }}>
            <View style={{ width: `${Math.round(progress * 100)}%`, height: 4, backgroundColor: palette.accent }} />
          </View>
        )}
      </Art>
    </Focusable>
  );
}
