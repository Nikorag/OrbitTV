import { guideFromPlaylist, liveUrls, xtreamBase, xtreamReady, xtreamUrls } from '../xtream';

const login = { xtreamUrl: 'provider.tv:8080/c/', xtreamUser: 'bob', xtreamPass: 'p@ss' };
const none = { iptvSource: 'M3U' as const, xtreamUrl: '', xtreamUser: '', xtreamPass: '', m3uUrl: '', epgUrl: '' };

test('base is normalised', () => {
  expect(xtreamBase('provider.tv:8080/c/')).toBe('http://provider.tv:8080');
  expect(xtreamBase(' https://a.b/get.php?x=1 ')).toBe('https://a.b');
  expect(xtreamBase('')).toBe('');
});
test('urls are built and encoded', () => {
  const u = xtreamUrls(login);
  expect(u.m3uUrl).toBe('http://provider.tv:8080/get.php?username=bob&password=p%40ss&type=m3u_plus&output=m3u8');
  expect(u.epgUrl).toBe('http://provider.tv:8080/xmltv.php?username=bob&password=p%40ss');
});
test('ready needs all three', () => {
  expect(xtreamReady(login)).toBe(true);
  expect(xtreamReady({ ...login, xtreamPass: ' ' })).toBe(false);
});
test('guide inferred from a get.php playlist', () => {
  expect(guideFromPlaylist('http://h:8080/get.php?username=u&password=p&type=m3u_plus')).toBe('http://h:8080/xmltv.php?username=u&password=p');
  expect(guideFromPlaylist('http://h/list.m3u')).toBe('');
});
test('login wins, plain urls pass through', () => {
  expect(liveUrls({ ...none, ...login, iptvSource: 'Xtream', m3uUrl: 'x', epgUrl: 'y' }).m3uUrl).toContain('get.php');
  expect(liveUrls({ ...none, ...login, m3uUrl: 'x' }).m3uUrl).toBe('x');
  expect(liveUrls({ ...none, iptvSource: 'Xtream' }).m3uUrl).toBe('');
  expect(liveUrls({ ...none, m3uUrl: 'http://h/a.m3u', epgUrl: 'http://h/g.xml' })).toEqual({ m3uUrl: 'http://h/a.m3u', epgUrl: 'http://h/g.xml' });
});
