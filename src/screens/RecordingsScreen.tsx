import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, FlatList, ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Art } from '../components/Art';
import { T } from '../components/T';
import { Tile } from '../components/Tile';
import { Empty } from '../components/Empty';
import { Focusable } from '../components/Focusable';
import { useApp } from '../state/AppState';
import { gradFor } from '../data';
import { colors } from '../theme';
import { prefetchPosters } from '../lib/library';
import { useTitleArt } from '../lib/artwork';
import { runtimeLabel, TICKS } from '../lib/jellyfin';
import type { JellyfinClient, JfItem, JfSeriesTimer, JfTimer } from '../lib/jellyfin';

const TILE_W = 282; // landscape tiles, three to a row
const TILE_H = 158;
const HERO_H = 252;
const RED = '#e5322d';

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


/** What the banner above the tiles shows for whichever tile has the cursor. */
type HeroInfo = {
  label: string;
  title: string;
  sub?: string;
  meta?: string;
  overview?: string;
  lines?: string[];
  recording?: boolean;
  progress?: number;
  jfUri?: string;
  lookup?: string;
  hint?: string;
};

const latestFirst = (a: JfItem, b: JfItem) => (b.StartDate ?? '').localeCompare(a.StartDate ?? '');

function heroForItem(it: JfItem, jf: JellyfinClient, show?: string): HeroInfo {
  const p = it.UserData?.PlaybackPositionTicks ?? 0;
  const title = show ?? it.Name;
  const ep = show ? it.EpisodeTitle ?? (it.Name !== show ? it.Name : undefined) : it.EpisodeTitle;
  return {
    label: show ? 'RECORDED' : it.IsMovie ? 'FILM' : 'RECORDED',
    title,
    sub: [ep, it.ChannelName].filter(Boolean).join(' · ') || undefined,
    meta: [it.StartDate ? when(it.StartDate) : '', runtimeLabel(it.RunTimeTicks), it.OfficialRating, it.UserData?.Played ? 'Watched' : ''].filter(Boolean).join(' · '),
    overview: it.Overview,
    recording: it.Status === 'InProgress',
    progress: it.RunTimeTicks && p > 30 * TICKS ? p / it.RunTimeTicks : undefined,
    jfUri: jf.landscape(it, 800),
    lookup: show,
    hint: `${show ?? ''} ${it.ChannelName ?? ''}`,
  };
}

function heroForGroup(g: Group, jf: JellyfinClient): HeroInfo {
  const latest = [...g.items].sort(latestFirst)[0];
  if (!g.series) return heroForItem(latest, jf);
  const h = heroForItem(latest, jf, g.title);
  const unwatched = g.items.filter((i) => !i.UserData?.Played).length;
  return {
    ...h,
    label: `SERIES · ${g.items.length} RECORDING${g.items.length === 1 ? '' : 'S'}`,
    sub: ['Latest', h.sub].filter(Boolean).join(': '),
    meta: [latest.StartDate ? when(latest.StartDate) : '', unwatched ? `${unwatched} unwatched` : 'All watched'].filter(Boolean).join(' · '),
    progress: undefined,
  };
}

function RecHeroArt({ info }: { info: HeroInfo }) {
  const art = useTitleArt(info.jfUri ? undefined : info.lookup ?? info.title, info.hint, true);
  return <Art uri={info.jfUri ?? art.uri} placeholder={info.jfUri ? undefined : art.placeholder} colors={gradFor(info.title)} style={{ position: 'absolute', right: 0, top: 0, width: 560, height: HERO_H }} />;
}

