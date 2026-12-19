import { MqttClient, MqttStatus, RECONNECT_MS, Transport } from '../mqtt/client';
import { encodePublish, PacketReader, utf8Decode } from '../mqtt/packets';

/** A broker stand-in: records what the client writes and lets the test feed bytes back. */
function fakeNet() {
  const links: { written: Uint8Array[]; closed: boolean; h: { onData: (b: Uint8Array) => void; onClose: (why?: string) => void }; opened: (e?: Error) => void }[] = [];
  const transport = (): Transport => {
    const link: (typeof links)[number] = { written: [], closed: false, h: null as any, opened: () => {} };
    links.push(link);
    return {
      open: (_h, _p, h) => new Promise<void>((res, rej) => { link.h = h; link.opened = (e) => (e ? rej(e) : res()); }),
      write: (b) => { link.written.push(b); },
      close: () => { link.closed = true; },
    };
  };
  const types = (l: (typeof links)[number]) => l.written.map((b) => b[0] >> 4);
  return { links, transport, types };
}
const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
const connack = (code = 0) => Uint8Array.of(0x20, 2, 0, code);

function make(extra: Partial<ConstructorParameters<typeof MqttClient>[0]> = {}) {
  const net = fakeNet();
  const statuses: MqttStatus[] = [];
  const onConnect = jest.fn();
  const onMessage = jest.fn();
  const client = new MqttClient({ host: 'h', port: 1883, clientId: 'c', transport: net.transport, onConnect, onMessage, onStatus: (s) => statuses.push(s), ...extra });
  return { net, statuses, onConnect, onMessage, client };
}

describe('MqttClient', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('connects, subscribes after CONNACK, then reports connected and calls onConnect', async () => {
    const { net, client, onConnect, statuses } = make();
    client.subscribe('cmd');
    client.start();
    net.links[0].opened();
    await flush();
    expect(net.types(net.links[0])).toEqual([1]); // CONNECT only, until the broker accepts
    net.links[0].h.onData(connack());
    expect(net.types(net.links[0])).toEqual([1, 8]); // SUBSCRIBE
    expect(onConnect).toHaveBeenCalledTimes(1);
    expect(statuses.map((s) => s.state)).toEqual(['connecting', 'connected']);
    expect(client.isConnected).toBe(true);
  });

  it('publishes only while connected', async () => {
    const { net, client } = make();
    client.start();
    client.publish('t', 'dropped');
    net.links[0].opened();
    await flush();
    net.links[0].h.onData(connack());
    client.publish('t', 'sent', true);
    const l = net.links[0];
    expect(l.written).toHaveLength(2); // CONNECT, PUBLISH
    const [pub] = new PacketReader().push(l.written[1]);
    expect(pub).toMatchObject({ type: 'publish', topic: 't', retain: true });
    expect(utf8Decode((pub as any).payload)).toBe('sent');
  });

  it('hands incoming messages to onMessage and acknowledges QoS 1', async () => {
    const { net, client, onMessage } = make();
    client.start();
    net.links[0].opened();
    await flush();
    net.links[0].h.onData(connack());
    net.links[0].h.onData(encodePublish('cmd', 'pause'));
    expect(onMessage).toHaveBeenCalledWith('cmd', 'pause');
    net.links[0].h.onData(Uint8Array.of(0x32, 7, 0, 3, 0x63, 0x6d, 0x64, 0, 5)); // QoS 1, topic "cmd", id 5 (shape only: payload empty)
    expect(net.types(net.links[0])).toContain(4); // PUBACK
  });

  it('shows a refused login and keeps trying slowly', async () => {
    const { net, client, statuses } = make();
    client.start();
    net.links[0].opened();
    await flush();
    net.links[0].h.onData(connack(4));
    expect(statuses[statuses.length - 1]).toEqual({ state: 'error', message: expect.stringMatching(/password/i) });
    expect(net.links[0].closed).toBe(true);
    jest.advanceTimersByTime(RECONNECT_MS[RECONNECT_MS.length - 1] - 1);
    expect(net.links).toHaveLength(1);
    jest.advanceTimersByTime(1);
    expect(net.links).toHaveLength(2);
  });

  it('reconnects with a growing delay and resubscribes', async () => {
    const { net, client, onConnect } = make();
    client.subscribe('cmd');
    client.start();
    net.links[0].opened(new Error('Could not reach h:1883'));
    await flush();
    jest.advanceTimersByTime(RECONNECT_MS[0]);
    expect(net.links).toHaveLength(2);
    net.links[1].opened(new Error('nope'));
    await flush();
    jest.advanceTimersByTime(RECONNECT_MS[1] - 1);
    expect(net.links).toHaveLength(2);
    jest.advanceTimersByTime(1);
    expect(net.links).toHaveLength(3);
    net.links[2].opened();
    await flush();
    net.links[2].h.onData(connack());
    expect(net.types(net.links[2])).toEqual([1, 8]);
    expect(onConnect).toHaveBeenCalledTimes(1);
    // after a good connection the delay starts again from the shortest
    net.links[2].h.onClose('The broker closed the connection');
    jest.advanceTimersByTime(RECONNECT_MS[0]);
    expect(net.links).toHaveLength(4);
  });

  it('pings to keep alive and gives up on a broker that goes silent', async () => {
    const { net, client, statuses } = make({ keepAlive: 10 });
    client.start();
    net.links[0].opened();
    await flush();
    net.links[0].h.onData(connack());
    jest.advanceTimersByTime(5000);
    expect(net.types(net.links[0])).toContain(12); // PINGREQ
    net.links[0].h.onData(Uint8Array.of(0xd0, 0)); // answered: still alive
    jest.advanceTimersByTime(5000);
    jest.advanceTimersByTime(5000);
    jest.advanceTimersByTime(5000);
    jest.advanceTimersByTime(5000); // 20 s with nothing heard
    expect(statuses[statuses.length - 1]).toEqual({ state: 'error', message: 'The broker stopped answering' });
  });

  it('says goodbye on stop, and ignores a connection that finishes opening afterwards', async () => {
    const { net, client } = make();
    client.start();
    net.links[0].opened();
    await flush();
    net.links[0].h.onData(connack());
    client.stop();
    expect(net.types(net.links[0])).toContain(14); // DISCONNECT
    expect(net.links[0].closed).toBe(true);
    jest.advanceTimersByTime(60_000);
    expect(net.links).toHaveLength(1); // no reconnect

    const b = make();
    b.client.start();
    b.client.stop();
    b.net.links[0].opened(); // the socket came up after we gave up on it
    await flush();
    expect(b.net.links[0].closed).toBe(true);
    expect(b.net.types(b.net.links[0])).toEqual([]);
  });

  it('a late close from an earlier connection does not disturb the current one', async () => {
    const { net, client } = make();
    client.start();
    net.links[0].opened(new Error('x'));
    await flush();
    jest.advanceTimersByTime(RECONNECT_MS[0]);
    net.links[1].opened();
    await flush();
    net.links[1].h.onData(connack());
    net.links[0].h.onClose('stale');
    expect(client.isConnected).toBe(true);
  });
});
