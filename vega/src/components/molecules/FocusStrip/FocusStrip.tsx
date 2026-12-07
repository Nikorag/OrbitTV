import React, { useRef } from 'react';
import { Platform, ScrollView, StyleProp, View, ViewStyle } from 'react-native';

type Props = {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Extra container styling (padding and gap default to 36 / 16). */
  contentStyle?: ViewStyle;
  /** Called with a child's index when it takes focus (e.g. to scroll the page vertically). */
  onItemFocus?: (index: number) => void;
};

/**
 * A horizontal strip of focusable tiles that keeps the focused one centred. Focus alone doesn't scroll a strip
 * reliably on Android TV (the cursor can leave for the menu while tiles are still hidden off to the left), so
 * scroll explicitly: centre the focused child, clamped at both ends - which also returns the strip all the
 * way to the start on the first child.
 */
export function FocusStrip({ children, style, contentStyle, onItemFocus }: Props) {
  const scroller = useRef<any>(null);
  const viewW = useRef(960);
  const contentW = useRef(0);
  const layouts = useRef<{ x: number; width: number }[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reveal = (i: number) => {
    onItemFocus?.(i);
    if (Platform.OS === 'web') return; // the browser preview centres focus itself (webRemote)
    const l = layouts.current[i];
    if (!l) return;
    const max = Math.max(0, contentW.current - viewW.current);
    const target = Math.min(max, Math.max(0, l.x + l.width / 2 - viewW.current / 2));
    // Slightly deferred, so it lands after Android's own scroll-to-focus (which would otherwise win some of the time).
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => scroller.current?.scrollTo({ x: target, animated: true }), 30);
  };

  const items = React.Children.toArray(children);
  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      // Android detaches off-screen children by default, and a detached tile can't take focus - which sent the
      // cursor to the menu when the tile to the left was scrolled out of view.
      removeClippedSubviews={false}
      onLayout={(e) => { viewW.current = e.nativeEvent.layout.width; }}
      onContentSizeChange={(w) => { contentW.current = w; }}
      style={style}
      contentContainerStyle={{ paddingHorizontal: 36, gap: 16, paddingVertical: 10, ...contentStyle }}
    >
      {items.map((child, i) =>
        React.isValidElement<{ onFocusChange?: (f: boolean) => void }>(child) ? (
          <View key={child.key ?? i} onLayout={(e) => { layouts.current[i] = { x: e.nativeEvent.layout.x, width: e.nativeEvent.layout.width }; }}>
            {React.cloneElement(child, { onFocusChange: (f: boolean) => { child.props.onFocusChange?.(f); if (f) reveal(i); } })}
          </View>
        ) : (
          child
        ),
      )}
    </ScrollView>
  );
}
