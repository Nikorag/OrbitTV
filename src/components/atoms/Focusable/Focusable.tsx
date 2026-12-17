import React, { ReactNode, useEffect, useRef, useState } from 'react';
import { useClaimContentFocus } from '../../../lib/contentFocus';
import { useFocusMemory } from '../../../lib/focusLayer';
import { findNodeHandle, Platform, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';

type Props = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  focusedStyle?: StyleProp<ViewStyle>;
  children?: ReactNode | ((focused: boolean) => ReactNode);
  onFocusChange?: (focused: boolean) => void;
  /**
   * The parent owns D-pad navigation for this element (e.g. the TV guide grid). Directions
   * listed in `trap` never move focus away; the rest are handed back to normal focus navigation.
   */
  trap?: ('left' | 'right' | 'up' | 'down')[];
  /** Don't take focus automatically when the screen opens from the side menu (e.g. toolbar buttons). */
  noAutoFocus?: boolean;
  /** Actively pull focus here on mount (preferred focus alone won't take it from a view that already has it). */
  grabFocus?: boolean;
};

/** Pressable that tracks D-pad focus and exposes it to its children and style. */
export function Focusable({ style, focusedStyle, children, onFocus, onBlur, onFocusChange, hasTVPreferredFocus: preferredProp, trap, noAutoFocus, grabFocus, ...rest }: Props) {
  const [focused, setFocused] = useState(false);
  const claimed = useClaimContentFocus(!noAutoFocus && !trap);
  const hasTVPreferredFocus = preferredProp || claimed;
  const ref = useRef<any>(null);
  const remember = useFocusMemory(); // so focus can come back here when this screen is uncovered (see FocusLayer)
  const [self, setSelf] = useState<number | undefined>();
  useEffect(() => {
    if (Platform.OS !== 'web' && trap) setSelf(findNodeHandle(ref.current) ?? undefined);
  }, [!!trap]);
  const nf = (d: 'left' | 'right' | 'up' | 'down') => (trap?.includes(d) ? self : undefined);
  const web = Platform.OS === 'web';
  // Web has no TV focus engine: honour the preferred-focus hint manually.
  useEffect(() => {
    if (Platform.OS === 'web' && hasTVPreferredFocus) ref.current?.focus?.();
  }, [hasTVPreferredFocus]);
  useEffect(() => {
    if (Platform.OS === 'web' || !grabFocus) return;
    const id = setTimeout(() => (ref.current as any)?.requestTVFocus?.(), 60);
    return () => clearTimeout(id);
  }, [grabFocus]);
  return (
    <Pressable
      accessibilityRole="button"
      {...rest}
      ref={ref}
      hasTVPreferredFocus={hasTVPreferredFocus}
      {...(web && (hasTVPreferredFocus || trap)
        ? ({ dataSet: { ...(hasTVPreferredFocus ? { tvPreferred: '1' } : null), ...(trap ? { tvTrap: trap.join(' ') } : null) } } as any)
        : null)}
      {...({ nextFocusLeft: nf('left'), nextFocusRight: nf('right'), nextFocusUp: nf('up'), nextFocusDown: nf('down') } as any)}
      focusable
      onFocus={(e) => {
        setFocused(true);
        remember?.(ref);
        onFocusChange?.(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onFocusChange?.(false);
        onBlur?.(e);
      }}
      style={[style, focused && focusedStyle]}
    >
      {typeof children === 'function' ? children(focused) : children}
    </Pressable>
  );
}
