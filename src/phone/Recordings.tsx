import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, ScrollView, View } from 'react-native';
import { T } from '../components/atoms/T/T';
import { Art } from '../components/atoms/Art/Art';
import { ConfirmDialog } from '../components/organisms/ConfirmDialog/ConfirmDialog';
import { useApp } from '../state/AppState';
import { fmtTime, gradFor } from '../data';
import { runtimeLabel, TICKS } from '../lib/jellyfin';
import type { JfItem, JfSeriesTimer, JfTimer, MediaClient } from '../lib/jellyfin';
import { conflictLimit, conflictShort, conflictText, findConflicts } from '../lib/recordingConflicts';
import { dayLabel, Group, groupRecordings, lengthLabel, latestFirst, timeOf, when } from '../lib/recordingsView';
import { prefetchPosters } from '../lib/library';
import { colors } from '../theme';
import { Back, Hint, PAD, Title } from './ui';
import { canRecord, SERVER_NAMES } from '../lib/mediaServer';

type View_ = { kind: 'show'; key: string } | { kind: 'rec'; id: string } | { kind: 'scheduled' } | null;

const Badge = ({ label, color }: { label: string; color: string }) => <View style={{ backgroundColor: color, paddingHorizontal: 6, height: 18, justifyContent: 'center' }}><T size={11} weight={600}>{label}</T></View>;
const Btn = ({ label, onPress, primary, danger }: { label: string; onPress: () => void; primary?: boolean; danger?: boolean }) => (
  <Pressable onPress={onPress} style={{ height: 46, borderRadius: 23, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: primary ? colors.white : 'transparent', borderWidth: primary ? 0 : 1, borderColor: danger ? colors.dangerBorder : colors.outline }}>
    <T size={15} weight={600} color={primary ? colors.bgB : danger ? colors.errorText : colors.white}>{label}</T>
  </Pressable>
);
function Header({ title, onBack }: { title: string; onBack: () => void }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: PAD }}><Back onPress={onBack} /><T size={22} weight={500} numberOfLines={1} style={{ flex: 1 }}>{title}</T></View>;
}

