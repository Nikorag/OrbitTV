import { useEffect, useRef } from 'react';

type TVEvent = { eventType: string; eventKeyAction: number };
type Listener = (e: TVEvent) => void;

export const tvListeners = new Set<Listener>();

/** Web stand-in for the TV remote hook: keyboard keys are mapped to remote events. */
export function useTVEventHandler(handler: Listener) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const l: Listener = (e) => ref.current(e);
    tvListeners.add(l);
    return () => void tvListeners.delete(l);
  }, []);
}
