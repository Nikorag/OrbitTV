import type { InstalledApp } from './apps';
import { native } from './launcherNative';

/** Whether this build can show an Apps screen. */
export const launcherAvailable = !!native;

export const listApps = (): Promise<InstalledApp[]> => (native ? native.getApps().catch(() => []) : Promise.resolve([]));
export const launchApp = (id: string): Promise<boolean> => (native ? native.launch(id).catch(() => false) : Promise.resolve(false));

const icons = new Map<string, Promise<string | null>>();
/** An app's icon as an image address; fetched once. */
export function appIcon(id: string): Promise<string | null> {
  if (!native) return Promise.resolve(null);
  let p = icons.get(id);
  if (!p) { p = native.getIcon(id).catch(() => null); icons.set(id, p); }
  return p;
}