/** Banner across the top: artwork fading in from the right, details of the selected recording on the left. */
function RecHero({ info }: { info: HeroInfo | null }) {
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width: 912, height: HERO_H, overflow: 'hidden' }}>
      {info && <RecHeroArt info={info} />}
      <LinearGradient colors={['#0b36d4', '#0b36d4', 'rgba(11,54,212,0)']} locations={[0, 0.42, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', left: 0, top: 0, width: 912, height: HERO_H }} />
      <LinearGradient colors={['rgba(11,54,212,0)', 'rgba(11,54,212,0.9)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 50 }} />
      {info && (
        <View style={{ position: 'absolute', left: 24, top: 28, width: 470, gap: 5 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <T size={14} weight={600} color={colors.accent} style={{ letterSpacing: 2 }}>{info.label}</T>
            {info.recording && <View style={{ backgroundColor: RED, paddingHorizontal: 8, paddingVertical: 1 }}><T size={13} weight={600}>RECORDING NOW</T></View>}
          </View>
          <T size={36} weight={600} numberOfLines={1}>{info.title}</T>
          {info.sub ? <T size={19} weight={500} color="#eef3ff" numberOfLines={1}>{info.sub}</T> : null}
          {info.meta ? <T size={16} weight={300} color={colors.textSoft} numberOfLines={1}>{info.meta}</T> : null}
          {info.overview ? <T size={17} weight={300} color="#eef3ff" numberOfLines={3} style={{ lineHeight: 24, marginTop: 4 }}>{info.overview}</T> : null}
          {info.lines?.map((l, i) => <T key={i} size={17} weight={300} color="#eef3ff" numberOfLines={1}>{l}</T>)}
          {info.progress != null && (
            <View style={{ width: 300, height: 4, marginTop: 6, backgroundColor: 'rgba(255,255,255,0.3)' }}>
              <View style={{ width: `${Math.round(info.progress * 100)}%`, height: 4, backgroundColor: '#8ad4ff' }} />
            </View>
          )}
        </View>
      )}
    </View>
  );
}

type Cell = { kind: 'scheduled' } | { kind: 'group'; g: Group };

/** The hero plus a three-across grid of landscape tiles. Used for the list of shows and for one show's episodes. */
function TileGrid<I>({ data, keyOf, hero, renderTile, header }: { data: I[]; keyOf: (i: I) => string; hero: (i: I) => HeroInfo; renderTile: (i: I, onFocus: () => void) => React.ReactElement; header?: React.ReactNode }) {
  const [sel, setSel] = useState<HeroInfo | null>(() => (data[0] ? hero(data[0]) : null));
  return (
    <View style={{ position: 'absolute', left: 344, top: 0, width: 912, height: 720 }}>
      <RecHero info={sel} />
      {header}
      <FlatList
        style={{ position: 'absolute', left: 0, top: HERO_H, width: 912, height: 720 - HERO_H }}
        data={data}
        numColumns={3}
        keyExtractor={keyOf}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 30, paddingTop: 12, paddingHorizontal: 12 }}
        columnWrapperStyle={{ gap: 16, marginBottom: 16 }}
        initialNumToRender={9}
        windowSize={5}
        renderItem={({ item }) => renderTile(item, () => setSel(hero(item)))}
      />
    </View>
  );
}

type SchedRow = { id: string; series: boolean; title: string; channel?: string; start?: string; end?: string; overview?: string; newOnly?: boolean; fromSeries?: boolean; cancel: () => Promise<void> };

function ConfirmCancel({ row, onKeep, onCancel }: { row: SchedRow; onKeep: () => void; onCancel: () => void }) {
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onKeep(); return true; });
    return () => sub.remove();
  }, [onKeep]);
  const btn = { height: 50, paddingHorizontal: 26, justifyContent: 'center' as const, borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)' };
  const on = { backgroundColor: colors.focusBg, borderColor: colors.focusBorder };
  return (
    <View {...({ dataSet: { modal: '1' } } as any)} style={{ position: 'absolute', left: 0, top: 0, width: 1280, height: 720, backgroundColor: 'rgba(3,12,60,0.92)', zIndex: 100, elevation: 100, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 640, gap: 14 }}>
        <T size={14} weight={600} color={colors.accent} style={{ letterSpacing: 2 }}>{row.series ? 'SERIES RECORDING' : 'SCHEDULED RECORDING'}</T>
        <T size={32} weight={500} numberOfLines={2}>{row.title}</T>
        <T size={18} color={colors.textSoft}>{row.series ? 'Cancelling stops all future episodes being recorded.' : 'Cancel this recording?'}</T>
        <View style={{ height: 8 }} />
        <Focusable hasTVPreferredFocus onPress={onKeep} style={btn} focusedStyle={on}><T size={20} weight={500}>Keep it</T></Focusable>
        <Focusable onPress={onCancel} style={btn} focusedStyle={on}><T size={20} weight={500}>{row.series ? 'Cancel series recording' : 'Cancel recording'}</T></Focusable>
      </View>
    </View>
  );
}

