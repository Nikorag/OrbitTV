import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { T } from '../components/atoms/T/T';
import { canRequest, requestMedia, SeerrConfig, SeerrResult, SeerrSeason, seerrSeasons, statusLabel } from '../lib/seerr';
import { colors } from '../theme';
import { PAD, Sheet } from './ui';

/** Request a film, or choose seasons of a show, through Seerr (the same logic as the TV dialog). */
export function RequestSheet({ item, cfg, onClose, onRequested }: { item: SeerrResult; cfg: SeerrConfig; onClose: () => void; onRequested?: () => void }) {
  const [status, setStatus] = useState(item.status);
  const [seasons, setSeasons] = useState<SeerrSeason[] | null>(item.kind === 'tv' ? null : []);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const isTv = item.kind === 'tv';

  useEffect(() => {
    if (!isTv) return;
    let alive = true;
    seerrSeasons(cfg, item.id).then((s) => {
      if (!alive) return;
      setSeasons(s);
      setPicked(new Set(s.filter((x) => canRequest(x.status)).map((x) => x.number)));
    }).catch((e) => { if (alive) { setSeasons([]); setNote({ text: e instanceof Error ? e.message : String(e), error: true }); } });
    return () => { alive = false; };
    // by value: `cfg` and `item` are new objects on every parent render, which used to reload the seasons and tick them all again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg.url, cfg.key, item.id, isTv]);

  const toggle = (n: number) => setPicked((p) => { const q = new Set(p); if (q.has(n)) q.delete(n); else q.add(n); return q; });
  const nothing = isTv ? !!seasons && seasons.length > 0 && seasons.every((s) => !canRequest(s.status)) : !canRequest(status);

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
    } finally { setBusy(false); }
  };

  const disabled = busy || nothing || (isTv && (seasons === null || picked.size === 0));
  return (
    <Sheet onClose={onClose}>
      <ScrollView style={{ maxHeight: 560 }} contentContainerStyle={{ padding: PAD, gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <View style={{ width: 90, height: 135, backgroundColor: '#0a1f78' }}>{item.poster ? <Image source={{ uri: item.poster }} style={{ width: 90, height: 135 }} resizeMode="cover" /> : null}</View>
          <View style={{ flex: 1, gap: 4 }}>
            <T size={12} weight={500} color={colors.accent}>{`${isTv ? 'TV SHOW' : 'FILM'}${item.year ? ` · ${item.year}` : ''}${statusLabel(status) ? ` · ${statusLabel(status).toUpperCase()}` : ''}`}</T>
            <T size={20} weight={500} numberOfLines={3}>{item.title}</T>
          </View>
        </View>
        {item.overview ? <T size={14} weight={300} color={colors.textSoft} numberOfLines={isTv ? 4 : 6} style={{ lineHeight: 20 }}>{item.overview}</T> : null}
        {isTv && seasons === null && <T size={15} weight={300} color={colors.textSoft}>Loading seasons…</T>}
        {isTv && seasons?.map((s) => {
          const open = canRequest(s.status);
          return (
            <Pressable key={s.number} disabled={!open} onPress={() => toggle(s.number)} style={{ minHeight: 44, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: colors.line, opacity: open ? 1 : 0.6 }}>
              <T size={17} weight={600} color={colors.accent} style={{ width: 20 }}>{picked.has(s.number) ? '✓' : ''}</T>
              <T size={16} weight={500} style={{ flex: 1 }}>{`Series ${s.number}${s.episodes ? ` · ${s.episodes} episodes` : ''}`}</T>
              {statusLabel(s.status) ? <T size={13} weight={300} color={colors.textSoft}>{statusLabel(s.status)}</T> : null}
            </Pressable>
          );
        })}
        <Pressable disabled={disabled} onPress={send} style={{ marginTop: 6, height: 48, borderRadius: 24, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.5 : 1 }}>
          <T size={16} weight={600} color={colors.bgB}>{busy ? 'Requesting…' : nothing ? statusLabel(status) || 'Already requested' : isTv ? `Request ${picked.size} season${picked.size === 1 ? '' : 's'}` : 'Request'}</T>
        </Pressable>
        <Pressable onPress={onClose} style={{ height: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.outline, alignItems: 'center', justifyContent: 'center' }}><T size={16} weight={600}>Close</T></Pressable>
        <T size={14} weight={300} color={note?.error ? colors.errorText : colors.ok} style={{ minHeight: 20 }}>{note?.text ?? ''}</T>
      </ScrollView>
    </Sheet>
  );
}
