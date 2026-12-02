import React, { useEffect, useRef } from 'react';
import Hls from 'hls.js';

type Props = { url: string; hls: boolean; onElement: (el: HTMLVideoElement | null) => void; onReady: () => void; onLoading: () => void; onError: (msg: string) => void };

/** Jellyfin video in the browser: direct file via <video>, or HLS through hls.js (Safari plays HLS natively). */
export function WebVodVideo({ url, hls: isHls, onElement, onReady, onLoading, onError }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const cb = useRef({ onReady, onLoading, onError });
  cb.current = { onReady, onLoading, onError };

  useEffect(() => {
    onElement(ref.current);
    return () => onElement(null);
  }, []);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    cb.current.onLoading();
    let destroy = () => {};
    const play = () => video.play().catch(() => { video.muted = true; video.play().catch(() => {}); });
    if (isHls && Hls.isSupported()) {
      const h = new Hls({ maxBufferLength: 60 });
      h.on(Hls.Events.ERROR, (_e, d) => { if (d.fatal) cb.current.onError(`Stream error: ${d.details}`); });
      h.loadSource(url);
      h.attachMedia(video);
      destroy = () => h.destroy();
    } else {
      video.src = url;
      destroy = () => { video.pause(); video.removeAttribute('src'); video.load(); };
    }
    play();
    return destroy;
  }, [url, isHls]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      onCanPlay={() => cb.current.onReady()}
      onPlaying={() => cb.current.onReady()}
      onWaiting={() => cb.current.onLoading()}
      onError={() => cb.current.onError(ref.current?.error?.message || 'This video could not be played in the browser.')}
      style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', objectFit: 'contain', background: '#000' }}
    />
  );
}