/** Recordings made by Jellyfin Live TV, grouped by show (or listed individually for films), plus what is scheduled. */
export function RecordingsScreen({ onOpen, onPlay, onGoSources }: { onOpen: (id: string) => void; onPlay: (item: JfItem, resumeTicks: number) => void; onGoSources: () => void }) {
  const { jf } = useApp();
  const [items, setItems] = useState<JfItem[] | null>(null);
  const [timers, setTimers] = useState<JfTimer[]>([]);
  const [seriesTimers, setSeriesTimers] = useState<JfSeriesTimer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View_>(null);
  const [confirm, setConfirm] = useState<SchedRow | null>(null);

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
    const rows: SchedRow[] = [
      ...seriesTimers.map((s): SchedRow => ({ id: `s${s.Id}`, series: true, title: s.Name, channel: s.RecordAnyChannel ? 'Any channel' : s.ChannelName, newOnly: s.RecordNewOnly, cancel: () => jf.cancelSeriesTimer(s.Id) })),
      ...[...timers].sort((a, b) => a.StartDate.localeCompare(b.StartDate)).map((t): SchedRow => ({ id: `t${t.Id}`, series: false, title: t.Name, channel: t.ChannelName, start: t.StartDate, end: t.EndDate, overview: t.Overview, fromSeries: !!t.SeriesTimerId, cancel: () => jf.cancelTimer(t.Id) })),
    ];
    if (!rows.length) return <Empty title="Scheduled" body="Nothing is scheduled. Open the TV guide, hold OK on a future programme and choose Record." />;
    const heroOf = (r: SchedRow): HeroInfo => ({
      label: r.series ? 'SERIES RECORDING' : r.fromSeries ? 'SCHEDULED · FROM A SERIES' : 'SCHEDULED',
      title: r.title,
      sub: r.channel,
      meta: r.series
        ? r.newOnly ? 'New episodes only' : 'Every episode'
        : [r.start ? when(r.start) : '', r.start && r.end ? runtimeLabel((Date.parse(r.end) - Date.parse(r.start)) * 10_000) : ''].filter(Boolean).join(' · '),
      overview: r.overview ?? 'Press OK to cancel this recording.',
      lookup: r.title,
      hint: r.channel,
    });
    return (
      <>
        <TileGrid
          key={rows.map((r) => r.id).join()}
          data={rows}
          keyOf={(r) => r.id}
          hero={heroOf}
          renderTile={(r, onFocus) => (
            <RecTile
              width={TILE_W}
              height={TILE_H}
              wide
              title={r.title}
              lookup={r.title}
              hint={r.channel}
              subtitle={r.series ? `Series${r.channel ? ` · ${r.channel}` : ''}` : [r.channel, r.start ? when(r.start) : ''].filter(Boolean).join(' · ')}
              badge={{ label: r.series ? 'series' : 'timer', color: RED }}
              onFocusChange={(f) => f && onFocus()}
              onPress={() => setConfirm(r)}
            />
          )}
        />
        {confirm && <ConfirmCancel row={confirm} onKeep={() => setConfirm(null)} onCancel={async () => { try { await confirm.cancel(); } catch {} setConfirm(null); load(); }} />}
      </>
    );
  }

  // ---- episodes of one show ----------------------------------------------------
  if (view?.kind === 'group') {
    const g = view.group;
    const eps = [...g.items].sort(latestFirst);
    return (
      <TileGrid
        data={eps}
        keyOf={(i) => i.Id}
        hero={(i) => heroForItem(i, jf, g.title)}
        renderTile={(item, onFocus) => {
          const p = item.UserData?.PlaybackPositionTicks ?? 0;
          return (
            <RecTile
              width={TILE_W}
              height={TILE_H}
              wide
              title={item.EpisodeTitle ?? item.Name}
              hint={`${g.title} ${item.ChannelName ?? ''}`}
              lookup={g.title}
              subtitle={item.StartDate ? when(item.StartDate) : undefined}
              jfUri={jf.landscape(item)}
              badge={item.Status === 'InProgress' ? { label: 'recording', color: RED } : undefined}
              progress={item.RunTimeTicks && p ? p / item.RunTimeTicks : undefined}
              onFocusChange={(f) => f && onFocus()}
              onPress={() => onPlay(item, p > 30 * TICKS ? p : 0)}
            />
          );
        }}
      />
    );
  }

  // ---- grouped library -----------------------------------------------------------
  const scheduledCount = timers.length + seriesTimers.length;
  if (!groups.length && !scheduledCount) {
    return <Empty title="Recordings" body="Nothing recorded yet. Open the TV guide, hold OK on a programme (or press R) and choose Record." />;
  }
  const cells: Cell[] = [...(scheduledCount ? [{ kind: 'scheduled' } as Cell] : []), ...groups.map((g) => ({ kind: 'group', g }) as Cell)];
  const upcoming = [...timers].sort((a, b) => a.StartDate.localeCompare(b.StartDate));
  const scheduledHero = (): HeroInfo => ({
    label: 'SCHEDULED',
    title: 'Upcoming recordings',
    sub: `${scheduledCount} scheduled${seriesTimers.length ? ` · ${seriesTimers.length} series` : ''}`,
    lines: upcoming.slice(0, 3).map((t) => `${t.Name} · ${when(t.StartDate)}`),
    lookup: undefined,
  });

  return (
    <TileGrid
      data={cells}
      keyOf={(c) => (c.kind === 'scheduled' ? 'scheduled' : c.g.key)}
      hero={(c) => (c.kind === 'scheduled' ? scheduledHero() : heroForGroup(c.g, jf))}
      renderTile={(c, onFocus) => {
        if (c.kind === 'scheduled') {
          return <Tile width={TILE_W} height={TILE_H} title="Scheduled" subtitle={`${scheduledCount} upcoming`} colors={['#8a1f2b', '#2a0a10']} badge={{ label: 'timers', color: RED }} onFocusChange={(f) => f && onFocus()} onPress={() => setView({ kind: 'scheduled' })} />;
        }
        const g = c.g;
        const first = [...g.items].sort(latestFirst)[0];
        return (
          <RecTile
            width={TILE_W}
            height={TILE_H}
            wide
            hint={first.ChannelName}
            title={g.title}
            subtitle={g.series ? `${g.items.length} recording${g.items.length === 1 ? '' : 's'}` : first.ProductionYear ? String(first.ProductionYear) : 'Film'}
            jfUri={jf.landscape(first)}
            badge={g.items.some((i) => i.Status === 'InProgress') ? { label: 'recording', color: RED } : undefined}
            onFocusChange={(f) => f && onFocus()}
            onPress={() => (g.series ? setView({ kind: 'group', group: g }) : onOpen(first.Id))}
          />
        );
      }}
    />
  );
}
