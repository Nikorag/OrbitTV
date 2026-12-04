/**
 * Browsers refuse to load http:// addresses from an https:// page ("mixed content").
 * When Orbit is served over HTTPS (the Docker image's nginx), plain-http servers are reached through its
 * /proxy/<scheme>/<host>/<path> route instead. On the TV, on a plain-http page or in tests this does nothing.
 */
const HTTP = /^http:\/\/([^/?#]+)(.*)$/i;

export function proxied(url: string): string {
  const loc = (globalThis as { location?: { protocol?: string; origin?: string } }).location;
  if (loc?.protocol !== 'https:' || !loc.origin) return url;
  const m = HTTP.exec(url);
  return m ? `${loc.origin}/proxy/http/${m[1]}${m[2]}` : url;
}

let installed = false;
/** Web only: also route fetch() and XHR (playlist, guide, API calls, HLS segments and manifests with absolute http links). */
export function installProxy(): void {
  const g = globalThis as unknown as { location?: { protocol?: string }; fetch?: typeof fetch; XMLHttpRequest?: typeof XMLHttpRequest };
  if (installed || g.location?.protocol !== 'https:' || !g.fetch || !g.XMLHttpRequest) return;
  installed = true;
  const realFetch = g.fetch.bind(globalThis);
  g.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string') return realFetch(proxied(input), init);
    if (input instanceof URL) return realFetch(proxied(input.href), init);
    return realFetch(input, init);
  }) as typeof fetch;
  const open = g.XMLHttpRequest.prototype.open as (...a: unknown[]) => void;
  g.XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
    return open.call(this, method, proxied(String(url)), ...rest);
  } as typeof XMLHttpRequest.prototype.open;
}
