import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../state/AppState';
import { listRequests, SeerrRequestRow, SeerrResult, seerrDetails, seerrReady } from './seerr';

export type MyRequest = { item: SeerrResult; label: string };

/** What to show under a request: its approval state until it is being processed or available. */
export function requestLabel(r: SeerrRequestRow): string {
  if (r.state === 'Declined') return 'Declined';
  if (r.state === 'Pending') return 'Awaiting approval';
  if (r.mediaStatus === 5) return 'Available';
  if (r.mediaStatus === 4) return 'Partly available';
  if (r.mediaStatus === 3) return 'Processing';
  return 'Approved';
}

let cache: { key: string; at: number; data: MyRequest[] } | null = null;

/** The viewer's latest Seerr requests with titles and artwork, cached for a few minutes. */
export function useSeerrRequests(): { requests: MyRequest[]; reload: () => void } {
  const { settings } = useApp();
  const cfg = { url: settings.seerrUrl, key: settings.seerrKey };
  const key = `${cfg.url}|${cfg.key}`;
  const [requests, setRequests] = useState<MyRequest[]>([]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!seerrReady(cfg)) { setRequests([]); return; }
    if (cache && cache.key === key && Date.now() - cache.at < 5 * 60_000 && tick === 0) { setRequests(cache.data); return; }
    let alive = true;
    (async () => {
      const rows = await listRequests(cfg, 10);
      const data = (await Promise.all(rows.map(async (r) => {
        try { return { item: { ...(await seerrDetails(cfg, r.kind, r.tmdbId)), status: Math.max(r.mediaStatus, 2) }, label: requestLabel(r) }; } catch { return null; }
      }))).filter((x): x is MyRequest => !!x);
      cache = { key, at: Date.now(), data };
      if (alive) setRequests(data);
    })().catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);
  const reload = useCallback(() => { cache = null; setTick((t) => t + 1); }, []);
  return { requests, reload };
}
