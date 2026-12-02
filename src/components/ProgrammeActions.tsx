import React, { useCallback, useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { T } from './T';
import { Focusable } from './Focusable';
import { useApp } from '../state/AppState';
import { fmtTime } from '../data';
import { findJfProgram } from '../lib/recording';
import type { JfProgram } from '../lib/jellyfin';
import type { LiveChannel } from '../lib/m3u';
import type { EpgProgramme } from '../lib/xmltv';
import { colors } from '../theme';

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

function Btn({ label, onPress, preferred, disabled }: { label: string; onPress: () => void; preferred?: boolean; disabled?: boolean }) {
  return (
    <Focusable
      onPress={disabled ? undefined : onPress}
      hasTVPreferredFocus={preferred}
      style={{ height: 50, paddingHorizontal: 26, justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)', opacity: disabled ? 0.45 : 1 }}
      focusedStyle={{ backgroundColor: colors.focusBg, borderColor: colors.focusBorder }}
    >
      <T size={20} weight={500}>{label}</T>
    </Focusable>
  );
}

/** Options for a guide entry: watch, record it, record the series, favourite the channel. */
export function ProgrammeActions({ channel, prog, isFavourite, onToggleFavourite, onWatch, onClose, onChanged }: Props) {
  const { jf } = useApp();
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

  const canRecord = !!jf && !!jfProg && !busy;
  const airing = !!prog && prog.start <= Date.now() && Date.now() < prog.stop;

  return (
    <View {...({ dataSet: { modal: '1' } } as any)} style={{ position: 'absolute', left: 0, top: 0, width: 1280, height: 720, backgroundColor: 'rgba(3,12,60,0.92)', zIndex: 100, elevation: 100, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 640, gap: 14 }}>
        <T size={14} weight={600} color={colors.accent} style={{ letterSpacing: 2 }}>{`${channel.num}  ${channel.name}`.toUpperCase()}</T>
        <T size={32} weight={500} numberOfLines={2}>{prog?.title ?? channel.name}</T>
        {prog && <T size={18} color={colors.textSoft}>{fmtTime(prog.start)} – {fmtTime(prog.stop)}</T>}
        <View style={{ height: 8 }} />
        <Btn preferred label={airing ? 'Watch now' : 'Watch channel'} onPress={onWatch} />
        {prog && (jfProg?.TimerId ? (
          <Btn label="Cancel recording" disabled={!canRecord} onPress={() => run(() => jf!.cancelTimer(jfProg.TimerId!))} />
        ) : (
          <Btn label={airing ? 'Record from now' : 'Record'} disabled={!canRecord} onPress={() => run(() => jf!.recordProgram(jfProg!.Id))} />
        ))}
        {prog && (jfProg?.SeriesTimerId ? (
          <Btn label="Cancel series recording" disabled={!canRecord} onPress={() => run(() => jf!.cancelSeriesTimer(jfProg.SeriesTimerId!))} />
        ) : (
          <Btn label="Record series" disabled={!canRecord} onPress={() => run(() => jf!.recordSeries(jfProg!.Id))} />
        ))}
        <Btn label={isFavourite ? 'Remove from favourites' : 'Add channel to favourites'} onPress={() => { onToggleFavourite(); onClose(); }} />
        <Btn label="Close" onPress={onClose} />
        <T size={17} weight={300} color={note?.error ? '#ffb4b4' : '#9af0c0'} style={{ minHeight: 44, lineHeight: 24 }}>
          {busy ? 'Working…' : note?.text ?? (!jf ? 'Sign in to Jellyfin in Sources to record.' : !checked ? 'Checking Jellyfin…' : '')}
        </T>
      </View>
    </View>
  );
}
