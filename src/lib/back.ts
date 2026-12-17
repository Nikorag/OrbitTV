import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

/**
 * The one place the remote's Back button is decided.
 *
 * React Native asks Back listeners in the reverse of the order they were added, and a listener added from an effect is
 * added again every time that effect re-runs. With each screen, dialog and the app shell holding its own listener, who
 * got Back first depended on which of them had re-rendered most recently: starting a film re-registered the shell's
 * listener after the player's, so Back popped the player without the player ever hearing about it (and its video
 * carried on with no screen). Here every handler says what kind of thing it is, and Back always goes to the innermost
 * kind first, whatever rendered when:
 *
 *   overlay (dialogs, menus over a screen) > player > screen (a screen's own sub-pages) > app (the shell's rules)
 *
 * Within one level the most recently mounted handler is asked first. A handler returns false to pass Back on.
 */
export const BACK = { app: 0, screen: 1, player: 2, overlay: 3 } as const;
export type BackLevel = (typeof BACK)[keyof typeof BACK];

type Entry = { level: BackLevel; seq: number; fn: () => boolean | void };
const entries: Entry[] = [];
let seq = 0;
let sub: { remove(): void } | null = null;

/** Offer Back to the handlers, innermost first. Returns false when nobody took it (the platform then leaves the app). */
export function dispatchBack(): boolean {
  const order = [...entries].sort((a, b) => b.level - a.level || b.seq - a.seq);
  for (const e of order) if (e.fn() !== false) return true;
  return false;
}

/** Register a handler; returns the function that removes it. Prefer `useBack` in components. */
export function addBackHandler(level: BackLevel, fn: () => boolean | void): () => void {
  const entry: Entry = { level, seq: ++seq, fn };
  entries.push(entry);
  // One platform listener, held only while something wants Back.
  if (!sub) sub = BackHandler.addEventListener('hardwareBackPress', dispatchBack);
  return () => {
    const i = entries.indexOf(entry);
    if (i >= 0) entries.splice(i, 1);
    if (!entries.length && sub) { sub.remove(); sub = null; }
  };
}

/**
 * Handle Back while this component is mounted (and `enabled`). The handler always sees the latest props and state, and
 * is registered once, so re-rendering never changes who is asked first. Return false to let Back carry on outwards.
 */
export function useBack(level: BackLevel, handler: () => boolean | void, enabled = true) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!enabled) return;
    return addBackHandler(level, () => ref.current());
  }, [level, enabled]);
}
