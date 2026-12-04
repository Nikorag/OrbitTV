import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { T } from '../components/atoms/T/T';
import { WebVodVideo } from '../components/organisms/WebVodVideo/WebVodVideo';
import { LiveVideoSlot } from '../components/organisms/LiveVideoSlot/LiveVideoSlot';
import { useApp } from '../state/AppState';
import { liveStream, useLiveStatus } from '../lib/liveStream';
import { itemTitle, TICKS } from '../lib/jellyfin';
import type { JfItem } from '../lib/jellyfin';
import type { LiveChannel } from '../lib/m3u';
import { colors } from '../theme';
import { Back, safeTop } from './ui';

export type PhoneSource = { kind: 'vod'; item: JfItem; resumeTicks: number } | { kind: 'live'; channel: LiveChannel };

/** An unguessable id for this playback (it is sent to the server inside the stream URL). */
function newSessionId(): string {
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const BITRATE = { Auto: 8_000_000, '1080p': 8_000_000, '720p': 4_000_000 } as const;

/** Full-screen video. Films play as HLS (so a phone never gets a file it can't decode); the browser's own controls handle seeking and full screen. */
export function PhonePlayer({ source, onExit }: { source: PhoneSource; onExit: () => void }) {
  const { jf, settings } = useApp();
  const [buffering, setBuffering] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const el = useRef<HTMLVideoElement | null>(null);
  const session = useRef(newSessionId());
  const seeked = useRef(false);
  const vodId = source.kind === 'vod' ? source.item.Id : null;

  const url = source.kind === 'vod' && jf ? jf.hlsUrl(source.item.Id, session.current, BITRATE[settings.maxQuality], true) : null;

  // films: report progress, and resume where you left off
  useEffect(() => {
    if (source.kind !== 'vod' || !jf) return;
    const id = source.item.Id;
    jf.reportStart(id, session.current, source.resumeTicks);
    const t = setInterval(() => { const v = el.current; if (v) jf.reportProgress(id, session.current, Math.floor(v.currentTime * TICKS), v.paused); }, 10000);
    return () => { clearInterval(t); const v = el.current; jf.reportStopped(id, session.current, Math.floor((v?.currentTime ?? 0) * TICKS)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vodId]);

  // live: the shared live player
  useEffect(() => {
    if (source.kind !== 'live') return;
    liveStream.play(source.channel.url);
    return () => liveStream.stop();
  }, [source.kind === 'live' ? source.channel.id : '']);
  const live = useLiveStatus();
  useEffect(() => {
    if (source.kind !== 'live') return;
    if (live.state === 'ready') { setBuffering(false); setError(null); } else if (live.state === 'loading') setBuffering(true); else if (live.state === 'error') { setBuffering(false); setError(live.message ?? 'This stream could not be played.'); }
  }, [live, source.kind]);

  const onElement = useCallback((v: HTMLVideoElement | null) => { el.current = v; if (v) v.controls = true; }, []);
  const onReady = useCallback(() => {
    setBuffering(false);
    if (source.kind === 'vod' && !seeked.current && source.resumeTicks > 0 && el.current) { seeked.current = true; el.current.currentTime = source.resumeTicks / TICKS; }
  }, [source]);

  const title = source.kind === 'vod' ? itemTitle(source.item) : `${source.channel.num}  ${source.channel.name}`;
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: '#000', zIndex: 40 }}>
      {source.kind === 'vod' && url ? <WebVodVideo url={url} hls onElement={onElement} onReady={onReady} onLoading={() => setBuffering(true)} onError={(m) => { setBuffering(false); setError(m); }} /> : null}
      {source.kind === 'live' ? <LiveVideoSlot fit="contain" /> : null}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, paddingTop: safeTop, flexDirection: 'row', alignItems: 'center', paddingRight: 16, backgroundColor: 'rgba(0,0,0,0.35)' }}>
        <Back onPress={onExit} />
        <T size={16} weight={500} numberOfLines={1} style={{ flex: 1 }}>{title}</T>
      </View>
      {buffering && !error ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={colors.white} size="large" /></View> : null}
      {error ? (
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 }}>
          <T size={17} weight={400} style={{ textAlign: 'center' }}>{error}</T>
          <Pressable onPress={onExit} style={{ paddingHorizontal: 24, height: 44, borderWidth: 1, borderColor: colors.outline, justifyContent: 'center' }}><T size={16} weight={500}>Close</T></Pressable>
        </View>
      ) : null}
    </View>
  );
}
