import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SourcesNav, SourcesScreen } from './SourcesScreen';
import { childrenAt, pageFor } from './iptvRows';
import { settingsNav } from '../lib/settingsNav';
import { AppFake } from '../testing/fakeApp';
import { DEFAULT_SETTINGS, Settings } from '../lib/storage';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppValue } from '../state/AppState';
import type { IptvSource } from '../lib/sources';
import { bigPlaylistsMd } from '../testing/playlistsIndex';

const show = (section: string, settings: Partial<Settings> = {}, update = jest.fn()) => {
  render(<AppFake value={{ settings: { ...DEFAULT_SETTINGS, ...settings }, update }}><SourcesScreen section={section} /></AppFake>);
  return update;
};

const SRC = (o: Partial<IptvSource> = {}): IptvSource => ({ id: 'a', kind: 'm3u', name: 'Home IPTV', enabled: true, m3uUrl: 'https://example.invalid/playlist.m3u', epgUrl: '', ...o });
const showIptv = (value: Partial<AppValue> = {}, page = 'status', navigate?: jest.Mock) => {
  const fns = { addSource: jest.fn((init) => ({ id: 'new', name: 'New', enabled: true, m3uUrl: '', epgUrl: '', ...init })), updateSource: jest.fn(), removeSource: jest.fn(), moveSource: jest.fn(), refreshSource: jest.fn(async () => {}), refreshLive: jest.fn(async () => {}) };
  render(<AppFake value={{ ...fns, ...value }}><SourcesScreen section="iptv" page={page} navigate={navigate} /></AppFake>);
  return fns;
};
const click = (text: string | RegExp) => fireEvent.click(screen.getByText(text));
const type = (v: string) => { fireEvent.change(document.querySelector('input')!, { target: { value: v } }); fireEvent.click(screen.getByRole('button', { name: 'Save' })); };

describe('IPTV sources menu tree', () => {
  it('has Status, Sources and Settings at the top, with Sources > List of sources and Add source > Xtream, M3U and IPTV-org', () => {
    expect(childrenAt([]).map((n) => n.label)).toEqual(['Status', 'Sources', 'Settings']);
    expect(childrenAt(['sources']).map((n) => n.label)).toEqual(['List of sources', 'Add source']);
    expect(childrenAt(['sources', 'add']).map((n) => n.label)).toEqual(['Xtream', 'M3U', 'IPTV-org']);
    expect(childrenAt(['sources', 'add', 'org']).map((n) => n.label)).toEqual(['Countries', 'Regions', 'Languages', 'Categories', 'States and provinces']);
  });
  it('a branch shows its first leaf', () => {
    expect(pageFor([], 'status')).toBe('status');
    expect(pageFor([], 'sources')).toBe('sources/list');
    expect(pageFor(['sources'], 'add')).toBe('sources/add/xtream');
    expect(pageFor(['sources', 'add'], 'org')).toBe('sources/add/org/country');
  });
});

describe('SourcesNav', () => {
  const nav = (props: Partial<React.ComponentProps<typeof SourcesNav>>) => { const f = { onSection: jest.fn(), onCur: jest.fn(), onEnter: jest.fn() }; render(<SourcesNav section="iptv" {...f} {...props} />); return f; };
  it('lists the sections, with IPTV sources marked as a branch that OK enters', () => {
    const f = nav({});
    expect(screen.getByText('Settings')).toBeInTheDocument();
    fireEvent.click(screen.getByText(/IPTV sources/));
    expect(f.onEnter).toHaveBeenCalledWith('iptv');
  });
  it('other sections are not branches', () => {
    const f = nav({ section: 'jellyfin' });
    fireEvent.click(screen.getByText('Playback'));
    expect(f.onEnter).not.toHaveBeenCalled();
  });
  it('inside IPTV sources shows its menu under that title', () => {
    nav({ trail: ['iptv'], cur: 'status' });
    expect(screen.getByText('IPTV sources')).toBeInTheDocument();
    expect(screen.getByText('Status')).toBeInTheDocument();
    expect(screen.getByText(/Sources/, { selector: 'div' })).toBeTruthy();
    expect(screen.queryByText('Playback')).toBeNull();
  });
  it('shows the branch name as the title one level down, and enters branches', () => {
    const f = nav({ trail: ['iptv', 'sources', 'add'], cur: 'xtream' });
    expect(screen.getByText('Add source')).toBeInTheDocument(); // title
    for (const t of ['Xtream', 'M3U']) expect(screen.getByText(t)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/IPTV-org/));
    expect(f.onEnter).toHaveBeenCalledWith('org');
  });
});

