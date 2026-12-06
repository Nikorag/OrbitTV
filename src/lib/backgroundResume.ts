/**
 * What a film does when the app goes to the background and comes back (Home pressed, another input selected).
 * Kept free of React so it can be unit tested.
 *
 * While the app is away the video surface is thrown away and the player holds a stale buffer, so on return the
 * picture stayed frozen on one frame. Pausing on the way out and seeking back to the same spot on the way in
 * makes the player redraw and refill its buffer; playback carries on only if it was playing when the viewer left.
 */
export type BackgroundPlayer = { playing: boolean; currentTime: number; play(): void; pause(): void };

export function backgroundResume(ctl: BackgroundPlayer, opts: { started: () => boolean; onLeave?: (position: number, playing: boolean) => void }) {
  let away: { at: number; playing: boolean } | null = null;
  return {
    /** The app went to the background. Does nothing before the video has started (its resume point is still pending). */
    leave() {
      if (away || !opts.started()) return;
      away = { at: ctl.currentTime, playing: ctl.playing };
      try { ctl.pause(); } catch {}
      opts.onLeave?.(away.at, away.playing);
    },
    /** The app is back in front. */
    back() {
      if (!away) return;
      const { at, playing } = away;
      away = null;
      try {
        ctl.currentTime = at;
        if (playing) ctl.play();
      } catch {}
    },
  };
}
