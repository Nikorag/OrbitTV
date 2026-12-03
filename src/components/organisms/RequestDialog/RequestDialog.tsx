import React, { useEffect, useState } from 'react';
import { BackHandler, Image, ScrollView, View } from 'react-native';
import { T } from '../../atoms/T/T';
import { Focusable } from '../../atoms/Focusable/Focusable';
import { canRequest, requestMedia, SeerrConfig, SeerrResult, SeerrSeason, seerrSeasons, statusLabel } from '../../../lib/seerr';
import { colors } from '../../../theme';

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

/** Request a film, or choose seasons of a show, through Seerr. */
export function RequestDialog({ item, cfg, onClose, onRequested }: { item: SeerrResult; cfg: SeerrConfig; onClose: () => void; onRequested?: () => void }) {
  const [status, setStatus] = useState(item.status);
  const [seasons, setSeasons] = useState<SeerrSeason[] | null>(item.kind === 'tv' ? null : []);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => sub.remove();
  }, [onClose]);

  useEffect(() => {
    if (item.kind !== 'tv') return;
    let alive = true;
    seerrSeasons(cfg, item.id).then((s) => {
      if (!alive) return;
      setSeasons(s);
      setPicked(new Set(s.filter((x) => canRequest(x.status)).map((x) => x.number))); // everything still missing, ticked
    }).catch((e) => { if (alive) { setSeasons([]); setNote({ text: e instanceof Error ? e.message : String(e), error: true }); } });
    return () => { alive = false; };
  }, [cfg, item]);

  const toggle = (n: number) => setPicked((p) => { const q = new Set(p); if (q.has(n)) q.delete(n); else q.add(n); return q; });
  const isTv = item.kind === 'tv';
  const nothingToRequest = isTv ? !!seasons && seasons.length > 0 && seasons.every((s) => !canRequest(s.status)) : !canRequest(status);
  const count = picked.size;

  const send = async () => {
    setBusy(true);
    setNote(null);
    try {
      await requestMedia(cfg, item.kind, item.id, isTv ? [...picked].sort((a, b) => a - b) : undefined);
      setStatus(2);
      setNote({ text: 'Requested. Seerr will let you know when it is available.' });
      onRequested?.();
      if (isTv) setSeasons((s) => s?.map((x) => (picked.has(x.number) ? { ...x, status: 2 } : x)) ?? s);
      setPicked(new Set());
    } catch (e) {
      setNote({ text: e instanceof Error ? e.message : String(e), error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View {...({ dataSet: { modal: '1' } } as any)} style={{ position: 'absolute', left: 0, top: 0, width: 1280, height: 720, backgroundColor: 'rgba(3,12,60,0.95)', zIndex: 100, elevation: 100, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 860, flexDirection: 'row', gap: 32 }}>
        <View style={{ width: 200, height: 300, backgroundColor: '#0a1f78' }}>
          {item.poster ? <Image source={{ uri: item.poster }} style={{ width: 200, height: 300 }} resizeMode="cover" /> : null}
        </View>
        <View style={{ flex: 1, gap: 10 }}>
          <T size={14} weight={600} color={colors.accent} style={{ letterSpacing: 2 }}>{`${isTv ? 'TV SHOW' : 'FILM'}${item.year ? ` · ${item.year}` : ''}${statusLabel(status) ? ` · ${statusLabel(status).toUpperCase()}` : ''}`}</T>
          <T size={32} weight={500} numberOfLines={2}>{item.title}</T>
          {item.overview ? <T size={17} weight={300} color={colors.textSoft} numberOfLines={isTv ? 3 : 5} style={{ lineHeight: 24 }}>{item.overview}</T> : null}

          {isTv && (
            <ScrollView style={{ maxHeight: 190 }} contentContainerStyle={{ gap: 6 }}>
              {seasons === null && <T size={18} weight={300} color={colors.textSoft}>Loading seasons…</T>}
              {seasons?.map((s) => {
                const open = canRequest(s.status);
                return (
                  <Focusable
                    key={s.number}
                    onPress={open ? () => toggle(s.number) : undefined}
                    style={{ minHeight: 40, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', opacity: open ? 1 : 0.6 }}
                    focusedStyle={{ backgroundColor: colors.focusBg, borderColor: colors.focusBorder }}
                  >
                    <T size={19} weight={600} color={colors.accent} style={{ width: 22 }}>{picked.has(s.number) ? '✓' : ''}</T>
                    <T size={19} weight={500} style={{ flex: 1 }}>{`Series ${s.number}${s.episodes ? ` · ${s.episodes} episodes` : ''}`}</T>
                    {statusLabel(s.status) ? <T size={16} weight={300} color={colors.textSoft}>{statusLabel(s.status)}</T> : null}
                  </Focusable>
                );
              })}
            </ScrollView>
          )}

          <View style={{ height: 4 }} />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Btn
              preferred
              disabled={busy || nothingToRequest || (isTv && (seasons === null || count === 0))}
              label={busy ? 'Requesting…' : nothingToRequest ? (statusLabel(status) || 'Already requested') : isTv ? `Request ${count} season${count === 1 ? '' : 's'}` : 'Request'}
              onPress={send}
            />
            <Btn label="Close" onPress={onClose} />
          </View>
          <T size={17} weight={300} color={note?.error ? '#ffb4b4' : '#9af0c0'} style={{ minHeight: 24 }}>{note?.text ?? ''}</T>
        </View>
      </View>
    </View>
  );
}
