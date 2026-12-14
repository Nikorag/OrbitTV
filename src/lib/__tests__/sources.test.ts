import { ago, LEGACY_SOURCE_ID, migrateLegacySettings, moveSource, nameFromUrl, sourceUrls, statusLine, uniqueName, IptvSource } from '../sources';
import { DEFAULT_SETTINGS } from '../storage';

const src = (o: Partial<IptvSource> = {}): IptvSource => ({ id: 'a', kind: 'm3u', name: 'A', enabled: true, m3uUrl: 'http://x/list.m3u', epgUrl: '', ...o });

describe('migrating the single-source configuration', () => {
  it('turns an M3U playlist and guide into the first source, keeping both addresses', () => {
    const [s, ...rest] = migrateLegacySettings({ ...DEFAULT_SETTINGS, m3uUrl: ' http://tv.invalid/list.m3u ', epgUrl: 'http://tv.invalid/guide.xml' });
    expect(rest).toEqual([]);
    expect(s).toMatchObject({ id: LEGACY_SOURCE_ID, kind: 'm3u', enabled: true, m3uUrl: 'http://tv.invalid/list.m3u', epgUrl: 'http://tv.invalid/guide.xml' });
    expect(sourceUrls(s)).toEqual({ m3uUrl: 'http://tv.invalid/list.m3u', epgUrl: 'http://tv.invalid/guide.xml' });
  });
  it('keeps an Xtream login, and builds the same URLs the old settings did', () => {
    const [s] = migrateLegacySettings({ ...DEFAULT_SETTINGS, iptvSource: 'Xtream', xtreamUrl: 'provider.invalid:8080', xtreamUser: 'bob', xtreamPass: 'p w' });
    expect(s).toMatchObject({ kind: 'xtream', xtreamUser: 'bob', xtreamPass: 'p w' });
    expect(sourceUrls(s)).toEqual({ m3uUrl: 'http://provider.invalid:8080/get.php?username=bob&password=p%20w&type=m3u_plus&output=m3u8', epgUrl: 'http://provider.invalid:8080/xmltv.php?username=bob&password=p%20w' });
  });
  it('still infers the guide of an Xtream-style get.php playlist', () => {
    const [s] = migrateLegacySettings({ ...DEFAULT_SETTINGS, m3uUrl: 'http://p.invalid/get.php?username=u&password=w&type=m3u' });
    expect(sourceUrls(s).epgUrl).toBe('http://p.invalid/xmltv.php?username=u&password=w');
  });
  it('makes no source for someone who never set one up, or an incomplete Xtream login', () => {
    expect(migrateLegacySettings(DEFAULT_SETTINGS)).toEqual([]);
    expect(migrateLegacySettings({ ...DEFAULT_SETTINGS, iptvSource: 'Xtream', xtreamUrl: 'http://p.invalid', xtreamUser: 'u' })).toEqual([]);
  });
});

describe('source helpers', () => {
  it('names a playlist from its address', () => {
    expect(nameFromUrl('https://example.com/lists/uk.m3u8')).toBe('example.com · uk');
    expect(nameFromUrl('http://p.invalid/get.php?username=a')).toBe('p.invalid');
    expect(nameFromUrl('nonsense')).toBe('Playlist');
  });
  it('makes names unique', () => {
    expect(uniqueName('Playlist', [src({ name: 'Playlist' }), src({ name: 'Playlist 2' })])).toBe('Playlist 3');
    expect(uniqueName('Other', [src()])).toBe('Other');
  });
  it('reorders by priority and ignores moves off either end', () => {
    const list = [src({ id: '1' }), src({ id: '2' }), src({ id: '3' })];
    expect(moveSource(list, '3', -1).map((s) => s.id)).toEqual(['1', '3', '2']);
    expect(moveSource(list, '1', -1).map((s) => s.id)).toEqual(['1', '2', '3']);
    expect(moveSource(list, '3', 1).map((s) => s.id)).toEqual(['1', '2', '3']);
    expect(list.map((s) => s.id)).toEqual(['1', '2', '3']); // input untouched
  });
  it('does not infer a guide for IPTV-org presets', () => {
    expect(sourceUrls(src({ kind: 'iptvorg', m3uUrl: 'https://iptv-org.github.io/iptv/countries/uk.m3u' })).epgUrl).toBe('');
  });
  it('describes status for the list', () => {
    const now = 10_000_000_000;
    expect(statusLine(src({ enabled: false }), undefined, now)).toBe('Off');
    expect(statusLine(src(), undefined, now)).toBe('Not loaded yet');
    expect(statusLine(src({ m3uUrl: '' }), undefined, now)).toBe('Not set up');
    expect(statusLine(src(), { kind: 'ok', channelCount: 120, lastSuccessAt: now - 3 * 3600_000 }, now)).toBe('120 channels · 3 h ago');
    expect(statusLine(src(), { kind: 'error', message: 'HTTP 500', channelCount: 50 }, now)).toBe('50 channels (cached) · HTTP 500');
    expect(statusLine(src(), { kind: 'error', message: 'HTTP 500' }, now)).toBe('HTTP 500');
    expect(ago(undefined)).toBe('never');
    expect(ago(now - 30_000, now)).toBe('just now');
    expect(ago(now - 26 * 3600_000, now)).toBe('yesterday');
  });
});
