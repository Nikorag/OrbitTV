/**
 * Who is allowed to make picture and sound, and when.
 *
 * Orbit has two long-lived players (live TV in liveStream, library video in vodSession). They outlive every screen on
 * purpose, so a channel can carry on in the preview window and a film can wait, parked, behind the menu. That also
 * means no screen's unmount stops them, so the rule that nothing plays while the app is not in front has to live with
 * the players themselves, not with whichever screen happens to be showing:
 *
 *  - background(): the app left the screen (Home, another app, the activity being closed). Every player is silenced
 *    and stays silent. Anything that asks a player to start while the app is away (a retry timer, a stream error
 *    falling back to another stream, a video that finishes loading, a late network reply) is remembered, not played.
 *  - foregrounded(): the app is in front again. Each player picks up what it was last asked to do.
 *  - shutdown(): the screen tree is gone for good (the activity was destroyed) although the JavaScript runtime may live
 *    on. Players are emptied and released so nothing holds a decoder, a socket or audio focus without a UI.
 *
 * Every call is safe to repeat. Kept free of React and React Native so it can be unit tested; App wires it to AppState.
 */
export type PlaybackMember = {
  /** Stop picture and sound now and start nothing until resume(). */
  suspend(): void;
  /** Carry on with whatever was last asked for. */
  resume(): void;
  /** Stop for good and let go of the player. */
  shutdown(): void;
};

const members = new Set<PlaybackMember>();
const leaving = new Set<() => void>();
let foreground = true;

const each = (fn: (m: PlaybackMember) => void) => members.forEach((m) => { try { fn(m); } catch { /* one player failing must not leave the others running */ } });

export const playbackLifecycle = {
  /** False from the moment the app leaves the screen until it is back in front. */
  get foreground() { return foreground; },
  register(m: PlaybackMember) { members.add(m); },
  /** Run `fn` just before the players are silenced (to save a resume position while it can still be read). Returns the remover. */
  onBackground(fn: () => void): () => void {
    leaving.add(fn);
    return () => void leaving.delete(fn);
  },
  background() {
    if (!foreground) return;
    foreground = false;
    leaving.forEach((fn) => { try { fn(); } catch { /* reporting progress is best effort */ } });
    each((m) => m.suspend());
  },
  foregrounded() {
    if (foreground) return;
    foreground = true;
    each((m) => m.resume());
  },
  /** Bring the players in line with where the app is right now (used when the screen tree mounts). */
  sync(inFront: boolean) {
    if (inFront) this.foregrounded();
    else this.background();
  },
  shutdown() {
    each((m) => m.shutdown());
  },
};
