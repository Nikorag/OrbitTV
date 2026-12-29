import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BACK, useBack } from '../../../lib/back';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import qrcode from 'qrcode-generator';
import { T } from '../../atoms/T/T';
import { Button } from '../../atoms/Button/Button';
import { ModalScrim } from '../../atoms/ModalScrim/ModalScrim';
import { colors } from '../../../theme';
import { buildSetupPage, parseSetupChanges, SETUP_TABS, SetupChanges, SetupSource, SetupTab } from '../../../lib/phoneSetup';
import { LIFETIME_MS, startPhoneSetup } from '../../../lib/phoneSetupNative';
import type { Settings } from '../../../lib/storage';
import type { IptvSource } from '../../../lib/sources';

type Props = { settings: Settings; sources?: IptvSource[]; /** The tab the form opens on. */ tab?: SetupTab; onChange: (patch: Partial<Settings>) => void; onAddSource?: (s: SetupSource) => void; onSignIn?: (password: string) => void; onDisconnect?: () => void; onClose: () => void };

/** starting -> ready -> saved | expired, or failed; "New code" goes back to starting. */
type Stage = { at: 'starting' } | { at: 'ready'; url: string } | { at: 'saved'; what: string } | { at: 'expired' } | { at: 'failed'; why: string };

const QUIET = 4;

/** A QR code for `text` as an SVG: one dark path plus a white background that includes the required quiet zone. */
export function QrCode({ text, size = 300 }: { text: string; size?: number }) {
  const { count, d } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let path = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) path += `M${c + QUIET} ${r + QUIET}h1v1h-1z`;
    return { count: n, d: path };
  }, [text]);
  const box = count + QUIET * 2;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${box} ${box}`}>
      <Rect width={box} height={box} fill="#ffffff" />
      <Path d={d} fill="#000000" />
    </Svg>
  );
}

/** "media server, 2 playlists": what arrived, so it can be checked without leaving the dialog. */
function summary({ settings, sources, password }: SetupChanges): string {
  const keys = Object.keys(settings);
  const tab = (id: SetupTab) => SETUP_TABS.find((t) => t.id === id)!.fields.some((f) => keys.includes(f.key));
  return [
    ...(password || tab('server') ? ['media server'] : []),
    ...(sources.length ? [`${sources.length} playlist${sources.length === 1 ? '' : 's'}`] : []),
    ...(tab('apps') ? ['requests and artwork'] : []),
  ].join(', ');
}

/**
 * Shows a QR code that opens a settings form on the phone. The form is served by the TV itself over the home network, so
 * no outside server is involved. Each code works for one save and ten minutes.
 */
export function PhoneSetupModal({ settings, sources = [], tab, onChange, onAddSource, onSignIn, onDisconnect, onClose }: Props) {
  const [stage, setStage] = useState<Stage>({ at: 'starting' });
  const [round, setRound] = useState(0);
  const [minutes, setMinutes] = useState(LIFETIME_MS / 60_000);
  // The page is built when a code is made. Settings that change afterwards must not restart the server.
  const latest = useRef({ settings, sources, onChange, onAddSource, onSignIn, onDisconnect });
  latest.current = { settings, sources, onChange, onAddSource, onSignIn, onDisconnect };

  useBack(BACK.overlay, () => { onClose(); });

  useEffect(() => {
    let stop: (() => void) | undefined;
    let dead = false;
    const until = Date.now() + LIFETIME_MS;
    setStage({ at: 'starting' });
    setMinutes(LIFETIME_MS / 60_000);
    const tick = setInterval(() => {
      const left = until - Date.now();
      setMinutes(Math.ceil(left / 60_000));
      if (left > 0) return;
      clearInterval(tick);
      stop?.();
      setStage((x) => (x.at === 'ready' ? { at: 'expired' } : x));
    }, 1000);
    startPhoneSetup((key, nonce) => buildSetupPage(latest.current.settings, latest.current.sources, key, nonce, tab), (json) => {
      const l = latest.current;
      const changes = parseSetupChanges(json);
      const { settings: patch, sources: added, password } = changes;
      // Switching server type drops the old session, as the Media server row on the TV does.
      const switched = !!patch.serverKind && patch.serverKind !== l.settings.serverKind;
      if (switched) l.onDisconnect?.();
      if (Object.keys(patch).length) l.onChange(patch);
      added.forEach((x) => l.onAddSource?.(x));
      // A playlist has no account: it "signs in" by loading, whenever its address or the server type was just set.
      const loadPlaylist = (patch.serverKind ?? l.settings.serverKind) === 'm3u' && (switched || !!patch.jfUrl);
      if (password || loadPlaylist) l.onSignIn?.(password ?? '');
      clearInterval(tick);
      if (!dead) setStage({ at: 'saved', what: summary(changes) });
    }).then((s) => { if (dead) s.stop(); else { stop = s.stop; setStage((x) => (x.at === 'starting' ? { at: 'ready', url: s.url } : x)); } }, (e) => !dead && setStage({ at: 'failed', why: e instanceof Error ? e.message : String(e) }));
    return () => { dead = true; clearInterval(tick); stop?.(); };
  }, [round, tab]);

  const again = stage.at === 'saved' || stage.at === 'expired' || stage.at === 'failed';
  return (
    <ModalScrim tint={colors.scrimSoft}>
      <View style={{ width: 860, alignItems: 'center', gap: 18 }}>
        <T size={30} weight={500}>Set up from your phone</T>
        {stage.at === 'failed' ? (
          <T size={20} weight={300} color={colors.errorText}>{stage.why}</T>
        ) : stage.at === 'starting' ? (
          <T size={20} weight={300}>Starting…</T>
        ) : stage.at === 'expired' ? (
          <T size={20} weight={300}>That code has run out. Nothing was changed.</T>
        ) : stage.at === 'saved' ? (
          <T size={22} weight={600} color={colors.ok}>Saved from your phone{stage.what ? `: ${stage.what}` : ''}</T>
        ) : (
          <>
            <QrCode text={stage.url} size={330} />
            <T size={20} weight={300} style={{ textAlign: 'center', lineHeight: 28 }}>
              Scan this with your phone's camera, fill in the form and press Save. The phone must be on the same home network as this TV. What you type is encrypted and goes straight to this TV.
            </T>
            <T size={18} weight={300} color={colors.textSoft}>Works once, for the next {minutes === 1 ? 'minute' : `${minutes} minutes`}. Don't share a picture of it.</T>
          </>
        )}
        <View style={{ flexDirection: 'row', gap: 14 }}>
          {again && <Button key="again" label="New code" onPress={() => setRound((n) => n + 1)} paddingX={30} />}
          <Button key="done" label={stage.at === 'ready' ? 'Cancel' : 'Done'} onPress={onClose} preferred paddingX={30} />
        </View>
      </View>
    </ModalScrim>
  );
}
