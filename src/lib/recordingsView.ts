import type { JfItem } from './jellyfin';

export type Group = { key: string; title: string; items: JfItem[]; series: boolean };

/** "Thu 5 Dec, 20:00" */
export const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export const latestFirst = (a: JfItem, b: JfItem) => (b.StartDate ?? '').localeCompare(a.StartDate ?? '');

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "Today", "Tomorrow", or "Thu 5 Dec" - for grouping the schedule by day. */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const diff = Math.round((startOfDay(d) - startOfDay(now)) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
}

/** Whole minutes between two ISO times, e.g. 90 -> "1h 30m". */
export function lengthLabel(startIso?: string, endIso?: string): string {
  if (!startIso || !endIso) return '';
  const mins = Math.round((Date.parse(endIso) - Date.parse(startIso)) / 60000);
  if (!(mins > 0)) return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}
