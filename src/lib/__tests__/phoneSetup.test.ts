import { buildSetupPage as build, parseSetup, parseSetupChanges, SetupTab } from '../phoneSetup';
import { open } from '../setupSeal';
import { DEFAULT_SETTINGS } from '../storage';

describe('parseSetup', () => {
  it('takes known text fields, trimmed', () => {
    expect(parseSetup(JSON.stringify({ jfUrl: ' http://tv:8096 ', radarrUrl: 'http://r' }))).toEqual({ jfUrl: 'http://tv:8096', radarrUrl: 'http://r' });
  });
  it('ignores empty values so a blank key does not wipe the saved one', () => {
    expect(parseSetup(JSON.stringify({ radarrKey: '', radarrUrl: '  ' }))).toEqual({});
  });
  it('ignores unknown fields, non-strings, oversized values and bad JSON', () => {
    expect(parseSetup(JSON.stringify({ heroSource: 'Jellyfin', showClock: 'Off', jfUrl: 5, tmdbKey: 'x'.repeat(2001), __proto__: 'x' }))).toEqual({});
    expect(parseSetup('not json')).toEqual({});
    expect(parseSetup('null')).toEqual({});
  });
});

describe('parseSetupChanges', () => {
  const post = (o: unknown) => parseSetupChanges(JSON.stringify(o));
  it('takes settings from the settings object and sources from the sources list', () => {
    const r = post({ settings: { jfUrl: 'http://tv:8096', radarrKey: '' }, sources: [{ kind: 'm3u', name: '', m3uUrl: 'https://e.invalid/uk.m3u', epgUrl: 'https://e.invalid/g.xml' }] });
    expect(r.settings).toEqual({ jfUrl: 'http://tv:8096' });
    expect(r.sources).toEqual([{ kind: 'm3u', name: 'e.invalid · uk', m3uUrl: 'https://e.invalid/uk.m3u', epgUrl: 'https://e.invalid/g.xml' }]);
  });
  it('takes an Xtream source only with a server, username and password', () => {
    const ok = { kind: 'xtream', name: 'Prov', xtreamUrl: 'http://p.invalid:8080', xtreamUser: 'bob', xtreamPass: 'pw' };
    expect(post({ sources: [ok, { ...ok, xtreamPass: '' }, { ...ok, xtreamUrl: 'ftp://x' }] }).sources).toEqual([{ kind: 'xtream', name: 'Prov', m3uUrl: '', epgUrl: '', xtreamUrl: 'http://p.invalid:8080', xtreamUser: 'bob', xtreamPass: 'pw' }]);
  });
  it('drops sources that are not web addresses, odd kinds, junk, a bad guide address, and caps the count', () => {
    expect(post({ sources: [{ kind: 'm3u', m3uUrl: 'javascript:alert(1)' }, { kind: 'file', m3uUrl: 'https://e.invalid/a.m3u' }, 'x', null] }).sources).toEqual([]);
    expect(post({ sources: [{ kind: 'm3u', m3uUrl: 'https://e.invalid/a.m3u', epgUrl: 'nope' }] }).sources[0].epgUrl).toBe('');
    expect(post({ sources: Array.from({ length: 50 }, () => ({ kind: 'm3u', m3uUrl: 'https://e.invalid/a.m3u' })) }).sources).toHaveLength(20);
  });
  it('still reads the older flat form, and survives bad JSON', () => {
    expect(post({ jfUrl: 'http://tv' }).settings).toEqual({ jfUrl: 'http://tv' });
    expect(parseSetupChanges('nope')).toEqual({ settings: {}, sources: [] });
  });
});

describe('buildSetupPage', () => {
  const key = new Uint8Array(32).fill(7), nonce = new Uint8Array(24).fill(9);
  const buildSetupPage = (current: Parameters<typeof build>[0], sources: Parameters<typeof build>[1] = [], tab?: SetupTab) => build(current, sources, key, nonce, tab);
  /** What the phone can read with the key from the QR code. */
  const inside = (html: string) => JSON.parse(open(key, 'tv', /id="state">([^<]+)</.exec(html)![1])!);

  it('is tabbed: media server, IPTV and requests & artwork', () => {
    const html = buildSetupPage(DEFAULT_SETTINGS);
    for (const t of ['Media server', 'IPTV', 'Requests &amp; artwork']) expect(html).toContain(`>${t}</button>`);
    expect(html).toContain('role="tablist"');
    expect(html.match(/role="tabpanel"/g)).toHaveLength(3);
  });
  it('lists the sources already on the TV by name only', () => {
    const src = { name: 'Home', kind: 'xtream', xtreamUrl: 'http://p.invalid', xtreamPass: 'SECRET' } as const;
    expect(inside(buildSetupPage(DEFAULT_SETTINGS, [src, { name: 'IPTV-org: UK', kind: 'iptvorg' }])).sources).toEqual([['Home', 'Xtream provider'], ['IPTV-org: UK', 'IPTV-org playlist']]);
  });
  it('offers an add-source card with the M3U and Xtream fields', () => {
    const html = buildSetupPage(DEFAULT_SETTINGS);
    for (const n of ['m3uUrl', 'epgUrl', 'xtreamUrl', 'xtreamUser', 'xtreamPass']) expect(html).toContain(`name="${n}"`);
  });
  it('fills in addresses but never puts a saved key into the page, sealed or not', () => {
    const s = inside(buildSetupPage({ ...DEFAULT_SETTINGS, jfUrl: 'http://tv:8096', radarrKey: 'SECRETKEY' }));
    expect(s.values.jfUrl).toBe('http://tv:8096');
    expect(s.set).toEqual(['radarrKey']);
    expect(JSON.stringify(s)).not.toContain('SECRETKEY');
  });
  it('shows nothing that is on the TV to someone without the key', () => {
    const html = buildSetupPage({ ...DEFAULT_SETTINGS, jfUrl: 'http://tv:8096', jfUser: 'sam-the-viewer' }, [{ name: 'Sams playlist', kind: 'm3u' }]);
    for (const x of ['http://tv:8096', 'sam-the-viewer', 'Sams playlist']) expect(html).not.toContain(x);
    expect(open(new Uint8Array(32), 'tv', /id="state">([^<]+)</.exec(html)![1])).toBeNull();
  });
  it('opens on the tab it was asked for, and knows the server type', () => {
    expect(inside(buildSetupPage({ serverKind: 'emby' }, [], 'iptv'))).toMatchObject({ tab: 'iptv', values: { serverKind: 'emby' } });
    expect(buildSetupPage({ serverKind: 'emby' })).toContain('<option value="emby">Emby</option>');
  });
  it('takes a valid server type and a password, and ignores an unknown server type', () => {
    expect(parseSetupChanges(JSON.stringify({ settings: { serverKind: 'plex', jfUrl: 'http://tv:32400', password: ' tok en ' } }))).toEqual({ settings: { serverKind: 'plex', jfUrl: 'http://tv:32400' }, sources: [], password: ' tok en ' });
    expect(parseSetupChanges(JSON.stringify({ settings: { serverKind: 'kodi', password: '' } }))).toEqual({ settings: {}, sources: [] });
  });
  it('has a password box on the Media server tab', () => {
    expect(buildSetupPage({ serverKind: 'emby' })).toContain('name="password"');
  });
});
