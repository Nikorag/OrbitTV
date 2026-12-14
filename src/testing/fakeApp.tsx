import React from 'react';
import { AppCtx, AppValue } from '../state/AppState';
import { DEFAULT_SETTINGS } from '../lib/storage';
import type { LiveChannel } from '../lib/m3u';
import { ChannelStore } from '../lib/channelStore';
import type { EpgProgramme } from '../lib/xmltv';

/** Deterministic fixtures for stories and component tests: no network, no storage, no server. */
export const FIXTURE_CHANNELS: LiveChannel[] = ['BBC One', 'BBC Two', 'ITV', 'Channel 4', 'Dave', 'Film4'].map((name, i) => ({
  id: `c${i}`, tvgId: `c${i}`, name, num: i + 1, group: i < 4 ? 'UK' : 'Entertainment', url: `http://example.invalid/${i}.m3u8`,
}));

/** A fixed "now" so programme times never change between runs. */
export const FIXTURE_NOW = Date.UTC(2030, 0, 1, 20, 0, 0);

export const FIXTURE_PROGRAMMES: EpgProgramme[] = [
  { start: FIXTURE_NOW - 30 * 60000, stop: FIXTURE_NOW + 30 * 60000, title: 'Taskmaster', desc: 'Five comedians take on silly tasks.', category: 'Entertainment' },
  { start: FIXTURE_NOW + 30 * 60000, stop: FIXTURE_NOW + 90 * 60000, title: 'The Chase' },
];

export function fakeApp(overrides: Partial<AppValue> = {}): AppValue {
  // channels and store always describe the same playlist: give either one and the other follows
  const store = overrides.store ?? new ChannelStore(overrides.channels ?? FIXTURE_CHANNELS);
  return {
    ready: true,
    settings: { ...DEFAULT_SETTINGS, showClock: 'Off' },
    update: () => {},
    jf: null,
    jfStatus: { kind: 'idle' },
    connectJellyfin: async () => {},
    disconnectJellyfin: () => {},
    home: null,
    homeError: null,
    reloadHome: () => {},
    sources: [],
    sourceStatus: {},
    addSource: (init) => ({ id: 'new', name: 'New', enabled: true, m3uUrl: '', epgUrl: '', ...init }),
    updateSource: () => {},
    removeSource: () => {},
    moveSource: () => {},
    refreshSource: async () => {},
    store,
    channels: store.all,
    epg: null,
    liveStatus: { kind: 'idle' },
    refreshLive: async () => {},
    programmesFor: () => FIXTURE_PROGRAMMES,
    favourites: [],
    toggleFavourite: () => {},
    ...overrides,
  };
}

/** Wrap a story or test in a fake app. */
export function AppFake({ value, children }: { value?: Partial<AppValue>; children: React.ReactNode }) {
  return <AppCtx.Provider value={fakeApp(value)}>{children}</AppCtx.Provider>;
}
