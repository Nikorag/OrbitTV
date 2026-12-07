// hls.js loader built on fetch(). The default XHR loader never completes fragment downloads on Vega
// (playlists load, segments hang with no error), while fetch() and onload-style XHR work.
const now = () => Date.now();
const log = (...a: any[]) => console.log('[FetchLoader]', ...a);

export class FetchLoader {
  context: any = null;
  stats: any;
  private callbacks: any = null;
  private done = false;

  constructor(_config?: any) {
    this.stats = {
      aborted: false, loaded: 0, retry: 0, total: 0, chunkCount: 0, bwEstimate: 0,
      loading: { start: 0, first: 0, end: 0 },
      parsing: { start: 0, end: 0 },
      buffering: { start: 0, first: 0, end: 0 },
    };
  }

  destroy() { this.callbacks = null; this.context = null; }

  abort() {
    if (this.done) return;
    this.stats.aborted = true;
    this.done = true;
    this.callbacks?.onAbort?.(this.stats, this.context, null);
  }

  load(context: any, config: any, callbacks: any) {
    this.context = context;
    this.callbacks = callbacks;
    this.done = false;
    const s = this.stats;
    s.loading.start = now();
    log('load', context.type, context.responseType, String(context.url).split('?')[0].split('/').slice(-2).join('/'));
    const init: any = { method: 'GET' };
    if (context.headers) init.headers = context.headers;
    if (context.rangeStart !== undefined && context.rangeEnd !== undefined) {
      init.headers = { ...(init.headers || {}), Range: `bytes=${context.rangeStart}-${context.rangeEnd - 1}` };
    }
    let timer: any = null;
    const timeoutMs = config?.timeout || 20000;
    timer = setTimeout(() => {
      if (this.done) return;
      this.done = true;
      log('timeout', context.type);
      callbacks.onTimeout?.(s, context, null);
    }, timeoutMs);
    fetch(context.url, init)
      .then(async (r) => {
        if (this.done) return;
        s.loading.first = Math.max(now(), s.loading.start);
        if (!(r.status >= 200 && r.status < 300)) {
          this.done = true; clearTimeout(timer);
          log('http error', r.status);
          callbacks.onError({ code: r.status, text: r.statusText }, context, r, s);
          return;
        }
        const data: any = context.responseType === 'arraybuffer' ? await r.arrayBuffer() : await r.text();
        if (this.done) return;
        this.done = true; clearTimeout(timer);
        s.loading.end = Math.max(now(), s.loading.first);
        s.loaded = s.total = typeof data === 'string' ? data.length : data.byteLength;
        log('ok', context.type, s.loaded, now() - s.loading.start, 'ms');
        callbacks.onSuccess({ url: r.url || context.url, data, code: r.status }, s, context, r);
      })
      .catch((e) => {
        log('caught', String(e?.message ?? e), e?.stack ? String(e.stack).slice(0, 500) : '', 'done', this.done);
        if (this.done) return;
        this.done = true; clearTimeout(timer);
        log('fetch failed', String(e?.message ?? e));
        callbacks.onError({ code: 0, text: String(e?.message ?? e) }, context, null, s);
      });
  }

  getCacheAge() { return null; }
  getResponseHeader(_name: string) { return null; }
}
