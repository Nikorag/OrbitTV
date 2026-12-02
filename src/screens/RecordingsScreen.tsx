import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, FlatList, ScrollView, View } from 'react-native';
import { T } from '../components/T';
import { Tile } from '../components/Tile';
import { Empty } from '../components/Empty';
import { Focusable } from '../components/Focusable';
import { useApp } from '../state/AppState';
import { gradFor } from '../data';
import { colors } from '../theme';
import { prefetchPosters } from '../lib/library';
import { useTitleArt } from '../lib/artwork';
import type { JfItem, JfSeriesTimer, JfTimer } from '../lib/jellyfin';

const COLS = 5;
const CARD_W = 160;
const CARD_H = 240;

/** Tile that uses Jellyfin's own image when there is one, otherwise looks the show up online, then falls back to a category placeholder. */
function RecTile({ title, lookup, hint, jfUri, wide, ...rest }: Omit<React.ComponentProps<typeof Tile>, 'colors' | 'uri' | 'placeholder'> & { lookup?: string; hint?: string; jfUri?: string; wide?: boolean }) {
  // `lookup` is the show to search for (an episode's own title is often just a date).
  const art = useTitleArt(jfUri ? undefined : lookup ?? title, hint, wide);
  return <Tile {...rest} title={title} colors={gradFor(title)} uri={jfUri ?? art.uri} placeholder={jfUri ? undefined : art.placeholder} />;
}

type Group = { key: string; title: string; items: JfItem[]; series: boolean };
type View_ = { kind: 'group'; group: Group } | { kind: 'scheduled' } | null;

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** "EastEnders 2026_11_17_20_00_00" / "EastEnders - 2026-11-17" -> "EastEnders"; a bare date gives "". */
function stripDate(text: string): string {
  const m = /^(.*?)[\s_\-–.]*(\d{4}[-_.]?\d{2}[-_.]?\d{2}|\d{1,2}[-_/.]\d{1,2}[-_/.]\d{2,4})(\b|_).*$/.exec(text);
  return m ? m[1].trim() : '';
}

/**
 * The show a recording belongs to, or null for a one-off (film). Jellyfin doesn't reliably flag recordings
 * as series (a recording's Name can be just its air date), so try each clue in turn: series name, the
 * series timer that made it, the recording's folder, then the name or file name with the date removed.
 */
