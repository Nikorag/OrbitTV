import { useSyncExternalStore } from 'react';
import type { MqttStatus } from './mqtt/client';

/** How the link to the MQTT broker is doing, for the Settings screen. A tiny store so the link (in App) and the page that shows it need not share a parent. */
let status: MqttStatus = { state: 'off' };
const listeners = new Set<() => void>();

export const haStatus = {
  get: () => status,
  set(s: MqttStatus) {
    if (s.state === status.state && s.message === status.message) return;
    status = s;
    listeners.forEach((l) => l());
  },
};

export const useHaStatus = (): MqttStatus =>
  useSyncExternalStore((l) => { listeners.add(l); return () => void listeners.delete(l); }, haStatus.get);