describe('Status', () => {
  it('shows the channel lineup and refreshes all sources', () => {
    const f = showIptv({ sources: [SRC()], liveStatus: { kind: 'ok', message: '1650 channels from 2 sources' } }, 'status');
    expect(screen.getByText('Channel lineup')).toBeInTheDocument();
    expect(screen.getByText('1650 channels from 2 sources')).toBeInTheDocument();
    click('Refresh all sources');
    expect(f.refreshLive).toHaveBeenCalled();
  });
});

describe('Settings (IPTV)', () => {
  it('has TMDB, refresh, group by and hide empty; resume last moved to Playback', () => {
    showIptv({}, 'settings');
    for (const t of ['TMDB API key (optional)', 'Refresh playlists', 'Group channels by', 'Hide empty channels']) expect(screen.getByText(t)).toBeInTheDocument();
    expect(screen.queryByText('Resume last channel')).toBeNull();
  });
  it('Playback has Resume last channel', () => {
    render(<AppFake><SourcesScreen section="playback" /></AppFake>);
    expect(screen.getByText('Resume last channel')).toBeInTheDocument();
  });
});

describe('Sources > List of sources', () => {
  it('lists each source in priority order with its status and kind', () => {
    showIptv({
      sources: [SRC(), SRC({ id: 'b', name: 'IPTV-org: Sports', kind: 'iptvorg' }), SRC({ id: 'c', name: 'Old', enabled: false })],
      sourceStatus: { a: { kind: 'ok', channelCount: 1200, lastSuccessAt: Date.now() - 3600_000 }, b: { kind: 'error', message: 'HTTP 404' } },
    }, 'sources/list');
    expect(screen.getByText('1. Home IPTV')).toBeInTheDocument();
    expect(screen.getByText('1200 channels · 1 h ago')).toBeInTheDocument();
    expect(screen.getByText('IPTV-org community playlist')).toBeInTheDocument(); // clearly identified
    expect(screen.getByText('HTTP 404')).toBeInTheDocument();
    expect(screen.getByText('Off')).toBeInTheDocument();
  });
  it('says so when there are none', () => {
    showIptv({}, 'sources/list');
    expect(screen.getByText('No sources yet')).toBeInTheDocument();
  });

  describe('one source', () => {
    const open = (src = SRC(), extra: Partial<AppValue> = {}) => {
      const f = showIptv({ sources: [src, SRC({ id: 'b', name: 'Second' })], sourceStatus: { a: { kind: 'ok', channelCount: 10, lastSuccessAt: Date.now() - 120_000 } }, ...extra }, 'sources/list');
      click(`1. ${src.name}`);
      return f;
    };
    it('shows the regular properties: enabled, priority, URL, guide, refresh, status, last refresh, remove', () => {
      open();
      for (const t of ['Enabled', 'Priority', 'Playlist URL (M3U)', 'Guide URL (XMLTV)', 'Refresh this source', 'Status', 'Last refreshed', 'Remove source']) expect(screen.getByText(t)).toBeInTheDocument();
      expect(screen.getByText('1 of 2')).toBeInTheDocument();
      expect(screen.getByText('2 min ago')).toBeInTheDocument();
    });
    it('enables and disables without removing', () => { const f = open(); click('Enabled'); expect(f.updateSource).toHaveBeenCalledWith('a', { enabled: false }); });
    it('renames', () => { const f = open(); click('Name'); type('Lounge'); expect(f.updateSource).toHaveBeenCalledWith('a', { name: 'Lounge' }); });
    it('changes priority: only offers the moves that are possible', () => {
      const f = open();
      expect(screen.queryByText('Move up (higher priority)')).toBeNull();
      click('Move down (lower priority)');
      expect(f.moveSource).toHaveBeenCalledWith('a', 1);
    });
    it('refreshes just this source', () => { const f = open(); click('Refresh this source'); expect(f.refreshSource).toHaveBeenCalledWith('a'); });
    it('shows a source-specific error', () => {
      open(SRC(), { sourceStatus: { a: { kind: 'error', message: 'HTTP 503', lastError: 'HTTP 503', channelCount: 10 } } });
      expect(screen.getByText('Last error')).toBeInTheDocument();
    });
    it('asks twice before removing', () => {
      const f = open();
      click('Remove source');
      expect(f.removeSource).not.toHaveBeenCalled();
      click('Press OK again to remove this source');
      expect(f.removeSource).toHaveBeenCalledWith('a');
    });
    it('shows the Xtream fields for an Xtream source, masking the password', () => {
      open(SRC({ kind: 'xtream', name: 'Prov', xtreamUrl: 'http://p.invalid', xtreamUser: 'bob', xtreamPass: 'secret' }));
      for (const t of ['Xtream server', 'Xtream username', 'Xtream password']) expect(screen.getByText(t)).toBeInTheDocument();
      expect(screen.queryByText('Playlist URL (M3U)')).toBeNull();
      expect(screen.queryByText('secret')).toBeNull();
    });
    it('Back steps out of the source to the list before the menus see it', () => {
      showIptv({ sources: [SRC()] }, 'sources/list');
      expect(settingsNav.back()).toBe(false);
      click('1. Home IPTV');
      let consumed = false;
      act(() => { consumed = settingsNav.back(); });
      expect(consumed).toBe(true);
      expect(screen.getByText('1. Home IPTV')).toBeInTheDocument();
      expect(settingsNav.back()).toBe(false);
    });
  });
});

