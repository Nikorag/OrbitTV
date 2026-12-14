/**
 * Which stream URLs have failed lately, this session only. A channel with several streams tries the ones that failed
 * recently last, so tuning it again goes straight to a stream that works; after the cool-down (or any success) a
 * stream is tried normally again, which is how a recovered source comes back into use by itself.
 */
export const FAIL_COOLDOWN_MS = 10 * 60 * 1000;
const failedAt = new Map<string, number>();

export const streamHealth = {
  fail(url: string, now = Date.now()) { failedAt.set(url, now); },
  ok(url: string) { failedAt.delete(url); },
  isFailing(url: string, now = Date.now()): boolean {
    const t = failedAt.get(url);
    if (t === undefined) return false;
    if (now - t >= FAIL_COOLDOWN_MS) { failedAt.delete(url); return false; }
    return true;
  },
  reset() { failedAt.clear(); },
};
