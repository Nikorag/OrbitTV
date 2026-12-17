import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { T } from '../components/atoms/T/T';
import { Art } from '../components/atoms/Art/Art';
import { Focusable } from '../components/atoms/Focusable/Focusable';
import { RecTile } from '../components/molecules/RecTile/RecTile';
import { FocusStrip } from '../components/molecules/FocusStrip/FocusStrip';
import { fmtTime, gradFor } from '../data';
import { useApp } from '../state/AppState';
import { conflictLimit, conflictShort, conflictText, findConflicts } from '../lib/recordingConflicts';
import { colors } from '../theme';
import { useTitleArt } from '../lib/artwork';
import { runtimeLabel, TICKS } from '../lib/jellyfin';
import type { MediaClient, JfItem, JfSeriesTimer, JfTimer } from '../lib/jellyfin';
import { dayLabel, Group, lengthLabel, latestFirst, timeOf, when } from '../lib/recordingsView';
import { Eyebrow } from '../components/atoms/Eyebrow/Eyebrow';
import { ConfirmDialog } from '../components/organisms/ConfirmDialog/ConfirmDialog';
import { Button } from '../components/atoms/Button/Button';
import { SectionTitle } from '../components/molecules/SectionTitle/SectionTitle';

const RED = colors.live;

// ---- shared bits ----------------------------------------------------------

function Banner({ art, title, lookup, hint, children }: { art?: string; title: string; lookup?: string; hint?: string; children: React.ReactNode }) {
  const fallback = useTitleArt(art ? undefined : lookup ?? title, hint, true);
  return (
    <View style={{ width: 960, height: 300, overflow: 'hidden' }}>
      <Art uri={art ?? fallback.uri} placeholder={art ? undefined : fallback.placeholder} colors={gradFor(title)} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />
      <LinearGradient colors={['rgba(11,54,212,0.1)', colors.heroBlue]} locations={[0.3, 1]} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />
      <View style={{ position: 'absolute', left: 36, right: 36, bottom: 8, gap: 8 }}>{children}</View>
    </View>
  );
}

const itemMeta = (it: JfItem) =>
  [it.StartDate ? when(it.StartDate) : '', runtimeLabel(it.RunTimeTicks), it.ChannelName, it.OfficialRating].filter(Boolean).join(' · ');

// ---- one recording ----------------------------------------------------------

