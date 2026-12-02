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
  const lines = text.split(/\r?\n/);
  let pending: { attrs: Record<string, string>; name: string; group?: string } | null = null;

  for (const raw of lines) {
    const line = raw.trim();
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
        logo: a['tvg-logo'] || undefined,
        url: line,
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
