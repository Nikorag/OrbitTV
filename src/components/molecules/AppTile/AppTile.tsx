import React, { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { Focusable } from '../../atoms/Focusable/Focusable';
import { T } from '../../atoms/T/T';
import { colors } from '../../../theme';
import { appIcon } from '../../../lib/launcher';

type Props = {
  /** Package name (its icon is fetched from the device). Omit for the "All Apps" tile. */
  id?: string;
  label: string;
  size?: number;
  /** Always show the name (All Apps grid). Otherwise it appears when the tile is focused. */
  labelAlways?: boolean;
  /** Ticked: used in All Apps to show what's already in the carousel. */
  checked?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  preferred?: boolean;
  onFocusChange?: (focused: boolean) => void;
};

/**
 * A square app tile in the Sky style: the app's artwork fills the square (the name shows underneath when focused).
 * Android icons carry their own background colour, so they read as brand tiles.
 */
export function AppTile({ id, label, size = 205, labelAlways, checked, onPress, onLongPress, preferred, onFocusChange }: Props) {
  const [icon, setIcon] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (id) appIcon(id).then((u) => alive && setIcon(u));
    return () => { alive = false; };
  }, [id]);
  return (
    <Focusable
      onPress={onPress}
      onLongPress={onLongPress}
      hasTVPreferredFocus={preferred}
      onFocusChange={onFocusChange}
      accessibilityLabel={label}
      style={{ width: size, height: size, borderWidth: 3, borderColor: 'transparent', backgroundColor: 'rgba(255,255,255,0.14)', overflow: 'hidden' }}
      focusedStyle={{ borderColor: colors.white, transform: [{ scale: 1.05 }] }}
    >
      {(focused) => (
        <>
          {id ? (
            icon ? <Image source={{ uri: icon }} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} resizeMode="cover" /> : null
          ) : (
            <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 34, alignItems: 'center', justifyContent: 'center' }}>
              <GridGlyph size={Math.round(size * 0.42)} />
            </View>
          )}
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, minHeight: 34, paddingHorizontal: 10, paddingVertical: 6, justifyContent: 'center', backgroundColor: colors.shade, opacity: focused || labelAlways || !id ? 1 : 0 }}>
            <T size={size > 160 ? 18 : 15} weight={500} numberOfLines={1} style={{ textAlign: 'center' }}>{label}</T>
          </View>
          {checked ? (
            <View style={{ position: 'absolute', right: 8, top: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
              <T size={18} weight={600} color="#06228a">✓</T>
            </View>
          ) : null}
        </>
      )}
    </Focusable>
  );
}

/** Four squares: the "All Apps" mark. */
function GridGlyph({ size }: { size: number }) {
  const s = size * 0.44;
  return (
    <View style={{ width: size, height: size, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignContent: 'space-between' }}>
      {[0, 1, 2, 3].map((i) => <View key={i} style={{ width: s, height: s, backgroundColor: colors.white }} />)}
    </View>
  );
}
