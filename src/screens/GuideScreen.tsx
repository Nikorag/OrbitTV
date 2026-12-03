import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Platform, View } from 'react-native';
import { T } from '../components/atoms/T/T';
import { useTVEventHandler } from '../lib/tv';
import { Focusable } from '../components/atoms/Focusable/Focusable';
import { Empty } from '../components/molecules/Empty/Empty';
import { ProgrammeActions } from '../components/organisms/ProgrammeActions/ProgrammeActions';
import { dbg } from '../lib/dbg';
import { recordingState } from '../lib/recording';
import type { JfTimer } from '../lib/jellyfin';
import { useApp } from '../state/AppState';
import { fmtTime } from '../data';
import type { LiveChannel } from '../lib/m3u';
import type { EpgProgramme } from '../lib/xmltv';
import { colors } from '../theme';

const HALF_HOUR = 30 * 60000;
const PX_PER_HALF_HOUR = 180;
const GRID_W = 4 * PX_PER_HALF_HOUR; // two hours visible
const ROW_H = 48;

type Cell = { key: string; w: number; s: number; e: number; title?: string; prog?: EpgProgramme };

function useNow(ms: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

function Tag({ children }: { children: string }) {
  return (
    <View style={{ borderWidth: 1, borderColor: colors.white, paddingHorizontal: 4 }}>
      <T size={12} weight={600}>{children}</T>
    </View>
  );
}

/** Red dot = recording scheduled; two overlapping dots = series recording. */
function RecDots({ state }: { state: 0 | 1 | 2 }) {
  if (!state) return null;
  const dot = { position: 'absolute' as const, top: 19, width: 12, height: 12, borderRadius: 6, backgroundColor: colors.live, borderWidth: 1.5, borderColor: colors.white };
  return (
    <>
      {state === 2 && <View style={{ ...dot, right: 20 }} />}
      <View style={{ ...dot, right: 8 }} />
    </>
  );
}

type RowProps = { c: LiveChannel; isSel: boolean; fav: boolean; selT: number; gridFocused: boolean; layoutRow: (c: LiveChannel) => Cell[]; timers: JfTimer[] };

/** One channel row. Memoised so moving the cursor only redraws the rows that actually changed. */
const GuideRow = React.memo(function GuideRow({ c, isSel, fav, selT, gridFocused, layoutRow, timers }: RowProps) {
  const cells = layoutRow(c);
  return (
    <View style={{ flexDirection: 'row', height: ROW_H, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.2)', backgroundColor: isSel ? 'rgba(255,255,255,0.14)' : 'transparent' }}>
      <View style={{ width: 200, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, gap: 8 }}>
        <T size={17} weight={isSel ? 600 : 400} numberOfLines={1} style={{ flex: 1 }}>{fav ? '★ ' : ''}{c.name}</T>
        <T size={17} weight={isSel ? 600 : 400}>{String(c.num)}</T>
      </View>
      {cells.map((cell) => {
        const on = isSel && selT >= cell.s && selT < cell.e;
        return cell.title ? (
          <View
            key={cell.key}
            style={{ width: cell.w, height: ROW_H, borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.3)', paddingHorizontal: 12, justifyContent: 'center', overflow: 'hidden', backgroundColor: on ? (gridFocused ? colors.progFocus : 'rgba(255,255,255,0.18)') : 'transparent' }}
          >
            <T size={17} weight={on ? 600 : 400} numberOfLines={1} style={{ paddingRight: 26 }}>{cell.title}</T>
            {cell.prog && timers.length > 0 && <RecDots state={recordingState(timers, c, cell.prog)} />}
          </View>
        ) : (
          <View key={cell.key} style={{ width: cell.w }} />
        );
      })}
    </View>
  );
});

function Pill({ label, onPress, wide }: { label: string; onPress: () => void; wide?: boolean }) {
  return (
    <Focusable
      noAutoFocus
      onPress={onPress}
      style={{ height: 34, paddingHorizontal: 14, minWidth: wide ? 150 : 56, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.outline }}
      focusedStyle={{ backgroundColor: colors.focusBg, borderColor: colors.focusBorder }}
    >
      <T size={15} weight={500} numberOfLines={1}>{label}</T>
    </Focusable>
  );
}

type Props = {
  favouritesOnly?: boolean;
  /** Channel group filter, chosen in the sidebar's guide menu. */
  group?: string;
  /** The grid takes remote focus (false while the filter menu is the active zone). */
  focusGrid?: boolean;
  onPlay: (c: LiveChannel) => void;
  onGoSources: () => void;
};

export function GuideScreen({ favouritesOnly, group = 'All', focusGrid = true, onPlay, onGoSources }: Props) {
  const { jf, channels, epg, programmesFor, settings, favourites, toggleFavourite, liveStatus } = useApp();
  const now = useNow(30000);
  const [shift, setShift] = useState(0); // in half-hours
  const [selId, setSelId] = useState<string | null>(null);
  const [selT, setSelT] = useState<number | null>(null); // time cursor, kept while moving between channels
  const [gridFocused, setGridFocused] = useState(false);
  const [timers, setTimers] = useState<JfTimer[]>([]);
  const loadTimers = React.useCallback(() => { jf?.timers().then(setTimers, () => {}); }, [jf]);
  useEffect(() => { loadTimers(); }, [loadTimers]);
  const [actions, setActions] = useState<{ c: LiveChannel; p?: EpgProgramme } | null>(null);
  const listRef = useRef<FlatList<LiveChannel>>(null);

  const baseStart = Math.floor(now / HALF_HOUR) * HALF_HOUR;
  const wStart = baseStart + shift * HALF_HOUR;
  const wEnd = wStart + 4 * HALF_HOUR;

  const byGroup = settings.groupBy === 'Playlist group';
  const activeGroup = group;

  const list = useMemo(() => {
    let l = channels;
    if (favouritesOnly) l = l.filter((c) => favourites.includes(c.id));
    if (byGroup && activeGroup !== 'All') l = l.filter((c) => c.group === activeGroup);
    if (settings.hideEmpty === 'On' && epg) {
      const withData = l.filter((c) => programmesFor(c).length > 0);
      if (withData.length) l = withData; // never hide everything just because ids don't match
    }
    if (!byGroup) l = [...l].sort((a, b) => a.num - b.num);
    return l;
  }, [channels, favouritesOnly, favourites, byGroup, activeGroup, settings.hideEmpty, epg, programmesFor]);

  const layoutRow = useCallback((c: LiveChannel): Cell[] => {
    const progs = programmesFor(c).filter((p) => p.stop > wStart && p.start < wEnd);
    if (!progs.length) return [{ key: 'none', w: GRID_W, s: wStart, e: wEnd, title: epg ? 'No guide data' : c.name }];
    const cells: Cell[] = [];
    let cursor = wStart;
    for (const p of progs) {
      const s = Math.max(p.start, cursor);
      const e = Math.min(p.stop, wEnd);
      if (e <= s) continue;
      if (s > cursor) cells.push({ key: `gap${cursor}`, s: cursor, e: s, w: Math.round(((s - cursor) / HALF_HOUR) * PX_PER_HALF_HOUR) });
      const w = Math.round(((e - s) / HALF_HOUR) * PX_PER_HALF_HOUR);
      if (w >= 24) cells.push({ key: `${p.start}`, w, s, e, title: p.title, prog: p });
      else cells.push({ key: `s${p.start}`, s, e, w: Math.max(w, 0) });
      cursor = e;
    }
    return cells;
  }, [programmesFor, wStart, wEnd, epg]);

  // ---- D-pad: up/down change channel, left/right move through time ---------
  const curIdx = Math.max(0, list.findIndex((c) => c.id === selId));
  const curCh = list[curIdx];
  const t = Math.min(Math.max(selT ?? now, wStart), wEnd - 1);
  const progAt = (c: LiveChannel | undefined, at: number) => (c ? programmesFor(c).find((p) => p.start <= at && at < p.stop) : undefined);
  const curProg = progAt(curCh, t);
  const curStart = curProg ? curProg.start : Math.floor(t / HALF_HOUR) * HALF_HOUR;
  const atLeftEdge = curStart <= baseStart;
  const atTop = curIdx === 0;

  const goTime = (nt: number) => {
    setSelT(nt);
    const k = Math.floor((nt - baseStart) / HALF_HOUR);
    if (k < shift) setShift(k);
    else if (k > shift + 3) setShift(k - 3);
  };

  useTVEventHandler((e) => {
    if (!gridFocused || !curCh) return;
    if (e.eventType === 'longSelect' && Platform.OS === 'web') { setActions({ c: curCh, p: curProg }); return; } // keyboard: R or O
    if (e.eventType === 'up' || e.eventType === 'down') {
      const ni = Math.min(Math.max(curIdx + (e.eventType === 'down' ? 1 : -1), 0), list.length - 1);
      if (ni === curIdx) return;
      setSelT(t);
      setSelId(list[ni].id);
      listRef.current?.scrollToIndex({ index: ni, viewPosition: 0.4, animated: false });
    } else if (e.eventType === 'right') {
      goTime(curProg ? curProg.stop : curStart + HALF_HOUR);
    } else if (e.eventType === 'left') {
      if (!atLeftEdge) goTime(curStart - 1);
    }
  });

  if (!channels.length) {
    return (
      <Empty
        title={favouritesOnly ? 'No favourites yet' : liveStatus.kind === 'busy' ? 'Loading channels…' : 'No channels yet'}
        body={favouritesOnly ? 'Hold OK on a channel in the TV guide and choose Add channel to favourites.' : liveStatus.message ?? 'Add your IPTV playlist (and optionally an XMLTV guide) in Sources.'}
        action={favouritesOnly ? undefined : 'Open Sources'}
        onAction={onGoSources}
      />
    );
  }
  if (!list.length) {
    return <Empty title="No favourites yet" body="Hold OK on a channel in the TV guide and choose Add channel to favourites." />;
  }

  const cur = { c: curCh };
  const prog = curProg;
  const mins = prog ? Math.round((prog.stop - prog.start) / 60000) : 0;
  const timing = prog ? (prog.start <= now ? `Started at ${fmtTime(prog.start)}` : `Starts at ${fmtTime(prog.start)}`) : '';

  return (
    <>
      <View style={{ position: 'absolute', left: 356, top: 26, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ backgroundColor: colors.white, paddingHorizontal: 10, paddingVertical: 3 }}>
          <T size={16} weight={600} color={colors.bgB}>{String(cur.c.num)}</T>
        </View>
        <T size={16} color={colors.textSoft} numberOfLines={1} style={{ maxWidth: 420 }}>{cur.c.name}</T>
      </View>

      <View style={{ position: 'absolute', right: 30, top: 20, flexDirection: 'row', gap: 8 }}>
        <Pill label="◀ 2h" onPress={() => setShift((s) => s - 4)} />
        <Pill label="Now" onPress={() => setShift(0)} />
        <Pill label="2h ▶" onPress={() => setShift((s) => s + 4)} />
      </View>

      <T size={32} weight={500} style={{ position: 'absolute', left: 356, top: 62, width: 860 }} numberOfLines={1}>{prog?.title ?? cur.c.name}</T>
      <View style={{ position: 'absolute', left: 356, top: 114, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {mins > 0 && <T size={17}>{mins}m</T>}
        {/\bHD\b/i.test(cur.c.name) && <Tag>HD</Tag>}
        <T size={17}>{timing || cur.c.group}</T>
      </View>
      <T size={18} weight={300} color="#eef3ff" style={{ position: 'absolute', left: 356, top: 148, width: 860, lineHeight: 25 }} numberOfLines={3}>
        {prog?.desc ?? 'Press OK to watch. Hold OK (or press R) for options: record, favourite.'}
      </T>

      <View style={{ position: 'absolute', left: 356, top: 246, width: 924, height: 44, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.3)' }}>
        <T size={17} weight={600} style={{ width: 200, paddingHorizontal: 14 }}>{shift === 0 ? 'Today' : new Date(wStart).toLocaleDateString(undefined, { weekday: 'short' })}</T>
        {[0, 1, 2, 3].map((i) => (
          <T key={i} size={17} weight={600} style={{ width: PX_PER_HALF_HOUR, paddingLeft: 12 }}>{fmtTime(wStart + i * HALF_HOUR)}</T>
        ))}
      </View>

      <Focusable
        hasTVPreferredFocus={focusGrid}
        trap={['right', 'down', ...(atLeftEdge ? [] : ['left' as const]), ...(atTop ? [] : ['up' as const])]}
        onFocusChange={setGridFocused}
        onPress={() => (prog && prog.start > now ? setActions({ c: cur.c, p: prog }) : onPlay(cur.c))}
        onLongPress={() => setActions({ c: cur.c, p: prog })}
        style={{ position: 'absolute', left: 356, top: 290, width: 924, height: 430 }}
      >
      <FlatList
        ref={listRef}
        scrollEnabled={false}
        style={{ width: 924, height: 430 }}
        data={list}
        extraData={`${wStart}|${favourites.length}|${cur.c.id}|${t}|${gridFocused}|${timers.length}`}
        keyExtractor={(c) => c.id}
        showsVerticalScrollIndicator={false}
        getItemLayout={(_, i) => ({ length: ROW_H, offset: ROW_H * i, index: i })}
        initialNumToRender={10}
        windowSize={7}
        renderItem={({ item: c }) => (
          <GuideRow
            c={c}
            isSel={c.id === cur.c.id}
            fav={favourites.includes(c.id)}
            selT={c.id === cur.c.id ? t : 0}
            gridFocused={gridFocused}
            layoutRow={layoutRow}
            timers={timers}
          />
        )}
      />
      </Focusable>
      {actions && (
        <ProgrammeActions
          channel={actions.c}
          prog={actions.p}
          isFavourite={favourites.includes(actions.c.id)}
          onToggleFavourite={() => toggleFavourite(actions.c.id)}
          onWatch={() => { const c = actions.c; setActions(null); onPlay(c); }}
          onClose={() => setActions(null)}
          onChanged={loadTimers}
        />
      )}
    </>
  );
}
