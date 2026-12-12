import { buildSetupPage, parseSetup } from '../phoneSetup';
import { DEFAULT_SETTINGS } from '../storage';

describe('parseSetup', () => {
  it('takes known text fields, trimmed', () => {
    expect(parseSetup(JSON.stringify({ jfUrl: ' http://tv:8096 ', radarrUrl: 'http://r' }))).toEqual({ jfUrl: 'http://tv:8096', radarrUrl: 'http://r' });
  });
  it('ignores empty values so a blank key does not wipe the saved one', () => {
    expect(parseSetup(JSON.stringify({ radarrKey: '', radarrUrl: '  ' }))).toEqual({});
  });
  it('ignores unknown fields, non-strings, oversized values and bad JSON', () => {
    expect(parseSetup(JSON.stringify({ heroSource: 'Jellyfin', showClock: 'Off', jfUrl: 5, m3uUrl: 'x'.repeat(2001), __proto__: 'x' }))).toEqual({});
    expect(parseSetup('not json')).toEqual({});
    expect(parseSetup('null')).toEqual({});
  });
});

describe('buildSetupPage', () => {
  it('fills in addresses but never puts a saved key into the page', () => {
    const html = buildSetupPage({ ...DEFAULT_SETTINGS, jfUrl: 'http://tv:8096', radarrKey: 'SECRETKEY' });
    expect(html).toContain('value="http://tv:8096"');
    expect(html).not.toContain('SECRETKEY');
    expect(html).toContain('Set. Leave empty to keep it.');
  });
  it('escapes what it prints', () => {
    const html = buildSetupPage({ ...DEFAULT_SETTINGS, jfUser: '"><script>alert(1)</script>' });
    expect(html).not.toContain('<script>alert(1)');
    expect(html).toContain('&quot;&gt;&lt;script&gt;');
  });
});
