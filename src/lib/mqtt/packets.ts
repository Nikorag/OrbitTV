/**
 * Just enough of MQTT 3.1.1 for Orbit to publish its state to a broker and listen for commands: CONNECT (with a last
 * will), PUBLISH, SUBSCRIBE and the keep-alive ping going out, and CONNACK, PUBLISH, PUBACK, SUBACK and PINGRESP coming
 * back. Plain functions over bytes, no sockets, so it is unit tested without a broker.
 */

export const PacketType = { CONNECT: 1, CONNACK: 2, PUBLISH: 3, PUBACK: 4, SUBSCRIBE: 8, SUBACK: 9, PINGREQ: 12, PINGRESP: 13, DISCONNECT: 14 } as const;

export type Will = { topic: string; payload: string; retain?: boolean };
export type ConnectOptions = { clientId: string; keepAlive: number; username?: string; password?: string; will?: Will };

export type Incoming =
  | { type: 'connack'; sessionPresent: boolean; code: number }
  | { type: 'publish'; topic: string; payload: Uint8Array; qos: 0 | 1 | 2; retain: boolean; packetId?: number }
  | { type: 'puback'; packetId: number }
  | { type: 'suback'; packetId: number; codes: number[] }
  | { type: 'pingresp' };

/** UTF-8 by hand: Hermes has no TextDecoder, and this keeps the codec runnable anywhere. */
export function utf8Encode(s: string): Uint8Array<ArrayBuffer> {
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return Uint8Array.from(out);
}

export function utf8Decode(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length;) {
    const c = b[i++];
    let cp: number;
    if (c < 0x80) cp = c;
    else if (c >= 0xf0) cp = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
    else if (c >= 0xe0) cp = ((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
    else cp = ((c & 31) << 6) | (b[i++] & 63);
    s += String.fromCodePoint(cp);
  }
  return s;
}

const concat = (parts: Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

const u16 = (n: number) => Uint8Array.of((n >> 8) & 255, n & 255);
const str = (s: string) => { const b = utf8Encode(s); return concat([u16(b.length), b]); };

/** The "remaining length" field: 7 bits per byte, high bit = more follow. */
const remaining = (n: number): Uint8Array => {
  const out: number[] = [];
  do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; out.push(d); } while (n > 0);
  return Uint8Array.from(out);
};

const packet = (first: number, body: Uint8Array): Uint8Array => concat([Uint8Array.of(first), remaining(body.length), body]);

export function encodeConnect(o: ConnectOptions): Uint8Array {
  let flags = 0x02; // clean session: the broker keeps nothing for us between connections
  if (o.will) flags |= 0x04 | (o.will.retain ? 0x20 : 0);
  if (o.username !== undefined && o.username !== '') flags |= 0x80;
  if (o.password !== undefined && o.password !== '') flags |= 0x40;
  const parts = [str('MQTT'), Uint8Array.of(4, flags), u16(o.keepAlive), str(o.clientId)];
  if (o.will) parts.push(str(o.will.topic), (() => { const b = utf8Encode(o.will!.payload); return concat([u16(b.length), b]); })());
  if (flags & 0x80) parts.push(str(o.username!));
  if (flags & 0x40) parts.push(str(o.password!));
  return packet(PacketType.CONNECT << 4, concat(parts));
}

/** QoS 0 only: state is republished on every change, so a lost message is corrected by the next one. */
export function encodePublish(topic: string, payload: string | Uint8Array, retain = false): Uint8Array {
  const body = typeof payload === 'string' ? utf8Encode(payload) : payload;
  return packet((PacketType.PUBLISH << 4) | (retain ? 1 : 0), concat([str(topic), body]));
}

export const encodeSubscribe = (packetId: number, topics: string[]): Uint8Array =>
  packet((PacketType.SUBSCRIBE << 4) | 2, concat([u16(packetId), ...topics.flatMap((t) => [str(t), Uint8Array.of(0)])]));

export const encodePuback = (packetId: number): Uint8Array => packet(PacketType.PUBACK << 4, u16(packetId));
export const encodePing = (): Uint8Array => Uint8Array.of(PacketType.PINGREQ << 4, 0);
export const encodeDisconnect = (): Uint8Array => Uint8Array.of(PacketType.DISCONNECT << 4, 0);

/** Thrown for bytes that cannot be MQTT; the caller drops the connection and starts over. */
export class ProtocolError extends Error {}

/** Collects bytes as they arrive from the socket (in any-sized pieces) and yields each complete packet. */
export class PacketReader {
  private buf: Uint8Array = new Uint8Array(0);

  push(chunk: Uint8Array): Incoming[] {
    this.buf = this.buf.length ? concat([this.buf, chunk]) : chunk;
    const out: Incoming[] = [];
    for (;;) {
      // Fixed header: one byte, then 1-4 bytes of remaining length.
      let len = 0, mult = 1, i = 1, done = false;
      while (i < this.buf.length && i <= 4) {
        const d = this.buf[i++];
        len += (d & 127) * mult;
        mult *= 128;
        if (!(d & 128)) { done = true; break; }
      }
      if (!done) {
        if (i > 4) throw new ProtocolError('Bad packet length');
        break; // header not complete yet
      }
      if (this.buf.length < i + len) break; // body not complete yet
      const p = this.parse(this.buf[0], this.buf.subarray(i, i + len));
      if (p) out.push(p);
      this.buf = this.buf.slice(i + len);
    }
    return out;
  }

  private parse(first: number, body: Uint8Array): Incoming | null {
    const type = first >> 4;
    switch (type) {
      case PacketType.CONNACK:
        if (body.length < 2) throw new ProtocolError('Short CONNACK');
        return { type: 'connack', sessionPresent: !!(body[0] & 1), code: body[1] };
      case PacketType.PUBLISH: {
        const q = (first >> 1) & 3;
        const qos = q as 0 | 1 | 2;
        if (q === 3 || body.length < 2) throw new ProtocolError('Bad PUBLISH');
        const tl = (body[0] << 8) | body[1];
        let at = 2 + tl;
        if (body.length < at) throw new ProtocolError('Bad PUBLISH');
        const topic = utf8Decode(body.subarray(2, at));
        let packetId: number | undefined;
        if (qos > 0) { packetId = (body[at] << 8) | body[at + 1]; at += 2; }
        return { type: 'publish', topic, payload: body.slice(at), qos, retain: !!(first & 1), packetId };
      }
      case PacketType.PUBACK:
        return body.length >= 2 ? { type: 'puback', packetId: (body[0] << 8) | body[1] } : null;
      case PacketType.SUBACK:
        return { type: 'suback', packetId: (body[0] << 8) | body[1], codes: Array.from(body.subarray(2)) };
      case PacketType.PINGRESP:
        return { type: 'pingresp' };
      default:
        return null; // not something a client that only subscribes and publishes at QoS 0 needs
    }
  }
}

/** What a CONNACK refusal means, in words for the Settings screen. */
export const connackMessage = (code: number): string =>
  ({
    1: 'The broker does not support MQTT 3.1.1',
    2: 'The broker rejected the client id',
    3: 'The broker is unavailable',
    4: 'Wrong username or password',
    5: 'Not authorised: check the username and password',
  } as Record<number, string>)[code] ?? `The broker refused the connection (code ${code})`;
