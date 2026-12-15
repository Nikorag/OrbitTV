import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { T } from '../components/atoms/T/T';
import { useApp } from '../state/AppState';
import { fmtTime } from '../data';
import { findJfProgram, norm } from '../lib/recording';
import { conflictLimit, conflictText, findConflicts } from '../lib/recordingConflicts';
import type { JfProgram, JfTimer } from '../lib/jellyfin';
import { colors } from '../theme';
import { ChoiceDialog } from '../components/organisms/ChoiceDialog/ChoiceDialog';
import { PAD, Sheet, SheetRow } from './ui';
import type { Airing } from './WatchNow';
import { canRecord } from '../lib/mediaServer';

/** Options for a programme: watch, record once, record the series, favourite the channel. */
export function ProgrammeSheet({ airing, onWatch, onGuide, onClose }: { airing: Airing; onWatch: () => void; onGuide?: () => void; onClose: () => void }) {
  const { channel, prog } = airing;
  const { jf, settings, favourites, toggleFavourite } = useApp();
  const [jfProg, setJfProg] = useState<JfProgram | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const canRecordHere = !!jf && canRecord(jf.kind);
  const [clash, setClash] = useState<{ timer: JfTimer; text: string } | null>(null);

  const look = useCallback(async () => {
    if (!canRecordHere || !prog) return;
    try { setJfProg(await findJfProgram(jf!, channel, prog)); setNote(null); } catch (e) { setJfProg(null); setNote({ text: e instanceof Error ? e.message : String(e), error: true }); }
  }, [jf, canRecordHere, channel, prog]);
  useEffect(() => { look(); }, [look]);

  const record = async (fn: () => Promise<void>, match: (t: JfTimer) => boolean, done: string) => {
    setBusy(true);
    try {
      await fn();
      let text = done;
      try {
        const timers = await jf!.timers();
        const limit = await conflictLimit(jf!, settings.recordingGuard);
        const all = findConflicts(timers, limit);
        const mine = timers.find((t) => match(t) && all.has(t.Id));
        if (mine) { setClash({ timer: mine, text: conflictText(all.get(mine.Id)!, limit, fmtTime) }); text = ''; }
      } catch { /* can't check clashes: the recording is still set */ }
      setNote({ text });
      await look();
    } catch (e) {
      setNote({ text: `Failed: ${e instanceof Error ? e.message : String(e)}`, error: true });
    } finally { setBusy(false); }
  };
  const cancel = async (fn: () => Promise<void>, done: string) => {
    setBusy(true);
    try { await fn(); setNote({ text: done }); await look(); } catch (e) { setNote({ text: `Failed: ${e instanceof Error ? e.message : String(e)}`, error: true }); } finally { setBusy(false); }
  };

  const airingNow = !!prog && prog.start <= Date.now() && Date.now() < prog.stop;
  const ok = canRecordHere && !!jfProg && !busy;
  const fav = favourites.includes(channel.id);
  if (clash) {
    return (
      <ChoiceDialog
        eyebrow="RECORDING CLASH"
        title={`${clash.timer.Name} is scheduled, but it may not record`}
        lines={[clash.text]}
        choices={[
          { label: 'Keep both', run: () => { setClash(null); onClose(); } },
          { label: clash.timer.SeriesTimerId ? 'Cancel this episode' : 'Cancel this recording', danger: true, run: async () => { try { await jf!.cancelTimer(clash.timer.Id); } finally { setClash(null); onClose(); } } },
        ]}
        onBack={() => { setClash(null); onClose(); }}
      />
    );
  }
  return (
    <Sheet onClose={onClose}>
      <View style={{ padding: PAD, gap: 4 }}>
        <T size={13} weight={500} color={colors.accent}>{`${channel.num}  ${channel.name}`.toUpperCase()}</T>
        <T size={22} weight={500} numberOfLines={2}>{prog?.title ?? channel.name}</T>
        {prog ? <T size={15} weight={300} color={colors.textSoft}>{fmtTime(prog.start)} – {fmtTime(prog.stop)}</T> : null}
      </View>
      <SheetRow label={airingNow ? 'Watch now' : 'Watch channel'} onPress={onWatch} />
      {prog && canRecordHere && (jfProg?.TimerId
        ? <SheetRow label="Cancel recording" disabled={!ok} onPress={() => cancel(() => jf!.cancelTimer(jfProg.TimerId!), 'Recording cancelled.')} />
        : <SheetRow label={airingNow ? 'Record from now' : 'Record once'} disabled={!ok} onPress={() => record(() => jf!.recordProgram(jfProg!.Id), (t) => t.ProgramId === jfProg!.Id, 'Record request sent.')} />)}
      {prog && canRecordHere && (jfProg?.SeriesTimerId
        ? <SheetRow label="Cancel series recording" disabled={!ok} onPress={() => cancel(() => jf!.cancelSeriesTimer(jfProg.SeriesTimerId!), 'Series recording cancelled.')} />
        : <SheetRow label="Record series" disabled={!ok} onPress={() => record(() => jf!.recordSeries(jfProg!.Id), (t) => !!t.SeriesTimerId && norm(t.Name) === norm(prog.title), 'Series record request sent.')} />)}
      {onGuide && <SheetRow label="Channel guide" onPress={onGuide} />}
      <SheetRow label={fav ? 'Remove channel from favourites' : 'Add channel to favourites'} onPress={() => { toggleFavourite(channel.id); onClose(); }} />
      <SheetRow label="Close" onPress={onClose} />
      <T size={14} weight={300} color={note?.error ? colors.errorText : colors.textSoft} style={{ paddingHorizontal: PAD, paddingVertical: 10, minHeight: 40, lineHeight: 20 }}>
        {busy ? 'Working…' : note?.text ?? (prog && !canRecordHere ? (jf ? 'Recording needs Jellyfin or Emby.' : 'Sign in to Jellyfin or Emby in Settings to record.') : '')}
      </T>
    </Sheet>
  );
}
