import type { JfItem, JfSeriesTimer } from './jellyfin';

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

/** "EastEnders 2026_11_17_20_00_00" / "EastEnders - 2026-11-17" -> "EastEnders"; a bare date gives "". */
export function stripDate(text: string): string {
  const m = /^(.*?)[\s_\-–.]*(\d{4}[-_.]?\d{2}[-_.]?\d{2}|\d{1,2}[-_/.]\d{1,2}[-_/.]\d{2,4})(\b|_).*$/.exec(text);
  return m ? m[1].trim() : '';
}

/**
 * The show a recording belongs to, or null for a one-off (film). Jellyfin doesn't reliably flag recordings
 * as series (a recording's Name can be just its air date), so try each clue in turn: series name, the
 * series timer that made it, the recording's folder, then the name or file name with the date removed.
 */
export function showOf(it: JfItem, timerNames: Map<string, string>): string | null {
  if (it.SeriesName) return it.SeriesName;
  const fromTimer = it.SeriesTimerId ? timerNames.get(it.SeriesTimerId) : undefined;
  if (fromTimer) return fromTimer;
  const parts = (it.Path ?? '').split(/[\\/]/).filter(Boolean);
  const i = parts.findIndex((p, n) => n > 0 && /^season\b/i.test(p));
  if (i > 0) return parts[i - 1];
  const stem = (parts[parts.length - 1] ?? '').replace(/\.[A-Za-z0-9]{2,4}$/, '');
  const guess = stripDate(it.Name) || stripDate(stem);
  if (guess.length >= 2) return guess;
  if (it.IsSeries && !it.IsMovie) return it.Name;
  return null;
}

/** Recordings grouped by show (one group per series; each film on its own), sorted by title. */
export function groupRecordings(items: JfItem[], seriesTimers: JfSeriesTimer[]): Group[] {
  const m = new Map<string, Group>();
  const timerNames = new Map(seriesTimers.map((t) => [t.Id, t.Name] as const));
  for (const it of items) {
    const show = showOf(it, timerNames);
    const series = show !== null;
    const title = (show ?? it.Name) || 'Untitled';
    const key = `${series ? 's' : 'm'}:${title.toLowerCase()}`;
    const g = m.get(key) ?? { key, title, items: [], series };
    g.items.push(it);
    m.set(key, g);
  }
  return [...m.values()].sort((a, b) => a.title.localeCompare(b.title));
}
