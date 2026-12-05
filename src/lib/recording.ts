import type { MediaClient, JfLiveChannel, JfProgram, JfTimer } from './jellyfin';
import type { LiveChannel } from './m3u';
import type { EpgProgramme } from './xmltv';

const channelCache = new WeakMap<MediaClient, Promise<JfLiveChannel[]>>();

// '+' is kept (as "plus") so a timeshift channel never matches its parent: "ITV +1" and "ITV1" used to both become "itv1".
export const norm = (s: string) => s.toLowerCase().replace(/\+/g, 'plus').replace(/[^\p{L}\p{N}]/gu, '');
export const normNoHd = (s: string) => norm(s.replace(/\b(hd|uhd|4k|fhd|sd)\b/gi, ''));

/** Find the same channel on the Jellyfin server (matched by name, then channel number). */
export async function findJfChannel(jf: MediaClient, ch: LiveChannel): Promise<JfLiveChannel> {
  let p = channelCache.get(jf);
  if (!p) {
    p = jf.liveChannels();
    p.catch(() => channelCache.delete(jf));
    channelCache.set(jf, p);
  }
  const list = await p;
  if (!list.length) throw new Error('Jellyfin has no Live TV channels. Set up Live TV in the Jellyfin dashboard first.');
  const found =
    list.find((c) => norm(c.Name) === norm(ch.name)) ??
    list.find((c) => normNoHd(c.Name) === normNoHd(ch.name)) ??
    list.find((c) => (c.Number ?? c.ChannelNumber) === String(ch.num));
  if (!found) throw new Error(`Jellyfin doesn't have a channel called "${ch.name}". Use the same playlist in Jellyfin Live TV.`);
  return found;
}

/** Find Jellyfin's own guide entry for an app guide entry (needed to schedule a recording). */
export async function findJfProgram(jf: MediaClient, ch: LiveChannel, prog: EpgProgramme): Promise<JfProgram> {
  const jc = await findJfChannel(jf, ch);
  const list = await jf.livePrograms(jc.Id, prog.start, prog.stop);
  let best: JfProgram | undefined;
  let bestScore = 0;
  for (const j of list) {
    const s = Date.parse(j.StartDate);
    const e = Date.parse(j.EndDate);
    const overlap = Math.min(e, prog.stop) - Math.max(s, prog.start);
    if (overlap <= 0) continue;
    const score = overlap + (norm(j.Name) === norm(prog.title) ? 1e9 : 0);
    if (score > bestScore) { bestScore = score; best = j; }
  }
  if (!best) throw new Error("Jellyfin's guide has nothing for this time. Check Jellyfin has the same guide (XMLTV) data.");
  return best;
}

/**
 * Is this guide entry scheduled to record? 0 = no, 1 = a single recording, 2 = part of a series recording.
 * Timers are matched on channel name, overlapping time and title.
 */
export function recordingState(timers: JfTimer[], ch: LiveChannel, p: EpgProgramme): 0 | 1 | 2 {
  let state: 0 | 1 | 2 = 0;
  for (const t of timers) {
    const tc = t.ChannelName ?? '';
    if (norm(tc) !== norm(ch.name) && normNoHd(tc) !== normNoHd(ch.name)) continue;
    const overlap = Math.min(Date.parse(t.EndDate), p.stop) - Math.max(Date.parse(t.StartDate), p.start);
    if (!(overlap > 0) || norm(t.Name) !== norm(p.title)) continue;
    if (t.SeriesTimerId) return 2;
    state = 1;
  }
  return state;
}