/** Recordings grouped by show (films listed alone), what is scheduled, and each recording's page: the same as the TV. */
export function PhoneRecordings({ onPlay, onSettings }: { onPlay: (item: JfItem, resumeTicks: number) => void; onSettings?: () => void }) {
  const { jf } = useApp();
  const [items, setItems] = useState<JfItem[] | null>(null);
  const [timers, setTimers] = useState<JfTimer[]>([]);
  const [seriesTimers, setSeriesTimers] = useState<JfSeriesTimer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View_>(null);

  const load = useCallback(async () => {
    if (!jf || !canRecord(jf.kind)) return;
    try {
      const [rec, t, st] = await Promise.all([jf.recordings(), jf.timers().catch(() => []), jf.seriesTimers().catch(() => [])]);
      setItems(rec); setTimers(t); setSeriesTimers(st); setError(null);
      prefetchPosters(jf, rec);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }, [jf]);
  useEffect(() => { load(); }, [load]);

  const groups = useMemo<Group[]>(() => groupRecordings(items ?? [], seriesTimers), [items, seriesTimers]);
  const recGroup = view?.kind === 'rec' ? groups.find((g) => g.items.some((i) => i.Id === view.id)) : undefined;

  // Back steps out one level: recording -> its show -> the list.
  useEffect(() => {
    if (!view) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setView(view.kind === 'rec' && recGroup?.series ? { kind: 'show', key: recGroup.key } : null); return true; });
    return () => sub.remove();
  }, [view, recGroup]);

  const removed = useCallback((gone: JfItem[], from: Group | undefined) => {
    const ids = new Set(gone.map((g) => g.Id));
    setItems((prev) => (prev ? prev.filter((i) => !ids.has(i.Id)) : prev));
    const stillThere = from?.series && from.items.some((i) => !ids.has(i.Id));
    setView(stillThere && from ? { kind: 'show', key: from.key } : null);
    load();
  }, [load]);

  if (!jf) return <><Title>Recordings</Title><Hint>Sign in to your Jellyfin or Emby server (with Live TV set up) to see your recordings.</Hint>{onSettings ? <Pressable onPress={onSettings} style={{ marginHorizontal: PAD, height: 46, borderRadius: 23, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' }}><T size={16} weight={600} color={colors.bgB}>Open Settings</T></Pressable> : null}</>;
  if (!canRecord(jf.kind)) return <><Title>Recordings</Title><Hint>{`Recording isn't available with ${SERVER_NAMES[jf.kind]}.`}</Hint></>;
  if (error) return <><Title>Recordings</Title><Hint>{`Could not load recordings: ${error}`}</Hint></>;
  if (!items) return <><Title>Recordings</Title><Hint>Loading…</Hint></>;

  if (view?.kind === 'scheduled') return <Scheduled jf={jf} timers={timers} seriesTimers={seriesTimers} onChanged={load} onBack={() => setView(null)} />;
  if (view?.kind === 'rec') {
    const item = items.find((i) => i.Id === view.id);
    if (item) return <RecordingPage key={item.Id} jf={jf} item={item} show={recGroup?.series ? recGroup.title : undefined} onPlay={onPlay} onDeleted={(it) => removed([it], recGroup)} onBack={() => setView(recGroup?.series ? { kind: 'show', key: recGroup.key } : null)} />;
  }
  if (view?.kind === 'show') {
    const g = groups.find((x) => x.key === view.key);
    if (g) return <ShowPage key={g.key} jf={jf} group={g} onPlay={onPlay} onOpen={(it) => setView({ kind: 'rec', id: it.Id })} onDeletedAll={(x) => removed(x.items, x)} onBack={() => setView(null)} />;
  }

  const scheduledCount = timers.length + seriesTimers.length;
  if (!groups.length && !scheduledCount) return <><Title>Recordings</Title><Hint>Nothing recorded yet. Open Watch Now, tap a programme and choose Record.</Hint></>;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
      <Title>Recordings</Title>
      {scheduledCount > 0 && (
        <Pressable onPress={() => setView({ kind: 'scheduled' })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: PAD, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.line }}>
          <View style={{ width: 120, aspectRatio: 16 / 9, backgroundColor: '#5a1520', alignItems: 'center', justifyContent: 'center' }}><T size={13} weight={600}>SCHEDULED</T></View>
          <View style={{ flex: 1 }}><T size={16} weight={500}>Scheduled</T><T size={13} weight={300} color={colors.textSoft}>{`${scheduledCount} upcoming${seriesTimers.length ? ` · ${seriesTimers.length} series` : ''}`}</T></View>
          <Badge label="TIMERS" color={colors.live} />
        </Pressable>
      )}
      {groups.map((g) => {
        const first = [...g.items].sort(latestFirst)[0];
        return (
          <Pressable key={g.key} onPress={() => setView(g.series ? { kind: 'show', key: g.key } : { kind: 'rec', id: first.Id })} style={{ flexDirection: 'row', gap: 12, paddingHorizontal: PAD, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line }}>
            <Art uri={jf.landscape(first, 320)} colors={gradFor(g.title)} style={{ width: 120, aspectRatio: 16 / 9 }} />
            <View style={{ flex: 1, gap: 2 }}>
              <T size={16} weight={500} numberOfLines={2}>{g.title}</T>
              <T size={13} weight={300} color={colors.textSoft} numberOfLines={1}>{[g.series ? `${g.items.length} recording${g.items.length === 1 ? '' : 's'}` : first.ProductionYear ? String(first.ProductionYear) : 'Film', first.ChannelName].filter(Boolean).join(' · ')}</T>
            </View>
            {g.items.some((i) => i.Status === 'InProgress') ? <Badge label="REC" color={colors.live} /> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const itemMeta = (it: JfItem) => [it.StartDate ? when(it.StartDate) : '', runtimeLabel(it.RunTimeTicks), it.ChannelName, it.OfficialRating].filter(Boolean).join(' · ');

function RecordingPage({ jf, item, show, onPlay, onDeleted, onBack }: { jf: MediaClient; item: JfItem; show?: string; onPlay: (item: JfItem, resumeTicks: number) => void; onDeleted: (item: JfItem) => void; onBack: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const pos = item.UserData?.PlaybackPositionTicks ?? 0;
  const resumable = pos > 30 * TICKS;
  const live = item.Status === 'InProgress';
  const title = show ?? item.Name;
  const ep = item.EpisodeTitle ?? (show && item.Name !== show ? item.Name : undefined);
  return (
    <>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <Art uri={jf.backdrop(item, 900) ?? jf.landscape(item, 900)} colors={gradFor(title)} style={{ width: '100%', aspectRatio: 16 / 9 }} />
        <Header title="" onBack={onBack} />
        <View style={{ paddingHorizontal: PAD, gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><T size={12} weight={500} color={colors.accent}>{item.IsMovie ? 'RECORDED FILM' : 'RECORDING'}</T>{live ? <Badge label="RECORDING NOW" color={colors.live} /> : null}</View>
          <T size={28} weight={500} numberOfLines={3}>{title}</T>
          {ep ? <T size={16} weight={500} color={colors.textSoft}>{ep}</T> : null}
          <T size={14} weight={300} color={colors.textSoft}>{itemMeta(item)}</T>
          {item.Overview ? <T size={15} weight={300} style={{ lineHeight: 22 }}>{item.Overview}</T> : null}
          {item.UserData?.Played ? <T size={14} color={colors.textSoft}>Watched</T> : null}
          <View style={{ gap: 10, marginTop: 8 }}>
            <Btn primary label={resumable ? `Resume from ${Math.floor(pos / TICKS / 60)}m` : live ? 'Watch from the start' : 'Play'} onPress={() => onPlay(item, resumable ? pos : 0)} />
            {resumable && <Btn label="Start over" onPress={() => onPlay(item, 0)} />}
            <Btn danger label="Delete" onPress={() => setConfirm(true)} />
          </View>
        </View>
      </ScrollView>
      {confirm && (
        <ConfirmDialog eyebrow="DELETE RECORDING" title={ep ? `${title}: ${ep}` : title}
          lines={[item.StartDate ? when(item.StartDate) : '', live ? 'This is recording right now. Deleting it stops the recording and removes the file.' : 'This removes the recording from your server. It cannot be undone.'].filter(Boolean)}
          confirmLabel="Delete recording" onKeep={() => setConfirm(false)} onConfirm={async () => { await jf.deleteRecording(item.Id); onDeleted(item); }} />
      )}
    </>
  );
}

function ShowPage({ jf, group, onPlay, onOpen, onDeletedAll, onBack }: { jf: MediaClient; group: Group; onPlay: (item: JfItem, resumeTicks: number) => void; onOpen: (item: JfItem) => void; onDeletedAll: (group: Group) => void; onBack: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const eps = [...group.items].sort(latestFirst);
  const latest = eps[0];
  const next = [...eps].reverse().find((e) => !e.UserData?.Played) ?? latest;
  const unwatched = eps.filter((e) => !e.UserData?.Played).length;
  const pos = next.UserData?.PlaybackPositionTicks ?? 0;
  const resumable = pos > 30 * TICKS;
  return (
    <>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <Art uri={jf.backdrop(latest, 900) ?? jf.landscape(latest, 900)} colors={gradFor(group.title)} style={{ width: '100%', aspectRatio: 16 / 9 }} />
        <Header title="" onBack={onBack} />
        <View style={{ paddingHorizontal: PAD, gap: 8 }}>
          <T size={12} weight={500} color={colors.accent}>{`SERIES · ${eps.length} RECORDING${eps.length === 1 ? '' : 'S'}`}</T>
          <T size={28} weight={500} numberOfLines={3}>{group.title}</T>
          <T size={14} weight={300} color={colors.textSoft}>{unwatched ? `${unwatched} unwatched` : 'All watched'}</T>
          <View style={{ gap: 10, marginTop: 6 }}>
            <Btn primary label={resumable ? `Resume ${next.EpisodeTitle ?? next.Name}` : `Play ${next.EpisodeTitle ?? next.Name}`} onPress={() => onPlay(next, resumable ? pos : 0)} />
            <Btn danger label="Delete all" onPress={() => setConfirm(true)} />
          </View>
          <T size={20} weight={500} style={{ marginTop: 16 }}>Recordings</T>
          {eps.map((e) => (
            <Pressable key={e.Id} onPress={() => onOpen(e)} style={{ flexDirection: 'row', gap: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.line }}>
              <Art uri={jf.landscape(e, 320)} colors={gradFor(e.Name)} style={{ width: 120, aspectRatio: 16 / 9 }} />
              <View style={{ flex: 1, gap: 2 }}>
                <T size={15} weight={500} numberOfLines={2}>{e.EpisodeTitle ?? e.Name}</T>
                <T size={13} weight={300} color={colors.textSoft} numberOfLines={2}>{[e.StartDate ? when(e.StartDate) : '', runtimeLabel(e.RunTimeTicks), e.UserData?.Played ? 'Watched' : '', e.Status === 'InProgress' ? 'Recording now' : ''].filter(Boolean).join(' · ')}</T>
              </View>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      {confirm && (
        <ConfirmDialog eyebrow="DELETE RECORDINGS" title={group.title} lines={[`This removes all ${eps.length} recording${eps.length === 1 ? '' : 's'} of this show from your server. It cannot be undone.`]}
          confirmLabel="Delete all" onKeep={() => setConfirm(false)} onConfirm={async () => { for (const e of eps) await jf.deleteRecording(e.Id); onDeletedAll(group); }} />
      )}
    </>
  );
}

type Row = { id: string; clash?: string; clashShort?: string; title: string; channel?: string; start: string; end: string; overview?: string; fromSeries: boolean; cancel: () => Promise<void> };

function Scheduled({ jf, timers, seriesTimers, onChanged, onBack }: { jf: MediaClient; timers: JfTimer[]; seriesTimers: JfSeriesTimer[]; onChanged: () => void; onBack: () => void }) {
  const { settings } = useApp();
  const [limit, setLimit] = useState(0);
  useEffect(() => { let alive = true; conflictLimit(jf, settings.recordingGuard).then((n) => { if (alive) setLimit(n); }).catch(() => {}); return () => { alive = false; }; }, [jf, settings.recordingGuard]);
  const conflicts = useMemo(() => findConflicts(timers, limit), [timers, limit]);
  const [pick, setPick] = useState<{ kind: 'timer'; row: Row } | { kind: 'series'; s: JfSeriesTimer } | null>(null);
  const rows: Row[] = [...timers].sort((a, b) => a.StartDate.localeCompare(b.StartDate)).map((t) => ({
    id: t.Id, clash: conflicts.get(t.Id) ? conflictText(conflicts.get(t.Id)!, limit, fmtTime) : undefined, clashShort: conflicts.get(t.Id) ? conflictShort(conflicts.get(t.Id)!) : undefined,
    title: t.Name, channel: t.ChannelName, start: t.StartDate, end: t.EndDate, overview: t.Overview, fromSeries: !!t.SeriesTimerId, cancel: () => jf.cancelTimer(t.Id),
  }));
  const days: { label: string; rows: Row[] }[] = [];
  for (const r of rows) {
    const label = dayLabel(r.start);
    const last = days[days.length - 1];
    if (last && last.label === label) last.rows.push(r); else days.push({ label, rows: [r] });
  }
  return (
    <>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <Header title="Scheduled" onBack={onBack} />
        <T size={14} weight={300} color={colors.textSoft} style={{ paddingHorizontal: PAD, marginBottom: 6 }}>
          {rows.length ? `${rows.length} recording${rows.length === 1 ? '' : 's'} coming up${conflicts.size ? ` (${conflicts.size} in conflict)` : ''}. Tap one for details or to cancel.` : 'No single recordings are scheduled.'}
        </T>
        {days.map((d) => (
          <View key={d.label}>
            <T size={18} weight={600} color={colors.accent} style={{ marginTop: 16, marginBottom: 4, paddingHorizontal: PAD }}>{d.label}</T>
            {d.rows.map((r) => (
              <Pressable key={r.id} onPress={() => setPick({ kind: 'timer', row: r })} style={{ minHeight: 64, paddingHorizontal: PAD, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: colors.line }}>
                <View style={{ width: 70 }}><T size={17} weight={600}>{timeOf(r.start)}</T><T size={12} weight={300} color={colors.textSoft}>{lengthLabel(r.start, r.end)}</T></View>
                <View style={{ flex: 1 }}>
                  <T size={15} weight={600} numberOfLines={1}>{r.title}</T>
                  <T size={13} weight={300} color={colors.textSoft} numberOfLines={1}>{[r.channel, r.fromSeries ? 'from a series' : ''].filter(Boolean).join(' · ')}</T>
                  {r.clashShort ? <T size={12} weight={400} color="#ffb86b" numberOfLines={1}>{r.clashShort}</T> : null}
                </View>
                {r.clash ? <Badge label="CLASH" color="#c77a1c" /> : null}
                <Badge label="REC" color={colors.live} />
              </Pressable>
            ))}
          </View>
        ))}
        {seriesTimers.length > 0 && (
          <View>
            <T size={18} weight={600} color={colors.accent} style={{ marginTop: 22, marginBottom: 2, paddingHorizontal: PAD }}>Series recordings</T>
            <T size={13} weight={300} color={colors.textSoft} style={{ paddingHorizontal: PAD, marginBottom: 4 }}>Every new episode of these is recorded automatically.</T>
            {seriesTimers.map((s) => (
              <Pressable key={s.Id} onPress={() => setPick({ kind: 'series', s })} style={{ minHeight: 60, paddingHorizontal: PAD, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: colors.line }}>
                <View style={{ flex: 1 }}>
                  <T size={15} weight={600} numberOfLines={1}>{s.Name}</T>
                  <T size={13} weight={300} color={colors.textSoft} numberOfLines={1}>{[s.RecordAnyChannel ? 'Any channel' : s.ChannelName, s.RecordNewOnly ? 'new episodes only' : 'every episode'].filter(Boolean).join(' · ')}</T>
                </View>
                <Badge label="SERIES" color={colors.live} />
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
      {pick?.kind === 'timer' && (
        <ConfirmDialog eyebrow="SCHEDULED RECORDING" title={pick.row.title}
          lines={[`${when(pick.row.start)} – ${timeOf(pick.row.end)}${lengthLabel(pick.row.start, pick.row.end) ? ` (${lengthLabel(pick.row.start, pick.row.end)})` : ''}`, pick.row.channel ?? '', pick.row.overview ?? '', pick.row.clash ?? '', pick.row.fromSeries ? 'Part of a series recording: cancelling this removes only this episode.' : ''].filter(Boolean)}
          confirmLabel="Cancel this recording" onKeep={() => setPick(null)} onConfirm={async () => { await pick.row.cancel(); setPick(null); onChanged(); }} />
      )}
      {pick?.kind === 'series' && (
        <ConfirmDialog eyebrow="SERIES RECORDING" title={pick.s.Name}
          lines={[`${pick.s.RecordAnyChannel ? 'Any channel' : pick.s.ChannelName ?? ''} · ${pick.s.RecordNewOnly ? 'new episodes only' : 'every episode'}`, 'Cancelling stops future episodes being recorded. Existing recordings are kept.']}
          confirmLabel="Cancel series recording" onKeep={() => setPick(null)} onConfirm={async () => { await jf.cancelSeriesTimer(pick.s.Id); setPick(null); onChanged(); }} />
      )}
    </>
  );
}
