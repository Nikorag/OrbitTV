/** The TMDB key from Settings, shared by artwork lookups and VOD matching. Kept apart from artwork.ts, which pulls in the app's React state. */
export const tmdbState = { key: '', rejected: false };

/** A TMDB v3 API call with the configured key, or undefined when there is no usable key or the call failed. */
export async function tmdbGet(path: string, params = ''): Promise<unknown | undefined> {
  const { key } = tmdbState;
  if (!key || tmdbState.rejected) return undefined;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const bearer = key.length > 40; // v4 read-access tokens are long JWTs; v3 keys are 32 hex chars
    const q = [params, bearer ? '' : `api_key=${encodeURIComponent(key)}`].filter(Boolean).join('&');
    const res = await fetch(`https://api.themoviedb.org/3${path}${q ? `?${q}` : ''}`, { signal: ctl.signal, ...(bearer ? { headers: { Authorization: `Bearer ${key}` } } : {}) });
    if (res.status === 401) { tmdbState.rejected = true; return undefined; }
    return res.ok ? await res.json() : undefined;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}
