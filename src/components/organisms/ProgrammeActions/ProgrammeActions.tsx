import React, { useCallback, useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { T } from '../../atoms/T/T';
import { useApp } from '../../../state/AppState';
import { fmtTime } from '../../../data';
import { findJfProgram, norm } from '../../../lib/recording';
import { conflictLimit, conflictText, findConflicts } from '../../../lib/recordingConflicts';
import type { JfProgram, JfTimer } from '../../../lib/jellyfin';
import type { LiveChannel } from '../../../lib/m3u';
import type { EpgProgramme } from '../../../lib/xmltv';
import { colors } from '../../../theme';
import { Eyebrow } from '../../atoms/Eyebrow/Eyebrow';
import { ModalScrim } from '../../atoms/ModalScrim/ModalScrim';
import { Button } from '../../atoms/Button/Button';

type Props = {
  channel: LiveChannel;
  prog?: EpgProgramme;
  isFavourite: boolean;
  onToggleFavourite: () => void;
  onWatch: () => void;
  onClose: () => void;
  /** A recording was scheduled or cancelled. */
  onChanged?: () => void;
};

/** Options for a guide entry: watch, record it, record the series, favourite the channel. */
export function ProgrammeActions({ channel, prog, isFavourite, onToggleFavourite, onWatch, onClose, onChanged }: Props) {
  const { jf, settings } = useApp();
  const [clash, setClash] = useState<{ timer: JfTimer; text: string } | null>(null);
  const [jfProg, setJfProg] = useState<JfProgram | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  const refresh = useCallback(async () => {
    if (!jf || !prog) { setChecked(true); return; }
    try {
      setJfProg(await findJfProgram(jf, channel, prog));
      setNote(null);
    } catch (e) {
      setJfProg(null);
      setNote({ text: e instanceof Error ? e.message : String(e), error: true });
    } finally {
      setChecked(true);
    }
  }, [jf, channel, prog]);
  useEffect(() => { refresh(); }, [refresh]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      onChanged?.();
      onClose(); // done: back to the guide
    } catch (e) {
      setNote({ text: `Failed: ${e instanceof Error ? e.message : String(e)}`, error: true });
    } finally {
      setBusy(false);
    }
  };

  /** Schedule a recording, then warn if it clashes with others instead of silently closing. */
  const record = async (fn: () => Promise<void>, match: (t: JfTimer) => boolean) => {
    setBusy(true);
    try {
      await fn();
      onChanged?.();
      let found: { timer: JfTimer; text: string } | null = null;
      try {
        const [timers, limit] = [await jf!.timers(), await conflictLimit(jf!, settings.recordingGuard)];
        const all = findConflicts(timers, limit);
        const mine = timers.find((t) => match(t) && all.has(t.Id));
        if (mine) found = { timer: mine, text: conflictText(all.get(mine.Id)!, limit, fmtTime) };
      } catch { /* can't check: just carry on */ }
      if (found) setClash(found); else onClose();
    } catch (e) {
      setNote({ text: `Failed: ${e instanceof Error ? e.message : String(e)}`, error: true });
    } finally {
      setBusy(false);
    }
  };

  const canRecord = !!jf && !!jfProg && !busy;
  const airing = !!prog && prog.start <= Date.now() && Date.now() < prog.stop;

  if (clash) {
    return (
      <ModalScrim tint={colors.scrimSoft}>
        <View style={{ width: 640, gap: 14 }}>
          <Eyebrow color="#ffb86b">RECORDING CLASH</Eyebrow>
          <T size={32} weight={500} numberOfLines={2}>{clash.timer.Name} is scheduled, but it may not record</T>
          <T size={19} weight={300} color={colors.textSoft} style={{ lineHeight: 27 }}>{clash.text}</T>
          <View style={{ height: 8 }} />
          <Button size="large" preferred label="Keep both" onPress={onClose} />
          <Button size="large" label={clash.timer.SeriesTimerId ? 'Cancel this episode' : 'Cancel this recording'} onPress={busy ? undefined : async () => {
            setBusy(true);
            try { await jf!.cancelTimer(clash.timer.Id); onChanged?.(); onClose(); }
            catch (e) { setNote({ text: `Could not cancel it: ${e instanceof Error ? e.message : String(e)}`, error: true }); }
            finally { setBusy(false); }
          }} />
          {note?.error ? <T size={17} color={colors.errorText}>{note.text}</T> : null}
        </View>
      </ModalScrim>
    );
  }

  return (
    <ModalScrim tint={colors.scrimSoft}>
      <View style={{ width: 640, gap: 14 }}>
        <Eyebrow>{`${channel.num}  ${channel.name}`.toUpperCase()}</Eyebrow>
        <T size={32} weight={500} numberOfLines={2}>{prog?.title ?? channel.name}</T>
        {prog && <T size={18} color={colors.textSoft}>{fmtTime(prog.start)} – {fmtTime(prog.stop)}</T>}
        <View style={{ height: 8 }} />
        <Button size="large" preferred label={airing ? 'Watch now' : 'Watch channel'} onPress={onWatch} />
        {prog && (jfProg?.TimerId ? (
          <Button size="large" label="Cancel recording" disabled={!canRecord} onPress={() => run(() => jf!.cancelTimer(jfProg.TimerId!))} />
        ) : (
          <Button size="large" label={airing ? 'Record from now' : 'Record'} disabled={!canRecord} onPress={() => record(() => jf!.recordProgram(jfProg!.Id), (t) => t.ProgramId === jfProg!.Id)} />
        ))}
        {prog && (jfProg?.SeriesTimerId ? (
          <Button size="large" label="Cancel series recording" disabled={!canRecord} onPress={() => run(() => jf!.cancelSeriesTimer(jfProg.SeriesTimerId!))} />
        ) : (
          <Button size="large" label="Record series" disabled={!canRecord} onPress={() => record(() => jf!.recordSeries(jfProg!.Id), (t) => !!t.SeriesTimerId && norm(t.Name) === norm(prog!.title))} />
        ))}
        <Button size="large" label={isFavourite ? 'Remove from favourites' : 'Add channel to favourites'} onPress={() => { onToggleFavourite(); onClose(); }} />
        <Button size="large" label="Close" onPress={onClose} />
        <T size={17} weight={300} color={note?.error ? colors.errorText : colors.ok} style={{ minHeight: 44, lineHeight: 24 }}>
          {busy ? 'Working…' : note?.text ?? (!jf ? 'Sign in to Jellyfin in Settings to record.' : !checked ? 'Checking Jellyfin…' : '')}
        </T>
      </View>
    </ModalScrim>
  );
}
