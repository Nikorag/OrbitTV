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
  /** Ticked: used in All Apps to show what's already in the carousel. */
  checked?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  preferred?: boolean;
  onFocusChange?: (focused: boolean) => void;
};

/** A square app tile: the app's icon above its name. */
export function AppTile({ id, label, size = 200, checked, onPress, onLongPress, preferred, onFocusChange }: Props) {
  const [icon, setIcon] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (id) appIcon(id).then((u) => alive && setIcon(u));
    return () => { alive = false; };
  }, [id]);
  const pic = Math.round(size * 0.52);
  return (
    <Focusable
      onPress={onPress}
      onLongPress={onLongPress}
      hasTVPreferredFocus={preferred}
      onFocusChange={onFocusChange}
      style={{ width: size, height: size, borderWidth: 3, borderColor: 'transparent', backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', paddingTop: size * 0.12 }}
      focusedStyle={{ borderColor: colors.white, backgroundColor: 'rgba(255,255,255,0.24)', transform: [{ scale: 1.05 }] }}
    >
      <View style={{ width: pic, height: pic, alignItems: 'center', justifyContent: 'center' }}>
        {id ? (
          icon ? <Image source={{ uri: icon }} style={{ width: pic, height: pic }} resizeMode="contain" /> : null
        ) : (
          <GridGlyph size={pic} />
        )}
      </View>
      <T size={size > 160 ? 20 : 16} weight={500} numberOfLines={2} style={{ marginTop: 12, paddingHorizontal: 10, textAlign: 'center' }}>{label}</T>
      {checked ? (
        <View style={{ position: 'absolute', right: 8, top: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <T size={18} weight={600} color="#06228a">✓</T>
        </View>
      ) : null}
    </Focusable>
  );
}

/** Four squares: the "All Apps" mark. */
function GridGlyph({ size }: { size: number }) {
  const s = size * 0.42;
  return (
    <View style={{ width: size, height: size, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignContent: 'space-between' }}>
      {[0, 1, 2, 3].map((i) => <View key={i} style={{ width: s, height: s, backgroundColor: colors.white }} />)}
    </View>
  );
}
