import React from 'react';
import { StyleSheet } from 'react-native';
import { VideoView } from 'expo-video';
import { liveStream } from '../../../lib/liveStream';

/** Shows the app-wide live player (the same player wherever it is displayed). */
export function LiveVideoSlot({ fit = 'contain' }: { fit?: 'contain' | 'cover' }) {
  return <VideoView player={liveStream.player} nativeControls={false} contentFit={fit} surfaceType="textureView" style={StyleSheet.absoluteFill} pointerEvents="none" />;
}
