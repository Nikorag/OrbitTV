import React, { useEffect, useState } from 'react';
import { BackHandler, Image, ScrollView, View } from 'react-native';
import { T } from '../../atoms/T/T';
import { Focusable } from '../../atoms/Focusable/Focusable';
import { canRequest, requestMedia, SeerrConfig, SeerrResult, SeerrSeason, seerrSeasons, statusLabel } from '../../../lib/seerr';
import { colors } from '../../../theme';
import { Eyebrow } from '../../atoms/Eyebrow/Eyebrow';
import { ModalScrim } from '../../atoms/ModalScrim/ModalScrim';
import { Button } from '../../atoms/Button/Button';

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
    // by value: `cfg` and `item` are new objects on every parent render, which used to reload the seasons and tick them all again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg.url, cfg.key, item.kind, item.id]);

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
    <ModalScrim tint={colors.scrimDeep}>
      <View style={{ width: 860, flexDirection: 'row', gap: 32 }}>
        <View style={{ width: 200, height: 300, backgroundColor: '#0a1f78' }}>
          {item.poster ? <Image source={{ uri: item.poster }} style={{ width: 200, height: 300 }} resizeMode="cover" /> : null}
        </View>
        <View style={{ flex: 1, gap: 10 }}>
          <Eyebrow>{`${isTv ? 'TV SHOW' : 'FILM'}${item.year ? ` · ${item.year}` : ''}${statusLabel(status) ? ` · ${statusLabel(status).toUpperCase()}` : ''}`}</Eyebrow>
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
                    style={{ minHeight: 40, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: colors.line, opacity: open ? 1 : 0.6 }}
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
            <Button size="large"
              preferred
              disabled={busy || nothingToRequest || (isTv && (seasons === null || count === 0))}
              label={busy ? 'Requesting…' : nothingToRequest ? (statusLabel(status) || 'Already requested') : isTv ? `Request ${count} season${count === 1 ? '' : 's'}` : 'Request'}
              onPress={send}
            />
            <Button size="large" label="Close" onPress={onClose} />
          </View>
          <T size={17} weight={300} color={note?.error ? colors.errorText : colors.ok} style={{ minHeight: 24 }}>{note?.text ?? ''}</T>
        </View>
      </View>
    </ModalScrim>
  );
}
