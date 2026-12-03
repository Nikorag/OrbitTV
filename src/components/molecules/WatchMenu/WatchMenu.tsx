import React, { useEffect } from 'react';
import { BackHandler, View } from 'react-native';
import { T } from '../../atoms/T/T';
import { Button } from '../../atoms/Button/Button';
import { colors } from '../../../theme';
import { ModalScrim } from '../../atoms/ModalScrim/ModalScrim';
import { Eyebrow } from '../../atoms/Eyebrow/Eyebrow';

export type WatchAction = { label: string; onPress: () => void };

/** Small modal list of actions for one item (mark watched, clear resume point, ...). Back or Cancel closes it. */
export function WatchMenu({ eyebrow = 'WATCHED', title, subtitle, actions, onClose }: { eyebrow?: string; title: string; subtitle?: string; actions: WatchAction[]; onClose: () => void }) {
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => sub.remove();
  }, [onClose]);
  return (
    <ModalScrim>
      <View style={{ width: 620, gap: 10 }}>
        <Eyebrow>{eyebrow}</Eyebrow>
        <T size={30} weight={500} numberOfLines={2}>{title}</T>
        {subtitle ? <T size={18} weight={300} color={colors.textSoft}>{subtitle}</T> : null}
        <View style={{ height: 8 }} />
        {actions.map((a, i) => (
          <Button key={a.label} label={a.label} preferred={i === 0} onPress={() => { a.onPress(); onClose(); }} height={52} paddingX={24} borderColor="rgba(255,255,255,0.45)" textSize={20} />
        ))}
        <Button label="Cancel" onPress={onClose} height={52} paddingX={24} borderColor="rgba(255,255,255,0.2)" textSize={20} textWeight={400} />
      </View>
    </ModalScrim>
  );
}