describe('Sources > Add source', () => {
  it('Xtream: collects the login, then adds the provider and shows the list', () => {
    const navigate = jest.fn();
    const f = showIptv({}, 'sources/add/xtream', navigate);
    expect(screen.getByText('Fill in the server, username and password first.')).toBeInTheDocument();
    click('Xtream server'); type('http://p.invalid:8080');
    click('Xtream username'); type('bob');
    click('Xtream password'); type('pw');
    expect(screen.queryByText('••••••••')).not.toBeNull();
    click('Add provider');
    expect(f.addSource).toHaveBeenCalledWith({ kind: 'xtream', name: 'Xtream provider', xtreamUrl: 'http://p.invalid:8080', xtreamUser: 'bob', xtreamPass: 'pw' });
    expect(navigate).toHaveBeenCalledWith(['sources'], 'list');
  });
  it('M3U: adds a playlist with an optional guide', () => {
    const navigate = jest.fn();
    const f = showIptv({}, 'sources/add/m3u', navigate);
    click('Playlist URL (M3U)'); type('https://example.invalid/uk.m3u');
    click('Guide URL (XMLTV, optional)'); type('https://example.invalid/g.xml');
    click('Add playlist');
    expect(f.addSource).toHaveBeenCalledWith({ kind: 'm3u', name: 'example.invalid · uk', m3uUrl: 'https://example.invalid/uk.m3u', epgUrl: 'https://example.invalid/g.xml' });
    expect(navigate).toHaveBeenCalledWith(['sources'], 'list');
  });
  it('M3U: will not add without a real address', () => {
    const f = showIptv({}, 'sources/add/m3u');
    click('Add playlist');
    expect(f.addSource).not.toHaveBeenCalled();
  });
});

