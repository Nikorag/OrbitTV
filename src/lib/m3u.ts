import { proxied } from './proxy';
export type LiveChannel = {
  /** Stable id: tvg-id when present, otherwise the stream URL. */
  id: string;
  tvgId?: string;
  name: string;
  /** Channel number from tvg-chno, or playlist order (1-based). */
  num: number;
  group: string;
  logo?: string;
  url: string;
  /** Source (see sources.ts) this entry came from. Stamped after parsing; the primary stream's source in a muxed channel. */
  src?: string;
  /** `tvg-country` / `tvg-language` from the playlist, used only to keep look-alike channels apart when muxing. */
  country?: string;
  lang?: string;
  /**
   * Muxed channels only: every playback stream of this logical channel, preferred first (`streams[0]` is `url`).
   * Left undefined for the usual one-stream channel, so a 60,000-channel playlist carries no extra objects.
   */
  streams?: StreamRef[];
  /** Muxed channels only: the ids this channel used to have, so favourites saved under any of them still find it. */
  aliases?: string[];
};

/** One way to play a channel: a playlist entry from one source. Identity (the channel) is separate from this. */
export type StreamRef = {
  sourceId: string;
  /** The entry's own id in its playlist (what favourites used to be saved under). */
  id: string;
  url: string;
  /** The entry's name in that playlist (often shows quality: "BBC One HD"). */
  name: string;
  /** The entry's tvg-id, so the guide can be looked up for any of a channel's streams. */
  tvgId?: string;
};

function attrs(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([\w-]+)="([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) out[m[1].toLowerCase()] = m[2];
  return out;
}

/** Parse an extended M3U playlist (#EXTINF entries followed by a stream URL). */
export function parseM3U(text: string): LiveChannel[] {
  const channels: LiveChannel[] = [];
  let pending: { attrs: Record<string, string>; name: string; group?: string } | null = null;

  // Walk the text line by line rather than splitting it: a 60,000-channel playlist is ~10 MB, and split() would
  // allocate every line up front.
  for (let pos = 0; pos < text.length; ) {
    let eol = text.indexOf('\n', pos);
    if (eol < 0) eol = text.length;
    const line = text.slice(pos, eol).trim();
    pos = eol + 1;
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      // #EXTINF:-1 tvg-id="x" group-title="News",Channel Name
      const comma = findNameComma(line);
      const head = comma >= 0 ? line.slice(8, comma) : line.slice(8);
      const name = comma >= 0 ? line.slice(comma + 1).trim() : '';
      pending = { attrs: attrs(head), name };
    } else if (line.startsWith('#EXTGRP:')) {
      if (pending) pending.group = line.slice(8).trim();
    } else if (line.startsWith('#')) {
      continue;
    } else if (pending) {
      const a = pending.attrs;
      const idx = channels.length + 1;
      const chno = parseInt(a['tvg-chno'] ?? a['channel-number'] ?? '', 10);
      channels.push({
        id: line,
        tvgId: a['tvg-id'] || undefined,
        name: pending.name || a['tvg-name'] || `Channel ${idx}`,
        num: Number.isFinite(chno) ? chno : idx,
        group: a['group-title'] || pending.group || 'Other',
        logo: a['tvg-logo'] ? proxied(a['tvg-logo']) : undefined,
        url: proxied(line),
        ...(a['tvg-country'] ? { country: a['tvg-country'].toLowerCase() } : {}),
        ...(a['tvg-language'] ? { lang: a['tvg-language'].toLowerCase() } : {}),
      });
      pending = null;
    }
  }
  return channels;
}

/** The comma that separates attributes from the display name (ignoring commas inside quotes). */
function findNameComma(line: string): number {
  let inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQuote = !inQuote;
    else if (c === ',' && !inQuote) return i;
  }
  return -1;
}

/** The guide address(es) a playlist advertises on its `#EXTM3U x-tvg-url="..."` header line (comma separated), or []. */
export function m3uGuideUrls(text: string): string[] {
  const end = text.indexOf('\n');
  const head = (end < 0 ? text : text.slice(0, end)).trim();
  if (!head.startsWith('#EXTM3U')) return [];
  const a = attrs(head);
  return (a['x-tvg-url'] ?? a['url-tvg'] ?? '').split(',').map((u) => u.trim()).filter((u) => /^https?:\/\//i.test(u));
}

/** Stamp every channel with the source it came from (they are freshly parsed, so this mutates them). */
export function tagSource(channels: LiveChannel[], sourceId: string): LiveChannel[] {
  for (const c of channels) c.src = sourceId;
  return channels;
}
