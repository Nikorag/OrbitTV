import { proxied } from '../proxy';

function withLocation(loc: unknown, fn: () => void) {
  const g = globalThis as { location?: unknown };
  const old = g.location;
  g.location = loc;
  try { fn(); } finally { g.location = old; }
}

describe('proxied', () => {
  it('leaves everything alone off an https page', () => {
    withLocation(undefined, () => expect(proxied('http://192.168.1.5:8096/x')).toBe('http://192.168.1.5:8096/x'));
    withLocation({ protocol: 'http:', origin: 'http://orbit.lan' }, () => expect(proxied('http://a/b')).toBe('http://a/b'));
  });
  it('sends http addresses through /proxy on an https page, keeping port, path and query', () => {
    withLocation({ protocol: 'https:', origin: 'https://orbit.example' }, () => {
      expect(proxied('http://192.168.1.5:8096/Items?x=1&y=2')).toBe('https://orbit.example/proxy/http/192.168.1.5:8096/Items?x=1&y=2');
      expect(proxied('http://nas')).toBe('https://orbit.example/proxy/http/nas');
      expect(proxied('https://api.example.com/a')).toBe('https://api.example.com/a');
      const once = proxied('http://nas:1/a');
      expect(proxied(once)).toBe(once);
    });
  });
});
