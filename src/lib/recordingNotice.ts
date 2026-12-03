import type { JfTimer } from './jellyfin';
import type { LiveChannel } from './m3u';
import { norm } from './recording';
import { sameChannel } from './recordingGuard';
import { windowOf } from './recordingConflicts';

/** How long before a recording's start (padding included) we warn. */
export const LEAD_MS = 2 * 60 * 1000;
/** How often to look at the timers while a live stream is playing. */
export const POLL_MS = 45 * 1000;

const IGNORED = new Set(['Cancelled', 'Completed', 'Error']);
const chanKey = (t: JfTimer) => t.ChannelId ?? norm(t.ChannelName ?? t.Id);

/**
 * A recording on another channel that is about to start (or has started) and, together with the other
 * recordings then running and the stream we are watching, needs more streams than are allowed. Returns the
 * soonest such timer that hasn't been dismissed, or null. Recordings on one channel share a stream, and
 * watching the channel being recorded is always fine.
 */
export function upcomingThreat(timers: JfTimer[], watching: LiveChannel, limit: number, now: number, leadMs: number, dismissed: ReadonlySet<string>): JfTimer | null {
  if (limit <= 0) return null;
  const live = timers.filter((t) => !IGNORED.has(t.Status ?? '') && Number.isFinite(Date.parse(t.StartDate)));
  const cands = live
    .filter((t) => {
      if (dismissed.has(t.Id) || sameChannel(t.ChannelName, watching)) return false;
      const [s, e] = windowOf(t);
      return s <= now + leadMs && e > now;
    })
    .sort((a, b) => windowOf(a)[0] - windowOf(b)[0]);
  for (const t of cands) {
    const moment = Math.max(windowOf(t)[0], now);
    const channels = new Set([chanKey(t)]);
    for (const o of live) {
      if (sameChannel(o.ChannelName, watching)) continue;
      const [s, e] = windowOf(o);
      if (s <= moment && moment < e) channels.add(chanKey(o));
    }
    if (channels.size + 1 > limit) return t;
  }
  return null;
}

/** Text for the notice. */
export function noticeLines(t: JfTimer, watching: LiveChannel, now: number): string[] {
  const start = windowOf(t)[0];
  const mins = Math.max(1, Math.ceil((start - now) / 60000));
  const where = t.ChannelName ? ` on ${t.ChannelName}` : '';
  const head = start > now
    ? `${t.Name} starts recording${where} in ${mins} minute${mins === 1 ? '' : 's'}.`
    : `${t.Name} is recording${where}.`;
  return [head, `Watching ${watching.name} may interrupt it.`];
}
