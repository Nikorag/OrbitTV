import { useCallback, useEffect, useState } from 'react';
import { addApp, AppsChoice, InstalledApp, NO_CHOICE, removeApp, visibleApps } from './apps';
import { listApps } from './launcher';
import { loadApps, saveApps } from './storage';

/** The apps installed on the TV, and which of them the carousel shows. */
export function useApps() {
  const [installed, setInstalled] = useState<InstalledApp[] | null>(null);
  const [choice, setChoice] = useState<AppsChoice>(NO_CHOICE);
  useEffect(() => {
    let alive = true;
    Promise.all([listApps(), loadApps()]).then(([apps, c]) => { if (alive) { setChoice(c); setInstalled(apps); } });
    return () => { alive = false; };
  }, []);
  const change = useCallback((fn: (c: AppsChoice) => AppsChoice) => {
    setChoice((c) => { const n = fn(c); saveApps(n); return n; });
  }, []);
  const shown = installed ? visibleApps(installed, choice) : null;
  const isShown = (id: string) => !!shown?.some((a) => a.id === id);
  return {
    installed,
    shown,
    isShown,
    add: (id: string) => change((c) => addApp(c, id)),
    remove: (id: string) => change((c) => removeApp(c, id)),
  };
}