function showOf(it: JfItem, timerNames: Map<string, string>): string | null {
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

/** Recordings made by Jellyfin Live TV, grouped by show (or listed individually for films), plus what is scheduled. */
export function RecordingsScreen({ onOpen, onPlay, onGoSources }: { onOpen: (id: string) => void; onPlay: (item: JfItem, resumeTicks: number) => void; onGoSources: () => void }) {
  const { jf } = useApp();
  const [items, setItems] = useState<JfItem[] | null>(null);
  const [timers, setTimers] = useState<JfTimer[]>([]);
  const [seriesTimers, setSeriesTimers] = useState<JfSeriesTimer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View_>(null);

  const load = useCallback(async () => {
    if (!jf) return;
    try {
      const [rec, t, st] = await Promise.all([jf.recordings(), jf.timers().catch(() => []), jf.seriesTimers().catch(() => [])]);
      setItems(rec);
      if (rec[0]) console.info('[orbit] sample recording from Jellyfin:', JSON.stringify(rec[0]));
      setTimers(t);
      setSeriesTimers(st);
      setError(null);
      prefetchPosters(jf, rec);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [jf]);
  useEffect(() => { load(); }, [load]);

  // Back leaves an opened show/schedule before leaving the screen.
  useEffect(() => {
    if (!view) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setView(null);
      return true;
    });
    return () => sub.remove();
  }, [view]);

  const groups = useMemo<Group[]>(() => {
    const m = new Map<string, Group>();
    const timerNames = new Map(seriesTimers.map((t) => [t.Id, t.Name] as const));
    for (const it of items ?? []) {
      const show = showOf(it, timerNames);
      const series = show !== null;
      const title = (show ?? it.Name) || 'Untitled';
      const key = `${series ? 's' : 'm'}:${title.toLowerCase()}`;
      const g = m.get(key) ?? { key, title, items: [], series };
      g.items.push(it);
      m.set(key, g);
    }
    return [...m.values()].sort((a, b) => a.title.localeCompare(b.title));
  }, [items, seriesTimers]);

  if (!jf) return <Empty title="Recordings" body="Sign in to your Jellyfin server (with Live TV set up) to see your recordings." action="Open Sources" onAction={onGoSources} />;
  if (error) return <Empty title="Recordings" body={`Could not load recordings: ${error}`} />;
  if (!items) return <Empty title="Recordings" body="Loading…" />;

  // ---- scheduled list ----------------------------------------------------
  if (view?.kind === 'scheduled') {
    const rows: { id: string; title: string; sub: string; cancel: () => Promise<void> }[] = [
      ...seriesTimers.map((s) => ({ id: `s${s.Id}`, title: s.Name, sub: `Series recording${s.ChannelName && !s.RecordAnyChannel ? ` · ${s.ChannelName}` : ''}`, cancel: () => jf.cancelSeriesTimer(s.Id) })),
      ...timers.map((t) => ({ id: `t${t.Id}`, title: t.Name, sub: `${t.ChannelName ?? ''} · ${when(t.StartDate)}`, cancel: () => jf.cancelTimer(t.Id) })),
    ];
    return (
      <ScrollView style={{ position: 'absolute', left: 356, top: 0, width: 900, height: 720 }} contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <T size={32} weight={500} style={{ marginTop: 26 }}>Scheduled</T>
        <T size={17} weight={300} color={colors.textSoft} style={{ marginBottom: 12 }}>Press OK to cancel a recording. Back returns.</T>
        {rows.length === 0 && <T size={20} weight={300} color={colors.textSoft}>Nothing is scheduled.</T>}
        {rows.map((r, i) => (
          <Focusable
            key={r.id}
            hasTVPreferredFocus={i === 0}
            onPress={async () => { try { await r.cancel(); } catch {} load(); }}
            style={{ minHeight: 64, paddingHorizontal: 18, justifyContent: 'center', borderWidth: 1, borderColor: 'transparent', borderBottomColor: colors.line }}
            focusedStyle={{ backgroundColor: 'rgba(8,36,160,0.55)', borderColor: '#8fb0ff' }}
          >
            <T size={21} weight={600} numberOfLines={1}>{r.title}</T>
            <T size={16} weight={300} color={colors.textSoft} numberOfLines={1}>{r.sub}</T>
          </Focusable>
        ))}
      </ScrollView>
    );
  }

  // ---- episodes of one show ----------------------------------------------------
  if (view?.kind === 'group') {
    const g = view.group;
    const eps = [...g.items].sort((a, b) => (b.StartDate ?? '').localeCompare(a.StartDate ?? ''));
    return (
      <View style={{ position: 'absolute', left: 344, top: 0, width: 912, height: 720 }}>
        <T size={32} weight={500} style={{ marginTop: 26, marginLeft: 12 }}>{g.title}</T>
        <T size={17} weight={300} color={colors.textSoft} style={{ marginBottom: 8, marginLeft: 12 }}>{eps.length} recording{eps.length === 1 ? '' : 's'}</T>
        <FlatList
          data={eps}
          numColumns={3}
          keyExtractor={(i) => i.Id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 30, paddingTop: 8, paddingHorizontal: 12 }}
          columnWrapperStyle={{ gap: 16, marginBottom: 16 }}
          renderItem={({ item }) => {
            const p = item.UserData?.PlaybackPositionTicks ?? 0;
            const live = item.Status === 'InProgress';
            return (
              <RecTile
                width={282}
                height={158}
                wide
                title={item.EpisodeTitle ?? item.Name}
                hint={`${g.title} ${item.ChannelName ?? ''}`}
                lookup={g.title}
                subtitle={item.StartDate ? when(item.StartDate) : undefined}
                jfUri={jf.landscape(item)}
                badge={live ? { label: 'recording', color: '#e5322d' } : undefined}
                progress={item.RunTimeTicks && p ? p / item.RunTimeTicks : undefined}
                onPress={() => onPlay(item, p > 30 * 10_000_000 ? p : 0)}
              />
            );
          }}
        />
      </View>
    );
  }

  // ---- grouped library -----------------------------------------------------------
  const scheduledCount = timers.length + seriesTimers.length;
  if (!groups.length && !scheduledCount) {
    return <Empty title="Recordings" body="Nothing recorded yet. Open the TV guide, hold OK on a programme (or press R) and choose Record." />;
  }
  type Cell = { kind: 'scheduled' } | { kind: 'group'; g: Group };
  const cells: Cell[] = [...(scheduledCount ? [{ kind: 'scheduled' } as Cell] : []), ...groups.map((g) => ({ kind: 'group', g }) as Cell)];

  return (
    <View style={{ position: 'absolute', left: 344, top: 0, width: 912, height: 720 }}>
      <T size={32} weight={500} style={{ marginTop: 26, marginBottom: 6, marginLeft: 12 }}>Recordings</T>
      <FlatList
        data={cells}
        numColumns={COLS}
        keyExtractor={(c) => (c.kind === 'scheduled' ? 'scheduled' : c.g.key)}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 30, paddingTop: 8, paddingHorizontal: 12 }}
        columnWrapperStyle={{ gap: 14, marginBottom: 14 }}
        initialNumToRender={15}
        windowSize={7}
        renderItem={({ item: c }) => {
          if (c.kind === 'scheduled') {
            return <Tile width={CARD_W} height={CARD_H} title="Scheduled" subtitle={`${scheduledCount} upcoming`} colors={['#8a1f2b', '#2a0a10']} badge={{ label: 'timers', color: '#e5322d' }} onPress={() => setView({ kind: 'scheduled' })} />;
          }
          const g = c.g;
          const first = g.items[0];
          const recording = g.items.some((i) => i.Status === 'InProgress');
          return (
            <RecTile
              width={CARD_W}
              height={CARD_H}
              hint={first.ChannelName}
              title={g.title}
              subtitle={g.series ? `${g.items.length} recording${g.items.length === 1 ? '' : 's'}` : first.ProductionYear ? String(first.ProductionYear) : 'Movie'}
              jfUri={jf.poster(first) ?? jf.landscape(first)}
              badge={recording ? { label: 'recording', color: '#e5322d' } : undefined}
              onPress={() => (g.series ? setView({ kind: 'group', group: g }) : onOpen(first.Id))}
            />
          );
        }}
      />
    </View>
  );
}
