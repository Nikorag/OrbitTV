import React, { Activity, createContext, useContext, useEffect, useRef } from 'react';

/**
 * One level of the browsing stack: a menu screen, or a detail page opened on top of it.
 *
 * A level that is covered (by a detail page, or by the player) is hidden, not unmounted, so coming Back finds it exactly
 * as it was left: same scroll position, same season tab, same sub-page. While hidden its effects are switched off
 * (React's <Activity>), so its timers, remote-key handlers and Back handlers do nothing until it shows again.
 *
 * It also remembers which element had focus. A hidden view cannot keep focus, and the TV's focus engine does not give
 * it back by itself, so when the level reappears focus is returned to the element the viewer left from (the tile they
 * opened, the button they pressed) instead of landing wherever the platform picks.
 */
type Memory = { /** The element that has, or last had, focus. */ last: { current: any } | null; /** What `last` was when the level was covered. */ saved: { current: any } | null };
const FocusMemoryContext = createContext<Memory | null>(null);

/** For Focusable: call with the element's ref whenever it takes focus. */
export function useFocusMemory(): ((ref: { current: any }) => void) | undefined {
  const mem = useContext(FocusMemoryContext);
  return mem ? (ref) => { mem.last = ref; } : undefined;
}

/** Move D-pad focus to a mounted element (TV: requestTVFocus; browser: focus). */
export function focusElement(node: any) {
  if (!node) return;
  if (typeof node.requestTVFocus === 'function') node.requestTVFocus();
  else node.focus?.();
}

export function FocusLayer({ visible, children }: { visible: boolean; children: React.ReactNode }) {
  const mem = useRef<Memory>({ last: null, saved: null }).current;
  const shown = useRef(false);
  useEffect(() => {
    if (!visible) return;
    // Being covered: note where focus was. (Taken now, because as the level reappears its screen's default focus
    // target may claim focus again before we restore, and that would overwrite `last`.)
    const cover = () => { mem.saved = mem.last; };
    // The first time a level shows, the screen's own preferred focus applies; only a return needs restoring.
    if (!shown.current) { shown.current = true; return cover; }
    // After the views are visible again (a hidden view refuses focus) and their refs are back in place.
    const target = mem.saved;
    const id = setTimeout(() => focusElement(target?.current), 60);
    return () => { clearTimeout(id); cover(); };
  }, [visible, mem]);
  return (
    <Activity mode={visible ? 'visible' : 'hidden'}>
      <FocusMemoryContext.Provider value={mem}>{children}</FocusMemoryContext.Provider>
    </Activity>
  );
}
