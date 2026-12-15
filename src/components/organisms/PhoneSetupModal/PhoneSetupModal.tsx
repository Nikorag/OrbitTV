import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import qrcode from 'qrcode-generator';
import { T } from '../../atoms/T/T';
import { Button } from '../../atoms/Button/Button';
import { ModalScrim } from '../../atoms/ModalScrim/ModalScrim';
import { colors } from '../../../theme';
import { buildSetupPage, parseSetupChanges, SetupSource } from '../../../lib/phoneSetup';
import { startPhoneSetup } from '../../../lib/phoneSetupNative';
import type { Settings } from '../../../lib/storage';
import type { IptvSource } from '../../../lib/sources';

type Props = { settings: Settings; sources?: IptvSource[]; onChange: (patch: Partial<Settings>) => void; onAddSource?: (s: SetupSource) => void; onSignIn?: (password: string) => void; onDisconnect?: () => void; onClose: () => void };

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

/** Shows a QR code that opens a settings form on the phone. The form is served by the TV itself over the home network, so no outside server is involved. */
export function PhoneSetupModal({ settings, sources = [], onChange, onAddSource, onSignIn, onDisconnect, onClose }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saves, setSaves] = useState(0);
  const kindRef = useRef(settings.serverKind);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => sub.remove();
  }, [onClose]);

  useEffect(() => {
    let stop: (() => void) | undefined;
    let dead = false;
    startPhoneSetup(buildSetupPage(settings, sources), (json) => {
      const { settings: patch, sources: added, password } = parseSetupChanges(json);
      // Switching server type drops the old session, as the Media server row on the TV does.
      const switched = !!patch.serverKind && patch.serverKind !== kindRef.current;
      if (patch.serverKind && switched) { onDisconnect?.(); kindRef.current = patch.serverKind; }
      if (Object.keys(patch).length) onChange(patch);
      added.forEach((x) => onAddSource?.(x));
      // A playlist has no account: it "signs in" by loading, whenever its address or the server type was just set.
      const loadPlaylist = kindRef.current === 'm3u' && (switched || !!patch.jfUrl);
      if (password || loadPlaylist) onSignIn?.(password ?? '');
      if (Object.keys(patch).length || added.length || password) setSaves((n) => n + 1);
    }).then((s) => { if (dead) s.stop(); else { stop = s.stop; setUrl(s.url); } }, (e) => !dead && setError(e instanceof Error ? e.message : String(e)));
    return () => { dead = true; stop?.(); };
    // The page is built once from the settings as they are when this opens; later saves must not restart the server.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ModalScrim tint={colors.scrimSoft}>
      <View style={{ width: 860, alignItems: 'center', gap: 18 }}>
        <T size={30} weight={500}>Set up from your phone</T>
        {error ? (
          <T size={20} weight={300} color={colors.errorText}>{error}</T>
        ) : !url ? (
          <T size={20} weight={300}>Starting…</T>
        ) : (
          <>
            <QrCode text={url} />
            <T size={20} weight={300} style={{ textAlign: 'center', lineHeight: 28 }}>
              Scan this with your phone's camera (it must be on the same Wi-Fi as this TV), fill in the form and press Save. Nothing leaves your home network.
            </T>
            <T size={16} weight={300} color={colors.textSoft}>{url.replace(/\?t=.*/, '')}</T>
            {saves > 0 ? <T size={20} weight={600} color={colors.ok}>Saved from your phone{saves > 1 ? ` (${saves} times)` : ''}</T> : null}
          </>
        )}
        <Button label="Done" onPress={onClose} preferred paddingX={30} />
      </View>
    </ModalScrim>
  );
}
