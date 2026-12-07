import React from 'react';
import { Pressable, StyleProp, View, ViewStyle } from 'react-native';
import { T } from '../components/atoms/T/T';
import { Art } from '../components/atoms/Art/Art';
import { colors } from '../theme';
import { gradFor } from '../data';

/** iPhone notch / home-bar insets (the page uses viewport-fit=cover). Zero everywhere else. */
export const safeTop = 'env(safe-area-inset-top, 0px)' as any;
export const safeBottom = 'env(safe-area-inset-bottom, 0px)' as any;

export const PAD = 16;

export function Menu({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityLabel="Menu" onPress={onPress} hitSlop={12} style={{ width: 44, height: 44, justifyContent: 'center', gap: 5 }}>
      {[0, 1, 2].map((i) => <View key={i} style={{ width: 20, height: 2, backgroundColor: colors.white }} />)}
    </Pressable>
  );
}

export function SearchIcon({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityLabel="Search" onPress={onPress} hitSlop={12} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: colors.white }} />
      <View style={{ position: 'absolute', left: 25, top: 25, width: 8, height: 2, backgroundColor: colors.white, transform: [{ rotate: '45deg' }] }} />
    </Pressable>
  );
}

export function Back({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityLabel="Back" onPress={onPress} hitSlop={12} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 12, height: 12, borderLeftWidth: 2, borderBottomWidth: 2, borderColor: colors.white, transform: [{ rotate: '45deg' }], marginLeft: 4 }} />
    </Pressable>
  );
}

export function Title({ children }: { children: string }) {
  return <T size={34} weight={500} style={{ paddingHorizontal: PAD, paddingTop: 8, paddingBottom: 14 }}>{children}</T>;
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ paddingHorizontal: 14, height: 34, borderRadius: 17, justifyContent: 'center', backgroundColor: active ? colors.white : 'rgba(255,255,255,0.14)' }}>
      <T size={15} weight={500} color={active ? colors.bgB : colors.white}>{label}</T>
    </Pressable>
  );
}

export function Pill({ label }: { label: string }) {
  return (
    <View style={{ borderWidth: 1, borderColor: colors.outline, paddingHorizontal: 6, height: 20, justifyContent: 'center' }}>
      <T size={12} weight={500}>{label}</T>
    </View>
  );
}

/** A picture tile with its title underneath (the 2-up grid on Home, the poster grid in the libraries). */
export function Thumb({ title, subtitle, uri, ratio = 16 / 9, onPress, style }: { title: string; subtitle?: string; uri?: string; ratio?: number; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable onPress={onPress} style={[{ gap: 6 }, style]}>
      <Art uri={uri} colors={gradFor(title)} style={{ width: '100%', aspectRatio: ratio, backgroundColor: colors.sideB }} />
      <T size={14} weight={500} numberOfLines={1}>{title}</T>
      {subtitle ? <T size={12} weight={300} color={colors.textSoft} numberOfLines={1} style={{ marginTop: -4 }}>{subtitle}</T> : null}
    </Pressable>
  );
}

export function Hint({ children }: { children: string }) {
  return <T size={16} weight={300} color={colors.textSoft} style={{ paddingHorizontal: PAD, paddingVertical: 12, lineHeight: 23 }}>{children}</T>;
}

/** A bottom sheet over a dim scrim (the mockups' "Record series / Record once" menu). */
export function Sheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, justifyContent: 'flex-end', zIndex: 30 }}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,10,50,0.6)' }} />
      <View style={{ backgroundColor: colors.focusBg, borderTopWidth: 1, borderTopColor: colors.line, paddingBottom: safeBottom }}>{children}</View>
    </View>
  );
}

export function SheetRow({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable disabled={disabled} onPress={onPress} style={{ paddingHorizontal: PAD, height: 56, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: colors.line, opacity: disabled ? 0.4 : 1 }}>
      <T size={17} weight={400}>{label}</T>
    </Pressable>
  );
}
