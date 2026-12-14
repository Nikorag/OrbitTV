/**
 * A Settings page can drill one level deeper than the left-hand menu (a source's own page). While one is open it
 * registers here, and the app's Back handler asks it first, so Back/Esc steps out of the drill-down before it
 * steps back up the menus.
 */
let handler: (() => boolean) | null = null;
export const settingsNav = {
  set(h: (() => boolean) | null) { handler = h; },
  /** Returns true if it consumed Back. */
  back(): boolean { return handler ? handler() : false; },
};
