import React, { useEffect } from 'react';
import { BackHandler, View } from 'react-native';
import { T } from '../../atoms/T/T';
import { Focusable } from '../../atoms/Focusable/Focusable';
import { colors } from '../../../theme';

export type WatchAction = { label: string; onPress: () => void };

/** Small modal list of actions for one item (mark watched, clear resume point, ...). Back or Cancel closes it. */
export function WatchMenu({ eyebrow = 'WATCHED', title, subtitle, actions, onClose }: { eyebrow?: string; title: string; subtitle?: string; actions: WatchAction[]; onClose: () => void }) {
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => sub.remove();
  }, [onClose]);
  return (
    <View {...({ dataSet: { modal: '1' } } as any)} style={{ position: 'absolute', left: 0, top: 0, width: 1280, height: 720, backgroundColor: 'rgba(3,12,60,0.94)', zIndex: 100, elevation: 100, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 620, gap: 10 }}>
        <T size={14} weight={600} color={colors.accent} style={{ letterSpacing: 2 }}>{eyebrow}</T>
        <T size={30} weight={500} numberOfLines={2}>{title}</T>
        {subtitle ? <T size={18} weight={300} color={colors.textSoft}>{subtitle}</T> : null}
        <View style={{ height: 8 }} />
        {actions.map((a, i) => (
          <Focusable
            key={a.label}
            hasTVPreferredFocus={i === 0}
            onPress={() => { a.onPress(); onClose(); }}
            style={{ height: 52, paddingHorizontal: 24, justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)' }}
            focusedStyle={{ backgroundColor: colors.focusBg, borderColor: colors.focusBorder }}
          >
            <T size={20} weight={500}>{a.label}</T>
          </Focusable>
        ))}
        <Focusable
          onPress={onClose}
          style={{ height: 52, paddingHorizontal: 24, justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' }}
          focusedStyle={{ backgroundColor: colors.focusBg, borderColor: colors.focusBorder }}
        >
          <T size={20} weight={400}>Cancel</T>
        </Focusable>
      </View>
    </View>
  );
}
