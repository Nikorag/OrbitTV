import React from 'react';
import { View } from 'react-native';
import { T } from '../../atoms/T/T';
import { Eyebrow } from '../../atoms/Eyebrow/Eyebrow';
import { ModalScrim } from '../../atoms/ModalScrim/ModalScrim';
import { colors } from '../../../theme';

/** A centred dialog: eyebrow, title and message lines (the first line is brightest), then whatever buttons you pass as children. */
export function DialogPanel({ eyebrow, title, lines, children }: { eyebrow: string; title: string; lines: string[]; children?: React.ReactNode }) {
  return (
    <ModalScrim>
      <View style={{ width: '100%', maxWidth: 680, gap: 12 }}>
        <Eyebrow>{eyebrow}</Eyebrow>
        <T size={32} weight={500} numberOfLines={2}>{title}</T>
        {lines.map((l, i) => <T key={i} size={18} weight={300} color={i === 0 ? colors.white : colors.textSoft} numberOfLines={3} style={{ lineHeight: 25 }}>{l}</T>)}
        <View style={{ height: 8 }} />
        {children}
      </View>
    </ModalScrim>
  );
}
