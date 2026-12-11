import { useEffect } from 'react';
import { useApp } from '../state/AppState';
import { buildGuideFeed } from './tvGuide';
import { syncSystemGuide } from './tvGuideNative';

/** Keeps the Fire TV Live tab in step with Orbit's playlist and guide: runs once the channels or guide change. */
export function useTvGuideSync() {
  const { ready, channels, programmesFor, favourites } = useApp();
  useEffect(() => {
    if (!ready || !channels.length) return;
    // Wait for the playlist/guide to settle (a refresh sets channels then the guide) and favourites to stop changing.
    const t = setTimeout(() => { syncSystemGuide(buildGuideFeed({ channels, programmesFor, favourites })); }, 5000);
    return () => clearTimeout(t);
  }, [ready, channels, programmesFor, favourites]);
}
