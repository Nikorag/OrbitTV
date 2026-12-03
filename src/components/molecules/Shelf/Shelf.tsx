import React, { useRef } from 'react';
import { View } from 'react-native';
import { FocusStrip } from '../FocusStrip/FocusStrip';
import { SectionTitle } from '../SectionTitle/SectionTitle';

/** A Home carousel: tiles centred as you move through them, and the page scrolled so the whole row stays on screen. */
export function Shelf({ title, children, onReveal }: { title: string; children: React.ReactNode; onReveal?: (y: number, height: number) => void }) {
  const box = useRef<{ y: number; height: number } | null>(null);
  return (
    <View onLayout={(e) => { box.current = { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height }; }}>
      <SectionTitle weight={400} top={4}>{title}</SectionTitle>
      <FocusStrip style={{ marginTop: 8 }} onItemFocus={() => { if (box.current) onReveal?.(box.current.y, box.current.height); }}>
        {children}
      </FocusStrip>
    </View>
  );
}
