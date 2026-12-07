import React, { useEffect } from 'react';
import { liveStream } from '../../../lib/liveStream';
import { LiveVideoSlot } from '../LiveVideoSlot/LiveVideoSlot';

/** Sidebar preview window: the same live player as full screen (with sound). */
export function LivePreview({ url }: { url: string }) {
  useEffect(() => { liveStream.play(url); }, [url]);
  return <LiveVideoSlot fit="cover" />;
}
