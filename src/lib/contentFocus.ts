import { createContext, useContext, useState } from 'react';

/**
 * After the user picks something in the side menu, the first focusable element of the new
 * screen should take focus (instead of focus staying on the menu).
 */
export type ContentFocus = { active: boolean; taken: boolean };
export const ContentFocusContext = createContext<{ current: ContentFocus } | null>(null);

/** True for exactly one Focusable per screen mount: the first one to render while `active`. */
export function useClaimContentFocus(enabled = true): boolean {
  const ctx = useContext(ContentFocusContext);
  const [mine] = useState(() => {
    if (!enabled || !ctx || !ctx.current.active || ctx.current.taken) return false;
    ctx.current.taken = true;
    return true;
  });
  return mine;
}
