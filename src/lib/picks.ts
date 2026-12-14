import { categoryFor } from './artwork';
import type { LiveChannel } from './m3u';
import type { EpgProgramme } from './xmltv';

const MIN = 60000;

export type LivePick = { c: LiveChannel; p: EpgProgramme; score: number };

/**
 * "What to watch now": scores every programme airing at the moment and returns the best few.
 * Favourite channels and the channel you last watched rank higher, shows that have just started beat
 * ones about to end, longer programmes (films) and ones with a description get a lift, and news is
 * nudged down outside the evening bulletins. One entry per title so repeats don't crowd the row.
 */
const byScore = (a: LivePick, b: LivePick) => b.score - a.score || Number(a.c.num) - Number(b.c.num);

export function pickLive(opts: {
  channels: readonly LiveChannel[];
  programmesFor: (c: LiveChannel) => EpgProgramme[];
  favourites: string[];
  lastChannelId?: string;
  now?: number;
  limit?: number;
}): LivePick[] {
  const { channels, programmesFor, favourites, lastChannelId, now = Date.now(), limit = 4 } = opts;
  const hour = new Date(now).getHours();
  const evening = hour >= 18 && hour < 23;
  const favSet = new Set(favourites);
  let out: LivePick[] = [];
  // Only the best few hundred candidates are kept, so a 60,000-channel guide never builds a 60,000-item list.
  const KEEP = 300;
  const trim = () => { out.sort(byScore); out = out.slice(0, KEEP); };
  for (const c of channels) {
    const p = programmesFor(c).find((x) => x.start <= now && now < x.stop);
    if (!p || !p.title || /^(no data|unknown|closedown)/i.test(p.title)) continue;
    let score = 0;
    if (favSet.has(c.id)) score += 4;
    if (lastChannelId && (c.id === lastChannelId || c.aliases?.includes(lastChannelId))) score += 1.5;
    const left = (p.stop - now) / MIN;
    const sinceStart = (now - p.start) / MIN;
    if (left < 8) score -= 3;
    else if (sinceStart <= 12) score += 2;
    else if (left > 25) score += 0.5;
    if (p.stop - p.start >= 80 * MIN) score += 1;
    if (p.desc) score += 1;
    const cat = categoryFor(p, c);
    if (cat === 'news' && !(hour >= 17 && hour < 20)) score -= 1.5;
    if (cat === 'kids' && (hour >= 20 || hour < 6)) score -= 2;
    if (cat === 'entertainment' && evening) score += 0.5;
    if (cat === 'sport' && favSet.has(c.id)) score += 1;
    out.push({ c, p, score });
    if (out.length >= KEEP * 4) trim();
  }
  out.sort(byScore);
  const seen = new Set<string>();
  const picks: LivePick[] = [];
  for (const x of out) {
    // Letters and digits of any script: a Latin-only key made every Arabic, Cyrillic or CJK title the same (empty) one.
    const key = x.p.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') || `id:${x.c.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    picks.push(x);
    if (picks.length >= limit) break;
  }
  return picks;
}
