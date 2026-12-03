/** Xtream Codes providers: build the playlist + guide URLs from server, username and password. */
export type XtreamLogin = { xtreamUrl: string; xtreamUser: string; xtreamPass: string };
export type LiveUrls = { m3uUrl: string; epgUrl: string };

/** Reduce whatever was typed (with or without scheme, /c, /get.php?...) to `http(s)://host[:port]`. */
export function xtreamBase(input: string): string {
  let s = input.trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
  try {
    const u = new URL(s);
    return `${u.protocol}//${u.host}`;
  } catch {
    return '';
  }
}

export const xtreamReady = (s: XtreamLogin) => !!(xtreamBase(s.xtreamUrl) && s.xtreamUser.trim() && s.xtreamPass.trim());

const q = (s: string) => encodeURIComponent(s.trim());

export function xtreamUrls(s: XtreamLogin): LiveUrls {
  const base = xtreamBase(s.xtreamUrl);
  const auth = `username=${q(s.xtreamUser)}&password=${q(s.xtreamPass)}`;
  return { m3uUrl: `${base}/get.php?${auth}&type=m3u_plus&output=m3u8`, epgUrl: `${base}/xmltv.php?${auth}` };
}

/** If a plain playlist URL is an Xtream `get.php` link, the matching guide URL. */
export function guideFromPlaylist(m3uUrl: string): string {
  try {
    const u = new URL(m3uUrl);
    if (!/\/get\.php$/i.test(u.pathname)) return '';
    const user = u.searchParams.get('username'), pass = u.searchParams.get('password');
    if (!user || !pass) return '';
    return `${u.protocol}//${u.host}${u.pathname.replace(/get\.php$/i, 'xmltv.php')}?username=${q(user)}&password=${q(pass)}`;
  } catch {
    return '';
  }
}

/** The playlist and guide to load: chosen source: Xtream login, else the M3U/XMLTV URLs (guide inferred for get.php links). */
export function liveUrls(s: XtreamLogin & LiveUrls & { iptvSource: 'M3U' | 'Xtream' }): LiveUrls {
  if (s.iptvSource === 'Xtream') return xtreamReady(s) ? xtreamUrls(s) : { m3uUrl: '', epgUrl: '' };
  return { m3uUrl: s.m3uUrl.trim(), epgUrl: s.epgUrl.trim() || guideFromPlaylist(s.m3uUrl) };
}
