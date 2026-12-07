import React, { useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import type { JfItem } from '../../../lib/jellyfin';

export const COLS = 3; // landscape tiles, three to a row (same as Recordings)
export const CARD_W = 282;
export const CARD_H = 158;
export const GAP = 16;
export const ROW_H = CARD_H + GAP; // every row is the same height, so the list can jump to any offset without measuring
export const PAD_TOP = 12;
export const PAD_BOTTOM = 30;

/**
 * The TV version of the grid. Android's own scroll-to-focus jumps instantly, so any scrolling we add on top of it
 * produced a visible jump on every row. Here nothing scrolls natively: the rows live in a view that is moved by one
 * smooth animation, and the focused row is kept vertically centred (the first row rests at the top). Only the rows
 * around the cursor are mounted, which is all the D-pad can reach in one move.
 */
export function TvGrid({ items, onNearEnd, renderTile }: { items: JfItem[]; onNearEnd: () => void; renderTile: (item: JfItem, onFocus: () => void) => React.ReactElement }) {
  const rows = Math.ceil(items.length / COLS);
  const offset = useRef(new Animated.Value(0)).current;
  const viewH = useRef(560);
  const shown = useRef(0);
  const [near, setNear] = useState(0); // the row the cursor is on; rows around it are mounted
  const contentH = PAD_TOP + rows * ROW_H + PAD_BOTTOM;

  const focusRow = (row: number) => {
    setNear(row);
    const mid = PAD_TOP + row * ROW_H + CARD_H / 2;
    const max = Math.max(0, contentH - viewH.current);
    const target = row === 0 ? 0 : Math.min(max, Math.max(0, mid - viewH.current / 2));
    if (Math.abs(target - shown.current) > 0.5) {
      shown.current = target;
      Animated.timing(offset, { toValue: -target, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    }
    if (row >= rows - 4) onNearEnd();
  };

  const first = Math.max(0, near - 3);
  const last = Math.min(rows - 1, near + 4);
  const out: React.ReactNode[] = [];
  for (let r = first; r <= last; r++) {
    out.push(
      <View key={r} style={{ position: 'absolute', left: 12, top: PAD_TOP + r * ROW_H, height: CARD_H, flexDirection: 'row', gap: GAP }}>
        {items.slice(r * COLS, r * COLS + COLS).map((it) => (
          <React.Fragment key={it.Id}>{renderTile(it, () => focusRow(r))}</React.Fragment>
        ))}
      </View>,
    );
  }
  return (
    <View style={{ flex: 1, overflow: 'hidden' }} onLayout={(e) => { viewH.current = e.nativeEvent.layout.height; }}>
      <Animated.View style={{ height: contentH, transform: [{ translateY: offset }] }}>{out}</Animated.View>
    </View>
  );
}
