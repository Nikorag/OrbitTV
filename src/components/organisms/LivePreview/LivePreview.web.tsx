import React, { useEffect } from 'react';
import { liveStream } from '../../../lib/liveStream';
import { LiveVideoSlot } from '../LiveVideoSlot/LiveVideoSlot';

/** Sidebar preview window: the same live player as full screen (with sound). */
export function LivePreview({ url, alternates }: { url: string; alternates?: string[] }) {
  useEffect(() => { liveStream.play(url, alternates); }, [url, alternates]);
  return <LiveVideoSlot fit="cover" />;
}