describe('Sources > Add source > IPTV-org', () => {
  const serveIndex = (extra: number) => { globalThis.fetch = jest.fn(async () => ({ ok: true, status: 200, arrayBuffer: async () => { const b = Buffer.from(bigPlaylistsMd(extra), 'utf8'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } })) as unknown as typeof fetch; };
  beforeEach(async () => { await AsyncStorage.clear(); serveIndex(10); });
  const browse = async (kind: string, value: Partial<AppValue> = {}) => { const f = showIptv(value, `sources/add/org/${kind}`); await screen.findByText(/playlists · updated/); return f; };

  it('lists a kind of preset from the upstream catalogue', async () => {
    await browse('region');
    expect(screen.getByText('Europe')).toBeInTheDocument();
    expect(screen.queryByText('Africa ')).toBeNull();
  });
  it('adds several presets, each as its own source', async () => {
    const f = await browse('category');
    fireEvent.click(screen.getByText('Sports'));
    fireEvent.click(screen.getByText('Kids'));
    expect(f.addSource).toHaveBeenCalledWith({ kind: 'iptvorg', name: 'IPTV-org: Sports', m3uUrl: 'https://iptv-org.github.io/iptv/categories/sports.m3u', preset: { kind: 'category', key: 'sports' } });
    expect(f.addSource).toHaveBeenCalledWith({ kind: 'iptvorg', name: 'IPTV-org: Kids', m3uUrl: 'https://iptv-org.github.io/iptv/categories/kids.m3u', preset: { kind: 'category', key: 'kids' } });
  });
  it('finds a country by search and shows its flag', async () => {
    const f = await browse('country');
    click('Search'); type('united k');
    fireEvent.click(await screen.findByText((t) => t.includes('🇬🇧')));
    expect(screen.queryByText((t) => t.includes('France'))).toBeNull();
    expect(f.addSource).toHaveBeenCalledWith(expect.objectContaining({ name: 'IPTV-org: United Kingdom', m3uUrl: 'https://iptv-org.github.io/iptv/countries/uk.m3u' }));
  });
  it('marks presets already added and removes them on a second press', async () => {
    const f = await browse('category', { sources: [SRC({ id: 'x', kind: 'iptvorg', name: 'IPTV-org: Sports', preset: { kind: 'category', key: 'sports' } })] });
    fireEvent.click(screen.getByText('✓ Sports'));
    expect(f.removeSource).toHaveBeenCalledWith('x');
    expect(f.addSource).not.toHaveBeenCalled();
  });
  it('pages long lists instead of showing them all', async () => {
    serveIndex(60);
    await browse('category');
    await screen.findByText('Show more (', { exact: false });
    expect(screen.getAllByText(/Add$/).length).toBeLessThanOrEqual(30);
  });
  it('says so when the upstream list cannot be loaded, with a retry', async () => {
    globalThis.fetch = jest.fn(async () => { throw new Error('offline'); }) as unknown as typeof fetch;
    showIptv({}, 'sources/add/org/category');
    expect(await screen.findByText('offline')).toBeInTheDocument();
  });
});

describe('SourcesScreen: Jellyfin', () => {
  it('shows the saved server and user', () => {
    show('jellyfin', { jfUrl: 'http://192.168.1.10:8096', jfUser: 'jamie' });
    expect(screen.getByText('http://192.168.1.10:8096')).toBeInTheDocument();
    expect(screen.getByText('jamie')).toBeInTheDocument();
  });
  it('opens the editor for the server address', () => {
    show('jellyfin');
    fireEvent.click(screen.getByText('Server address'));
    expect(screen.getByText('Jellyfin server address')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });
});

describe('Breadcrumb', () => {
  it('shows where you are, from Settings down', () => {
    showIptv({}, 'sources/add/org/country');
    const bar = screen.getByText('Countries').parentElement!;
    expect(bar.textContent).toBe('Settings›IPTV sources›Sources›Add source›IPTV-org›Countries');
  });
  it('shows a plain section under Settings', () => {
    render(<AppFake><SourcesScreen section="playback" /></AppFake>);
    expect(screen.getByText('Playback').parentElement!.textContent).toBe('Settings›Playback');
  });
  it('adds the source\'s name when one is open', () => {
    showIptv({ sources: [SRC()] }, 'sources/list');
    click('1. Home IPTV');
    expect(screen.getAllByText('Home IPTV')[0].parentElement!.textContent).toBe('Settings›IPTV sources›Sources›List of sources›Home IPTV');
  });
});

describe('Set up from your phone', () => {
  const g = globalThis as { ZontoLauncher?: unknown };
  const start = jest.fn(async (_page: string, _saved: (b: string) => void) => 'http://192.168.1.9:5000/?t=x');
  afterEach(() => { delete g.ZontoLauncher; });
  it('is not offered where nothing can host the page', () => {
    show('jellyfin');
    expect(screen.queryByText('Set up from your phone')).toBeNull();
  });
  it('comes first wherever something long has to be typed, and nowhere else', () => {
    g.ZontoLauncher = { phoneSetup: { start, stop: () => {} } };
    for (const s of ['jellyfin', 'upcoming']) { show(s); expect(screen.getByText('Set up from your phone')).toBeInTheDocument(); cleanup(); }
    for (const p of ['status', 'sources/list', 'sources/add/xtream', 'sources/add/m3u']) { showIptv({}, p); expect(screen.getByText('Set up from your phone')).toBeInTheDocument(); cleanup(); }
    for (const s of ['playback', 'display', 'about']) { show(s); expect(screen.queryByText('Set up from your phone')).toBeNull(); cleanup(); }
    showIptv({}, 'settings');
    expect(screen.queryByText('Set up from your phone')).toBeNull();
  });
  it('shows the code when chosen', async () => {
    g.ZontoLauncher = { phoneSetup: { start, stop: () => {} } };
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: { getRandomValues: (b: Uint8Array) => b.fill(5) } });
    showIptv({}, 'sources/add/m3u');
    fireEvent.click(screen.getByText('Set up from your phone'));
    expect(await screen.findByText(/Works once, for the next/)).toBeInTheDocument();
    expect(start.mock.calls[0][0]).toContain('Orbit TV setup');
  });
});
