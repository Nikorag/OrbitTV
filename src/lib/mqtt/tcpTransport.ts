import { NativeEventEmitter, NativeModules } from 'react-native';
import { native } from '../launcherNative';
import type { Transport } from './client';
import { fromBase64, toBase64 } from './base64';

/** Can this device open the MQTT link? Only the Android build can (see TcpLink.kt); the web build has no raw sockets. */
export const mqttAvailable = !!native?.tcpOpen;

let counter = 0;

/** A TCP connection to the broker through the Android module. One per connection attempt, each with its own id so a straggling event from an earlier one is ignored. */
export function tcpTransport(): Transport {
  const id = `mqtt-${Date.now().toString(36)}-${++counter}`;
  let subs: { remove(): void }[] = [];
  const cleanup = () => { subs.forEach((s) => s.remove()); subs = []; };
  let onClose: ((why?: string) => void) | undefined;
  return {
    async open(host, port, h) {
      if (!native?.tcpOpen) throw new Error('Home Assistant is not available on this device');
      onClose = h.onClose;
      const em = new NativeEventEmitter(NativeModules.OrbitLauncher);
      subs = [
        em.addListener('OrbitTcpData', (e) => { const m = e as { id: string; data: string }; if (m.id === id) h.onData(fromBase64(m.data)); }),
        em.addListener('OrbitTcpClosed', (e) => { const m = e as { id: string; reason?: string }; if (m.id === id) { cleanup(); h.onClose(m.reason); } }),
      ];
      try {
        await native.tcpOpen(id, host, port);
      } catch (e) {
        cleanup();
        throw new Error(`Could not reach ${host}:${port}${e instanceof Error && e.message ? ` (${e.message})` : ''}`);
      }
    },
    write(b) {
      native?.tcpWrite(id, toBase64(b)).catch((e) => { cleanup(); onClose?.(e instanceof Error ? e.message : 'The connection to the broker was lost'); });
    },
    close() {
      cleanup();
      onClose = undefined;
      native?.tcpClose(id);
    },
  };
}
