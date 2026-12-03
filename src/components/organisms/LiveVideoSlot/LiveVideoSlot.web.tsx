import React, { useEffect, useRef } from 'react';
import { liveStream } from '../../../lib/liveStream';

/** Adopts the app-wide live <video> element (moved, never re-created, so the stream isn't re-requested). */
export function LiveVideoSlot({ fit = 'contain' }: { fit?: 'contain' | 'cover' }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    (liveStream as any).attach(el, fit);
    return () => (liveStream as any).detach();
  }, [fit]);
  return <div ref={ref} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden', background: '#000' }} />;
}
