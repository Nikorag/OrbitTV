import type { LiveChannel } from './m3u';
import { orderStreams } from './mux';
import { streamHealth } from './streamHealth';
import { saveStreamPrefs } from './storage';
import type { StreamRef } from './m3u';

/** The stream a viewer pinned for a channel (`channel id -> stream entry id`), kept across restarts. */
let prefs: Record<string, string> = {};

export const streamPrefs = {
  load(p: Record<string, string>) { prefs = { ...p }; },
  /** Pinned stream id for this channel (found under any of its ids), if any. */
  get(c: LiveChannel): string | undefined {
    const direct = prefs[c.id];
    if (direct) return direct;
    if (c.aliases) for (const a of c.aliases) if (prefs[a]) return prefs[a];
    return undefined;
  },
  set(c: LiveChannel, streamId: string | null) {
    for (const k of [c.id, ...(c.aliases ?? [])]) delete prefs[k];
    if (streamId) prefs[c.id] = streamId;
    saveStreamPrefs(prefs);
  },
};

/** Streams of a channel in the order to try them: the pinned one, then the rest, recently failed ones last. */
export function playOrder(c: LiveChannel, now = Date.now()): StreamRef[] {
  return orderStreams(c, { prefer: streamPrefs.get(c), failed: (u) => streamHealth.isFailing(u, now) });
}

/** What to hand the live player: the first stream to try and the ones to fall back to. */
export function playPlan(c: LiveChannel): { url: string; alternates: string[] } {
  if (!c.streams) return { url: c.url, alternates: [] };
  const [first, ...rest] = playOrder(c);
  return { url: first.url, alternates: rest.map((s) => s.url) };
}
