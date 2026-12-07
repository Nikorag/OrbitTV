import React from 'react';
import { StyleSheet } from 'react-native';
import { VideoView } from '../../../lib/vegaVideo';
import { vodSession } from '../../../lib/vodSession';

/** Shows the shared Jellyfin player (paused on its last frame when parked). */
export function VodVideoSlot() {
  return <VideoView player={vodSession.player} nativeControls={false} contentFit="cover" surfaceType="textureView" style={StyleSheet.absoluteFill} pointerEvents="none" />;
}