/** Detail page for a single recording: play / resume / start over / delete. */
export function RecordingPage({ jf, item, show, onPlay, onDeleted }: { jf: MediaClient; item: JfItem; show?: string; onPlay: (item: JfItem, resumeTicks: number) => void; onDeleted: (item: JfItem) => void }) {
  const [confirm, setConfirm] = useState(false);
  const pos = item.UserData?.PlaybackPositionTicks ?? 0;
  const resumable = pos > 30 * TICKS;
  const live = item.Status === 'InProgress';
  const title = show ?? item.Name;
  const ep = item.EpisodeTitle ?? (show && item.Name !== show ? item.Name : undefined);
  return (
    <>
      <ScrollView style={{ position: 'absolute', left: 320, top: 0, width: 960, height: 720 }} showsVerticalScrollIndicator={false}>
        <Banner art={jf.backdrop(item, 1280) ?? jf.landscape(item, 1280)} title={title} lookup={show} hint={item.ChannelName}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Eyebrow>{item.IsMovie ? 'RECORDED FILM' : 'RECORDING'}</Eyebrow>
            {live && <View style={{ backgroundColor: RED, paddingHorizontal: 8, paddingVertical: 1 }}><T size={13} weight={600}>RECORDING NOW</T></View>}
          </View>
          <T size={46} weight={600} numberOfLines={2}>{title}</T>
          {ep ? <T size={20} weight={500} color="#eef3ff" numberOfLines={1}>{ep}</T> : null}
          <T size={18} color={colors.textSoft}>{itemMeta(item)}</T>
        </Banner>
        <View style={{ paddingHorizontal: 36, paddingTop: 16, gap: 16 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Button preferred label={resumable ? `Resume from ${Math.floor(pos / TICKS / 60)}m` : live ? 'Watch from the start' : 'Play'} onPress={() => onPlay(item, resumable ? pos : 0)} />
            {resumable && <Button label="Start over" onPress={() => onPlay(item, 0)} />}
            <Button danger label="Delete" onPress={() => setConfirm(true)} />
          </View>
          {item.Overview ? <T size={19} weight={300} color="#eef3ff" style={{ lineHeight: 27, maxWidth: 860 }} numberOfLines={6}>{item.Overview}</T> : null}
          {item.UserData?.Played ? <T size={16} color={colors.textSoft}>Watched</T> : null}
        </View>
      </ScrollView>
      {confirm && (
        <ConfirmDialog
          eyebrow="DELETE RECORDING"
          title={ep ? `${title}: ${ep}` : title}
          lines={[item.StartDate ? when(item.StartDate) : '', live ? 'This is recording right now. Deleting it stops the recording and removes the file.' : 'This removes the recording from your server. It cannot be undone.'].filter(Boolean)}
          confirmLabel="Delete recording"
          onKeep={() => setConfirm(false)}
          onConfirm={async () => { await jf.deleteRecording(item.Id); onDeleted(item); }}
        />
      )}
    </>
  );
}

// ---- a show with several recordings -------------------------------------------------

/** Detail page for a series: play the next unwatched recording, browse every recording, delete them all. */
export function ShowPage({ jf, group, focusId, onPlay, onOpen, onDeletedAll }: { jf: MediaClient; group: Group; /** The recording to focus (the one just stepped back from) instead of the play button. */ focusId?: string; onPlay: (item: JfItem, resumeTicks: number) => void; onOpen: (item: JfItem) => void; onDeletedAll: (group: Group) => void }) {
  const [confirm, setConfirm] = useState(false);
  const scroller = useRef<any>(null);
  const stripY = useRef(0);
  const eps = [...group.items].sort(latestFirst);
  const latest = eps[0];
  // Next to watch: the oldest unwatched recording, else the newest.
  const next = [...eps].reverse().find((e) => !e.UserData?.Played) ?? latest;
  const unwatched = eps.filter((e) => !e.UserData?.Played).length;
  const pos = next.UserData?.PlaybackPositionTicks ?? 0;
  const resumable = pos > 30 * TICKS;
  const nextName = next.EpisodeTitle ?? next.Name;
  return (
    <>
      <ScrollView ref={scroller} style={{ position: 'absolute', left: 320, top: 0, width: 960, height: 720 }} showsVerticalScrollIndicator={false}>
        <Banner art={jf.backdrop(latest, 1280) ?? jf.landscape(latest, 1280)} title={group.title} lookup={group.title} hint={latest.ChannelName}>
          <Eyebrow>RECORDED SERIES</Eyebrow>
          <T size={46} weight={600} numberOfLines={2}>{group.title}</T>
          <T size={18} color={colors.textSoft}>{[`${eps.length} recording${eps.length === 1 ? '' : 's'}`, unwatched ? `${unwatched} unwatched` : 'all watched', latest.ChannelName].filter(Boolean).join(' · ')}</T>
        </Banner>
        <View style={{ paddingHorizontal: 36, paddingTop: 16, gap: 16 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Button preferred={!focusId || !eps.some((e) => e.Id === focusId)} onFocusChange={(f) => f && Platform.OS !== 'web' && scroller.current?.scrollTo({ y: 0, animated: true })} label={resumable ? `Resume ${nextName}` : `Play ${nextName}`} onPress={() => onPlay(next, resumable ? pos : 0)} />
            <Button danger onFocusChange={(f) => f && Platform.OS !== 'web' && scroller.current?.scrollTo({ y: 0, animated: true })} label="Delete all" onPress={() => setConfirm(true)} />
          </View>
          {latest.Overview ? <T size={19} weight={300} color="#eef3ff" style={{ lineHeight: 27, maxWidth: 860 }} numberOfLines={4}>{latest.Overview}</T> : null}
        </View>
        <View onLayout={(e) => { stripY.current = e.nativeEvent.layout.y; }}>
          <SectionTitle>Recordings</SectionTitle>
          <FocusStrip style={{ marginTop: 10 }}>
            {eps.map((e) => {
              const p = e.UserData?.PlaybackPositionTicks ?? 0;
              return (
                <RecTile
                  key={e.Id}
                  width={282}
                  height={158}
                  wide
                  title={e.EpisodeTitle ?? e.Name}
                  hint={`${group.title} ${e.ChannelName ?? ''}`}
                  lookup={group.title}
                  subtitle={[e.StartDate ? when(e.StartDate) : '', e.UserData?.Played ? 'watched' : ''].filter(Boolean).join(' · ')}
                  jfUri={jf.landscape(e)}
                  badge={e.Status === 'InProgress' ? { label: 'recording', color: RED } : undefined}
                  progress={e.RunTimeTicks && p ? p / e.RunTimeTicks : undefined}
                  preferred={e.Id === focusId}
                  onFocusChange={(f) => f && Platform.OS !== 'web' && scroller.current?.scrollTo({ y: Math.max(0, stripY.current - 70), animated: true })}
                  onPress={() => onOpen(e)}
                />
              );
            })}
          </FocusStrip>
        </View>
        <View style={{ height: 24 }} />
      </ScrollView>
      {confirm && (
        <ConfirmDialog
          eyebrow="DELETE ALL RECORDINGS"
          title={group.title}
          lines={[`${eps.length} recording${eps.length === 1 ? '' : 's'} will be removed from your server. This cannot be undone.`, 'To delete just one, open it from the list and choose Delete.']}
          confirmLabel={`Delete all ${eps.length}`}
          onKeep={() => setConfirm(false)}
          onConfirm={async () => { for (const e of eps) await jf.deleteRecording(e.Id); onDeletedAll(group); }}
        />
      )}
    </>
  );
}

// ---- schedule ---------------------------------------------------------------------

type Row = { id: string; clash?: string; clashShort?: string; title: string; channel?: string; start: string; end: string; overview?: string; fromSeries: boolean; cancel: () => Promise<void> };

/** Upcoming recordings grouped by day with the time up front, plus the series being recorded. */
export function ScheduledPage({ jf, timers, seriesTimers, onChanged }: { jf: MediaClient; timers: JfTimer[]; seriesTimers: JfSeriesTimer[]; onChanged: () => void }) {
  const { settings } = useApp();
  const [limit, setLimit] = useState(0);
  useEffect(() => { let alive = true; conflictLimit(jf, settings.recordingGuard).then((n) => { if (alive) setLimit(n); }).catch(() => {}); return () => { alive = false; }; }, [jf, settings.recordingGuard]);
  const conflicts = useMemo(() => findConflicts(timers, limit), [timers, limit]);
  const [pick, setPick] = useState<{ kind: 'timer'; row: Row } | { kind: 'series'; s: JfSeriesTimer } | null>(null);
  const rows: Row[] = [...timers]
    .sort((a, b) => a.StartDate.localeCompare(b.StartDate))
    .map((t) => ({ id: t.Id, clash: conflicts.get(t.Id) ? conflictText(conflicts.get(t.Id)!, limit, fmtTime) : undefined, clashShort: conflicts.get(t.Id) ? conflictShort(conflicts.get(t.Id)!) : undefined, title: t.Name, channel: t.ChannelName, start: t.StartDate, end: t.EndDate, overview: t.Overview, fromSeries: !!t.SeriesTimerId, cancel: () => jf.cancelTimer(t.Id) }));
  const days: { label: string; rows: Row[] }[] = [];
  for (const r of rows) {
    const label = dayLabel(r.start);
    const last = days[days.length - 1];
    if (last && last.label === label) last.rows.push(r);
    else days.push({ label, rows: [r] });
  }
  const rowStyle = { minHeight: 70, paddingHorizontal: 18, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 20, borderWidth: 1, borderColor: 'transparent', borderBottomColor: colors.line };
  const rowFocus = { backgroundColor: 'rgba(8,36,160,0.55)', borderColor: '#8fb0ff' };
  const first = useRef(true);

  return (
    <>
      <ScrollView style={{ position: 'absolute', left: 344, top: 0, width: 912, height: 720 }} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <T size={32} weight={500} style={{ marginTop: 26 }}>Scheduled</T>
        <T size={17} weight={300} color={colors.textSoft} style={{ marginBottom: 6 }}>
          {rows.length ? `${rows.length} recording${rows.length === 1 ? '' : 's'} coming up${conflicts.size ? ` (${conflicts.size} in conflict)` : ''}${rows[0] ? `, next ${dayLabel(rows[0].start).toLowerCase()} at ${timeOf(rows[0].start)}` : ''}. Press OK for details or to cancel.` : 'No single recordings are scheduled.'}
        </T>

        {days.map((d) => (
          <View key={d.label}>
            <T size={22} weight={600} color={colors.accent} style={{ marginTop: 20, marginBottom: 4, marginLeft: 18 }}>{d.label}</T>
            {d.rows.map((r) => {
              const preferred = first.current;
              first.current = false;
              return (
                <Focusable key={r.id} hasTVPreferredFocus={preferred} onPress={() => setPick({ kind: 'timer', row: r })} style={rowStyle} focusedStyle={rowFocus}>
                  <View style={{ width: 110 }}>
                    <T size={26} weight={600}>{timeOf(r.start)}</T>
                    <T size={15} weight={300} color={colors.textSoft}>{lengthLabel(r.start, r.end)}</T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T size={22} weight={600} numberOfLines={1}>{r.title}</T>
                    <T size={16} weight={300} color={colors.textSoft} numberOfLines={1}>{[r.channel, r.fromSeries ? 'from a series recording' : ''].filter(Boolean).join(' · ')}</T>
                    {r.clashShort ? <T size={15} weight={400} color="#ffb86b" numberOfLines={1}>{r.clashShort}</T> : null}
                  </View>
                  {r.clash ? <View style={{ backgroundColor: '#c77a1c', paddingHorizontal: 8, paddingVertical: 2 }}><T size={13} weight={600}>CLASH</T></View> : null}
                  <View style={{ backgroundColor: RED, paddingHorizontal: 8, paddingVertical: 2 }}><T size={13} weight={600}>REC</T></View>
                </Focusable>
              );
            })}
          </View>
        ))}

        {seriesTimers.length > 0 && (
          <View>
            <T size={22} weight={600} color={colors.accent} style={{ marginTop: 26, marginBottom: 4, marginLeft: 18 }}>Series recordings</T>
            <T size={15} weight={300} color={colors.textSoft} style={{ marginLeft: 18, marginBottom: 4 }}>Every new episode of these is recorded automatically.</T>
            {seriesTimers.map((s) => {
              const preferred = first.current;
              first.current = false;
              return (
                <Focusable key={s.Id} hasTVPreferredFocus={preferred} onPress={() => setPick({ kind: 'series', s })} style={rowStyle} focusedStyle={rowFocus}>
                  <View style={{ flex: 1 }}>
                    <T size={22} weight={600} numberOfLines={1}>{s.Name}</T>
                    <T size={16} weight={300} color={colors.textSoft} numberOfLines={1}>{[s.RecordAnyChannel ? 'Any channel' : s.ChannelName, s.RecordNewOnly ? 'new episodes only' : 'every episode'].filter(Boolean).join(' · ')}</T>
                  </View>
                  <View style={{ backgroundColor: RED, paddingHorizontal: 8, paddingVertical: 2 }}><T size={13} weight={600}>SERIES</T></View>
                </Focusable>
              );
            })}
          </View>
        )}
      </ScrollView>

      {pick?.kind === 'timer' && (
        <ConfirmDialog
          eyebrow="SCHEDULED RECORDING"
          title={pick.row.title}
          lines={[
            `${when(pick.row.start)} – ${timeOf(pick.row.end)}${lengthLabel(pick.row.start, pick.row.end) ? ` (${lengthLabel(pick.row.start, pick.row.end)})` : ''}`,
            pick.row.channel ?? '',
            pick.row.overview ?? '',
            pick.row.clash ?? '',
            pick.row.fromSeries ? 'Part of a series recording: cancelling this removes only this episode.' : '',
          ].filter(Boolean)}
          confirmLabel="Cancel this recording"
          onKeep={() => setPick(null)}
          onConfirm={async () => { await pick.row.cancel(); setPick(null); onChanged(); }}
        />
      )}
      {pick?.kind === 'series' && (
        <ConfirmDialog
          eyebrow="SERIES RECORDING"
          title={pick.s.Name}
          lines={[`${pick.s.RecordAnyChannel ? 'Any channel' : pick.s.ChannelName ?? ''} · ${pick.s.RecordNewOnly ? 'new episodes only' : 'every episode'}`, 'Cancelling stops future episodes being recorded. Existing recordings are kept.']}
          confirmLabel="Cancel series recording"
          onKeep={() => setPick(null)}
          onConfirm={async () => { await jf.cancelSeriesTimer(pick.s.Id); setPick(null); onChanged(); }}
        />
      )}
    </>
  );
}
