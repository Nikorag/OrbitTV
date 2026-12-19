import { connackMessage, encodeConnect, encodePing, encodePublish, encodeSubscribe, PacketReader, ProtocolError, utf8Decode, utf8Encode } from '../mqtt/packets';
import { fromBase64, toBase64 } from '../mqtt/base64';

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

describe('mqtt packets', () => {
  it('encodes CONNECT the way the spec shows, with credentials and a retained last will', () => {
    const b = encodeConnect({ clientId: 'c', keepAlive: 30, username: 'u', password: 'p', will: { topic: 't', payload: 'off', retain: true } });
    // 10 len | 0004 MQTT | 04 level | flags: user+pass+will retain+will+clean = e6 | 001e keepalive | 0001 c | 0001 t | 0003 off | 0001 u | 0001 p
    expect(hex(b)).toBe('10' + '1b' + '00044d515454' + '04' + 'e6' + '001e' + '000163' + '000174' + '0003' + '6f6666' + '000175' + '000170');
  });

  it('leaves out credentials that are empty', () => {
    const b = encodeConnect({ clientId: 'c', keepAlive: 10, username: '', password: '' });
    expect(b[9]).toBe(0x02); // clean session only
  });

  it('encodes PUBLISH (retain bit) and SUBSCRIBE and PINGREQ', () => {
    expect(hex(encodePublish('a/b', 'hi', true))).toBe('31' + '07' + '0003612f62' + '6869');
    expect(hex(encodePublish('a/b', 'hi'))).toBe('30' + '07' + '0003612f62' + '6869');
    expect(hex(encodeSubscribe(7, ['x']))).toBe('82' + '06' + '0007' + '000178' + '00');
    expect(hex(encodePing())).toBe('c000');
  });

  it('uses a multi-byte remaining length for big payloads', () => {
    const b = encodePublish('t', 'x'.repeat(300));
    expect(b[0]).toBe(0x30);
    expect(Array.from(b.subarray(1, 3))).toEqual([(303 % 128) | 128, 2]); // 303 = 0xAF 0x02
  });

  it('round-trips text, including characters outside one byte and the BMP', () => {
    const s = 'Café – 日本語 🎬';
    expect(utf8Decode(utf8Encode(s))).toBe(s);
    expect(Array.from(utf8Encode('é'))).toEqual([0xc3, 0xa9]);
  });

  it('reads packets that arrive whole, in pieces, or several at once', () => {
    const r = new PacketReader();
    const connack = Uint8Array.of(0x20, 2, 0, 0);
    const pub = encodePublish('orbit/x/command', 'play'); // what the broker sends back is the same shape
    expect(r.push(connack.subarray(0, 1))).toEqual([]);
    expect(r.push(connack.subarray(1))).toEqual([{ type: 'connack', sessionPresent: false, code: 0 }]);
    const both = new Uint8Array([...pub, ...pub.subarray(0, 4)]);
    const got = r.push(both);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ type: 'publish', topic: 'orbit/x/command', qos: 0, retain: false });
    expect(utf8Decode((got[0] as any).payload)).toBe('play');
    const rest = r.push(pub.subarray(4));
    expect(rest).toHaveLength(1); // the half packet completed
  });

  it('reads a QoS 1 publish with its packet id, a SUBACK and a PINGRESP', () => {
    const r = new PacketReader();
    const q1 = Uint8Array.of(0x32, 7, 0, 1, 0x74, 0, 9, 0x68, 0x69);
    const [p] = r.push(q1);
    expect(p).toMatchObject({ type: 'publish', topic: 't', qos: 1, packetId: 9 });
    expect(r.push(Uint8Array.of(0x90, 3, 0, 5, 0))).toEqual([{ type: 'suback', packetId: 5, codes: [0] }]);
    expect(r.push(Uint8Array.of(0xd0, 0))).toEqual([{ type: 'pingresp' }]);
  });

  it('refuses bytes that cannot be MQTT', () => {
    expect(() => new PacketReader().push(Uint8Array.of(0x30, 0xff, 0xff, 0xff, 0xff, 0xff))).toThrow(ProtocolError);
  });

  it('explains a refused connection', () => {
    expect(connackMessage(4)).toMatch(/password/i);
    expect(connackMessage(99)).toMatch(/99/);
  });
});

describe('base64', () => {
  it('matches the standard encoding for every padding length and round-trips', () => {
    for (const s of ['', 'f', 'fo', 'foo', 'foob', 'fooba', 'foobar']) {
      const b = utf8Encode(s);
      expect(toBase64(b)).toBe(Buffer.from(s).toString('base64'));
      expect(Array.from(fromBase64(toBase64(b)))).toEqual(Array.from(b));
    }
    const all = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(Array.from(fromBase64(toBase64(all)))).toEqual(Array.from(all));
  });
});
