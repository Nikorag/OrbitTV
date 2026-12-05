import { useEffect, useState } from 'react';
import { useApp } from '../state/AppState';
import { ComingData, loadComingSoon } from './arr';

const EMPTY: ComingData = { movies: [], episodes: [], errors: {} };

/** Upcoming films (Radarr) and episodes (Sonarr), loaded in the background and cached. */
export function useComingSoon(): ComingData & { loading: boolean } {
  const { settings } = useApp();
  const { radarrUrl, radarrKey, sonarrUrl, sonarrKey } = settings;
  const [data, setData] = useState<ComingData>(EMPTY);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!(radarrUrl && radarrKey) && !(sonarrUrl && sonarrKey)) { setData(EMPTY); setLoading(false); return; }
    let alive = true;
    setLoading(true);
    loadComingSoon({ url: radarrUrl, key: radarrKey }, { url: sonarrUrl, key: sonarrKey })
      .then((d) => { if (alive) setData(d); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [radarrUrl, radarrKey, sonarrUrl, sonarrKey]);
  return { ...data, loading };
}
