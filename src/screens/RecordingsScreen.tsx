import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, FlatList, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Art } from '../components/atoms/Art/Art';
import { T } from '../components/atoms/T/T';
import { Tile } from '../components/molecules/Tile/Tile';
import { HeroBanner as RecHero, HeroInfo, HERO_H, RED } from '../components/organisms/HeroBanner/HeroBanner';
import { RecTile } from '../components/molecules/RecTile/RecTile';
import { RecordingPage, ScheduledPage, ShowPage } from './RecordingPages';
import { Group, latestFirst, when } from '../lib/recordingsView';
import { Empty } from '../components/molecules/Empty/Empty';
import { useApp } from '../state/AppState';
import { gradFor } from '../data';
import { colors } from '../theme';
import { prefetchPosters } from '../lib/library';
import { useTitleArt } from '../lib/artwork';
import { runtimeLabel, TICKS } from '../lib/jellyfin';
import type { JellyfinClient, JfItem, JfSeriesTimer, JfTimer } from '../lib/jellyfin';

const TILE_W = 282; // landscape tiles, three to a row
const TILE_H = 158;

type View_ = { kind: 'show'; key: string } | { kind: 'rec'; id: string } | { kind: 'scheduled' } | null;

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



/** Control-room artwork for the Scheduled tile. */
const SCHEDULED_ART = require('../../assets/scheduled.jpg');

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

/** Recordings made by Jellyfin Live TV, grouped by show (or listed individually for films), plus what is scheduled. */
export function RecordingsScreen({ onPlay, onGoSources }: { onOpen?: (id: string) => void; onPlay: (item: JfItem, resumeTicks: number) => void; onGoSources: () => void }) {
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
      setTimers(t);
      setSeriesTimers(st);
      setError(null);
      prefetchPosters(jf, rec);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [jf]);
  useEffect(() => { load(); }, [load]);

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

  const recGroup = view?.kind === 'rec' ? groups.find((g) => g.items.some((i) => i.Id === view.id)) : undefined;

  // Back steps out one level: recording -> its show -> the list.
  useEffect(() => {
    if (!view) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setView(view.kind === 'rec' && recGroup?.series ? { kind: 'show', key: recGroup.key } : null);
      return true;
    });
    return () => sub.remove();
  }, [view, recGroup]);

  // After a delete: drop it locally straight away, refresh in the background, and step back.
  const removed = useCallback((gone: JfItem[], from: Group | undefined) => {
    const ids = new Set(gone.map((g) => g.Id));
    setItems((prev) => (prev ? prev.filter((i) => !ids.has(i.Id)) : prev));
    const stillThere = from?.series && from.items.some((i) => !ids.has(i.Id));
    setView(stillThere && from ? { kind: 'show', key: from.key } : null);
    load();
  }, [load]);

  if (!jf) return <Empty title="Recordings" body="Sign in to your Jellyfin server (with Live TV set up) to see your recordings." action="Open Sources" onAction={onGoSources} />;
  if (error) return <Empty title="Recordings" body={`Could not load recordings: ${error}`} />;
  if (!items) return <Empty title="Recordings" body="Loading…" />;

  // ---- scheduled ------------------------------------------------------------
  if (view?.kind === 'scheduled') {
    return <ScheduledPage jf={jf} timers={timers} seriesTimers={seriesTimers} onChanged={load} />;
  }

  // ---- one recording --------------------------------------------------------
  if (view?.kind === 'rec') {
    const item = items.find((i) => i.Id === view.id);
    if (item) {
      return <RecordingPage key={item.Id} jf={jf} item={item} show={recGroup?.series ? recGroup.title : undefined} onPlay={onPlay} onDeleted={(it) => removed([it], recGroup)} />;
    }
  }

  // ---- a show -----------------------------------------------------------------
  if (view?.kind === 'show') {
    const g = groups.find((x) => x.key === view.key);
    if (g) {
      return <ShowPage key={g.key} jf={jf} group={g} onPlay={onPlay} onOpen={(it) => setView({ kind: 'rec', id: it.Id })} onDeletedAll={(x) => removed(x.items, x)} />;
    }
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
          return <Tile width={TILE_W} height={TILE_H} title="Scheduled" subtitle={`${scheduledCount} upcoming`} colors={['#8a1f2b', '#2a0a10']} placeholder={SCHEDULED_ART} badge={{ label: 'timers', color: RED }} onFocusChange={(f) => f && onFocus()} onPress={() => setView({ kind: 'scheduled' })} />;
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
            onPress={() => setView(g.series ? { kind: 'show', key: g.key } : { kind: 'rec', id: first.Id })}
          />
        );
      }}
    />
  );
}
