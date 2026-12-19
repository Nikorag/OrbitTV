import { connackMessage, encodeConnect, encodeDisconnect, encodePing, encodePublish, encodePuback, encodeSubscribe, PacketReader, Will } from './packets';
import { utf8Decode } from './packets';

/** A byte pipe to the broker. The Android build backs it with a TCP socket (tcpTransport.ts); tests use a fake. */
export type Transport = {
  /** Resolves once connected; rejects with a message that can be shown to the viewer. */
  open(host: string, port: number, handlers: { onData: (b: Uint8Array) => void; onClose: (why?: string) => void }): Promise<void>;
  write(b: Uint8Array): void;
  close(): void;
};

export type MqttStatus = { state: 'off' | 'connecting' | 'connected' | 'error'; message?: string };

export type MqttOptions = {
  host: string;
  port: number;
  clientId: string;
  username?: string;
  password?: string;
  /** Seconds. The broker drops a client it has not heard from in 1.5x this. */
  keepAlive?: number;
  /** Published (retained) by the broker if the TV vanishes without saying goodbye. */
  will?: Will;
  transport: () => Transport;
  /** Every time a connection (or reconnection) is up: publish what the broker should know now. */
  onConnect: () => void;
  onMessage: (topic: string, payload: string) => void;
  onStatus?: (s: MqttStatus) => void;
};

export const RECONNECT_MS = [1000, 2000, 5000, 10_000, 30_000];

/**
 * A small MQTT client that stays connected: it reconnects with a growing delay, resubscribes, keeps the connection
 * alive with pings and treats a silent broker as a dead one. Messages published while it is down are dropped (callers
 * republish their state from onConnect, so the broker catches up).
 */
export class MqttClient {
  private t: Transport | null = null;
  private reader = new PacketReader();
  private subs: string[] = [];
  private status: MqttStatus = { state: 'off' };
  private running = false;
  private connected = false;
  private attempt = 0;
  private nextId = 1;
  private lastHeard = 0;
  private timers: { ping?: ReturnType<typeof setInterval>; retry?: ReturnType<typeof setTimeout> } = {};
  /** Incremented for every connection attempt: a late callback from an older one must not touch the current one. */
  private gen = 0;

  constructor(private o: MqttOptions) {}

  get isConnected() { return this.connected; }

  start() {
    if (this.running) return;
    this.running = true;
    this.attempt = 0;
    this.connect();
  }

  /** Say goodbye (so the broker does not fire the last will) and stop for good. */
  stop() {
    if (!this.running) return;
    this.running = false;
    this.gen++;
    this.clearTimers();
    if (this.connected) { try { this.t?.write(encodeDisconnect()); } catch { /* going away anyway */ } }
    this.drop();
    this.setStatus({ state: 'off' });
  }

  subscribe(topic: string) {
    if (!this.subs.includes(topic)) this.subs.push(topic);
    if (this.connected) this.send(encodeSubscribe(this.nextId++ & 0xffff || 1, [topic]));
  }

  publish(topic: string, payload: string, retain = false) {
    if (this.connected) this.send(encodePublish(topic, payload, retain));
  }

  private setStatus(s: MqttStatus) {
    this.status = s;
    this.o.onStatus?.(s);
  }

  private send(b: Uint8Array) {
    try { this.t?.write(b); } catch { this.lost('The connection to the broker was lost'); }
  }

  private clearTimers() {
    if (this.timers.ping) clearInterval(this.timers.ping);
    if (this.timers.retry) clearTimeout(this.timers.retry);
    this.timers = {};
  }

  private drop() {
    const t = this.t;
    this.t = null;
    this.connected = false;
    if (this.timers.ping) { clearInterval(this.timers.ping); this.timers.ping = undefined; }
    try { t?.close(); } catch { /* already closed */ }
  }

  private connect() {
    const gen = ++this.gen;
    this.reader = new PacketReader();
    this.setStatus({ state: 'connecting' });
    const t = this.o.transport();
    this.t = t;
    const keepAlive = this.o.keepAlive ?? 30;
    t.open(this.o.host, this.o.port, {
      onData: (b) => { if (gen === this.gen) this.onData(b, gen); },
      onClose: (why) => { if (gen === this.gen) this.lost(why ?? 'The connection to the broker was closed'); },
    }).then(
      () => {
        if (gen !== this.gen) { try { t.close(); } catch { /* superseded */ } return; }
        this.lastHeard = Date.now();
        this.send(encodeConnect({ clientId: this.o.clientId, keepAlive, username: this.o.username, password: this.o.password, will: this.o.will }));
        this.timers.ping = setInterval(() => {
          if (gen !== this.gen) return;
          if (Date.now() - this.lastHeard > keepAlive * 1500) { this.lost('The broker stopped answering'); return; }
          this.send(encodePing());
        }, Math.max(1, (keepAlive * 1000) / 2));
      },
      (e) => { if (gen === this.gen) this.lost(e instanceof Error ? e.message : String(e)); },
    );
  }

  private onData(b: Uint8Array, gen: number) {
    this.lastHeard = Date.now();
    let packets;
    try { packets = this.reader.push(b); } catch (e) { this.lost(e instanceof Error ? e.message : 'The broker sent something that is not MQTT'); return; }
    for (const p of packets) {
      if (gen !== this.gen) return; // a handler below dropped the connection
      if (p.type === 'connack') {
        if (p.code !== 0) { this.lost(connackMessage(p.code), p.code >= 4); return; }
        this.connected = true;
        this.attempt = 0;
        this.setStatus({ state: 'connected' });
        if (this.subs.length) this.send(encodeSubscribe(this.nextId++ & 0xffff || 1, this.subs));
        this.o.onConnect();
      } else if (p.type === 'publish') {
        if (p.qos === 1 && p.packetId !== undefined) this.send(encodePuback(p.packetId));
        this.o.onMessage(p.topic, utf8Decode(p.payload));
      }
    }
  }

  /** The connection is gone (or never came up): tell the viewer why, then try again. `fatal` (bad credentials) shows the error and still retries slowly, so fixing the setting needs no restart. */
  private lost(message: string, fatal = false) {
    if (!this.running) return;
    this.gen++;
    this.drop();
    this.setStatus({ state: 'error', message });
    const wait = fatal ? RECONNECT_MS[RECONNECT_MS.length - 1] : RECONNECT_MS[Math.min(this.attempt, RECONNECT_MS.length - 1)];
    this.attempt++;
    if (this.timers.retry) clearTimeout(this.timers.retry);
    this.timers.retry = setTimeout(() => { this.timers.retry = undefined; if (this.running) this.connect(); }, wait);
  }
}
