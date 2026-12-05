import { gunzipSync, strFromU8 } from 'fflate';

export type EpgProgramme = {
  start: number; stop: number; title: string; desc?: string; category?: string;
  /** Episode title (`<sub-title>`) and numbers (`<episode-num>`), when the guide has them. */
  subTitle?: string; season?: number; episode?: number;
};

/**
 * Season and episode from an `<episode-num>` value. `xmltv_ns` is zero-based "3.14.0/1" (season.episode.part);
 * `onscreen` is human text like "S04E15" or "S4 E15". Anything else (dd_progid, series ids) gives nothing.
 */
export function parseEpisodeNum(system: string | undefined, text: string): { season?: number; episode?: number } {
  const t = text.trim();
  if ((system ?? '').toLowerCase() === 'xmltv_ns') {
    const [s, e] = t.split('.');
    const season = parseInt(s, 10), episode = parseInt(e, 10);
    return { season: Number.isNaN(season) ? undefined : season + 1, episode: Number.isNaN(episode) ? undefined : episode + 1 };
  }
  const m = /S\s*(\d{1,3})\s*[-. ]?\s*E\s*(\d{1,4})/i.exec(t);
  return m ? { season: +m[1], episode: +m[2] } : {};
}
/** XMLTV channel id -> programmes sorted by start time. */
export type EpgData = {
  fetchedAt: number;
  byChannel: Record<string, EpgProgramme[]>;
  /** lower-cased display-name -> XMLTV channel id, for playlists without tvg-id. */
  names: Record<string, string>;
};

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function decodeEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : m;
      }
      return ENTITIES[e] ?? m;
    });
}

/** XMLTV time: "20261130120000 +0100" (offset optional, default UTC). Returns epoch ms. */
export function parseXmltvTime(s: string): number {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-]\d{4})?/.exec(s.trim());
  if (!m) return NaN;
  const [, y, mo, d, h, mi, sec = '00', tz = '+0000'] = m;
  const utc = Date.UTC(+y, +mo - 1, +d, +h, +mi, +sec);
  const sign = tz[0] === '-' ? -1 : 1;
  const off = sign * (parseInt(tz.slice(1, 3), 10) * 60 + parseInt(tz.slice(3, 5), 10)) * 60000;
  return utc - off;
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

type ParseOpts = {
  /** Only keep programmes that end after this and start before `until` (epoch ms). */
  from: number;
  until: number;
  /** If provided, only keep programmes whose channel id is in this set. */
  wanted?: Set<string>;
};

/**
 * Parse an XMLTV guide.
 *
 * Big guides (10 MB+) used to take minutes on slow TV hardware because a regex was run over the whole
 * string for every programme. Instead, walk the text with indexOf and run the small regexes only on
 * each element's own (short) substring.
 */
export async function parseXmltv(xml: string, opts: ParseOpts): Promise<EpgData> {
  const byChannel: Record<string, EpgProgramme[]> = {};
  const names: Record<string, string> = {};

  // channels
  let pos = 0;
  for (;;) {
    const i = xml.indexOf('<channel ', pos);
    if (i < 0) break;
    const j = xml.indexOf('</channel>', i);
    if (j < 0) break;
    pos = j + 10;
    const chunk = xml.substring(i, j);
    const id = /id="([^"]*)"/.exec(chunk)?.[1];
    if (!id) continue;
    const dn = /<display-name[^>]*>([\s\S]*?)<\/display-name>/g;
    let d: RegExpExecArray | null;
    while ((d = dn.exec(chunk))) names[decodeEntities(d[1]).trim().toLowerCase()] = decodeEntities(id);
  }

  // programmes
  let n = 0;
  pos = 0;
  for (;;) {
    const i = xml.indexOf('<programme', pos);
    if (i < 0) break;
    const j = xml.indexOf('</programme>', i);
    if (j < 0) break;
    pos = j + 12;
    if (++n % 500 === 0) await tick(); // keep the app responsive while a big guide is read
    const chunk = xml.substring(i, j);
    const gt = chunk.indexOf('>');
    if (gt < 0) continue;
    const a = chunk.substring(0, gt);
    const channel = /channel="([^"]*)"/.exec(a)?.[1];
    const startS = /start="([^"]*)"/.exec(a)?.[1];
    const stopS = /stop="([^"]*)"/.exec(a)?.[1];
    if (!channel || !startS || !stopS) continue;
    const start = parseXmltvTime(startS);
    const stop = parseXmltvTime(stopS);
    if (!(stop > opts.from) || !(start < opts.until)) continue;
    const id = decodeEntities(channel);
    if (opts.wanted && !opts.wanted.has(id)) continue;
    const body = chunk.substring(gt + 1);
    const title = /<title[^>]*>([\s\S]*?)<\/title>/.exec(body)?.[1];
    const desc = /<desc[^>]*>([\s\S]*?)<\/desc>/.exec(body)?.[1];
    const category = /<category[^>]*>([\s\S]*?)<\/category>/.exec(body)?.[1];
    const subTitle = /<sub-title[^>]*>([\s\S]*?)<\/sub-title>/.exec(body)?.[1];
    let season: number | undefined, episode: number | undefined;
    for (const m of body.matchAll(/<episode-num([^>]*)>([\s\S]*?)<\/episode-num>/g)) {
      const r = parseEpisodeNum(/system="([^"]*)"/.exec(m[1])?.[1], decodeEntities(m[2]));
      if (r.season !== undefined && r.episode !== undefined) { season = r.season; episode = r.episode; break; }
    }
    (byChannel[id] ??= []).push({
      start,
      stop,
      title: title ? decodeEntities(title).trim() : 'Untitled',
      desc: desc ? decodeEntities(desc).trim() : undefined,
      category: category ? decodeEntities(category).trim() : undefined,
      ...(subTitle ? { subTitle: decodeEntities(subTitle).trim() } : {}),
      ...(season !== undefined ? { season, episode } : {}),
    });
  }
  for (const list of Object.values(byChannel)) list.sort((x, y) => x.start - y.start);
  return { fetchedAt: Date.now(), byChannel, names };
}

/** How long a playlist or guide download may take before it is abandoned (a dead server otherwise hangs "Loading…" for ever). */
export const FETCH_TIMEOUT_MS = 600_000;

/** Download a URL as text, transparently handling gzip (.xml.gz). Gives up after `timeoutMs`. */
export async function fetchText(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<string> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf[0] === 0x1f && buf[1] === 0x8b) return strFromU8(gunzipSync(buf));
    return strFromU8(buf);
  } catch (e) {
    if (ctl.signal.aborted) throw new Error('The server took too long to respond');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
