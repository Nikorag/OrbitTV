/**
 * Who owns the library player. Runs the TV code path (Platform.OS 'android') against a fake expo-video player.
 * The bug these guard against: Back removed the player screen without it parking or stopping its video, which then
 * played on with no screen showing it and nothing left to stop it.
 */
type StatusListener = (e: { status: string; error?: { message: string } }) => void;
const mockVideo = {
  playing: false, currentTime: 0, duration: 3600, loop: false, subtitleTrack: null, availableSubtitleTracks: [],
  replace: jest.fn(), play: jest.fn(), pause: jest.fn(), seekBy: jest.fn(), release: jest.fn(),
  listeners: new Map<string, StatusListener>(),
  addListener(name: string, l: StatusListener) { mockVideo.listeners.set(name, l); return { remove: () => { mockVideo.listeners.delete(name); } }; },
};
jest.mock('expo-video', () => ({ createVideoPlayer: () => mockVideo, VideoView: () => null }));
// the remote-control hook only exists in the native React Native build
jest.mock('../lib/tv', () => ({ useTVEventHandler: () => {} }));
// the invisible focus target uses the TV focus engine, which the browser build of React Native does not have
jest.mock('../components/atoms/Focusable/Focusable', () => ({ Focusable: () => null }));

import React from 'react';
import { Platform } from 'react-native';
import { act, render } from '@testing-library/react';
import { PlayerScreen } from './PlayerScreen';
import { AppFake } from '../testing/fakeApp';
import { installMockJellyfin, mockJellyfin, MOCK_MOVIES } from '../testing/mockJellyfin';
import { vodSession } from '../lib/vodSession';
import { addBackHandler, BACK } from '../lib/back';
import { playbackLifecycle } from '../lib/playbackLifecycle';

declare const pressBack: () => boolean;
const film = MOCK_MOVIES[1];
const loaded = () => mockVideo.replace.mock.calls.filter(([src]) => src !== null).length;
const emptied = () => mockVideo.replace.mock.calls.filter(([src]) => src === null).length;
const ready = () => act(() => { mockVideo.listeners.get('statusChange')?.({ status: 'readyToPlay' }); });

let restoreFetch: () => void;
const realOS = Platform.OS;
beforeEach(() => {
  (Platform as { OS: string }).OS = 'android';
  restoreFetch = installMockJellyfin();
  playbackLifecycle.foregrounded();
  vodSession.stop();
  for (const k of ['replace', 'play', 'pause', 'seekBy', 'release'] as const) mockVideo[k].mockClear();
});
afterEach(() => { (Platform as { OS: string }).OS = realOS; restoreFetch(); });

function show(onExit = jest.fn()) {
  const jf = mockJellyfin();
  const stopped = jest.spyOn(jf, 'reportStopped');
  const view = render(<AppFake value={{ jf }}><PlayerScreen source={{ kind: 'vod', item: film, resumeTicks: 0 }} onExit={onExit} onChannelChange={() => {}} /></AppFake>);
  return { ...view, onExit, stopped };
}

describe('PlayerScreen: library video', () => {
  it('loads the film and asks for it to play', () => {
    show();
    expect(loaded()).toBe(1);
    expect(mockVideo.play).toHaveBeenCalledTimes(1);
  });

  it('Back goes to the player even if the app shell registered its Back handler afterwards', () => {
    const { onExit } = show();
    const shell = jest.fn();
    const off = addBackHandler(BACK.app, shell); // the shell re-rendering after the player mounted
    act(() => { pressBack(); });
    expect(shell).not.toHaveBeenCalled();
    expect(onExit).toHaveBeenCalledTimes(1);
    off();
  });

  it('Back on a film that has started parks it: paused, still loaded, ready to resume', () => {
    const { onExit } = show();
    ready();
    act(() => { pressBack(); });
    expect(vodSession.parked?.id).toBe(film.Id);
    expect(mockVideo.pause).toHaveBeenCalled();
    expect(emptied()).toBe(0);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('Back before the film has started stops it outright, so it cannot begin playing behind the menu', () => {
    const { stopped } = show();
    act(() => { pressBack(); });
    expect(vodSession.parked).toBeNull();
    expect(emptied()).toBe(1);
    expect(stopped).toHaveBeenCalledTimes(1);
  });

  it('a player screen that is removed without Back still stops its video and tells the server, once', () => {
    const { unmount, stopped } = show();
    ready();
    unmount();
    expect(emptied()).toBe(1);
    expect(vodSession.parked).toBeNull();
    expect(stopped).toHaveBeenCalledTimes(1);
  });

  it('removing the screen after it parked the film leaves the parked film alone', () => {
    const { unmount, stopped } = show();
    ready();
    act(() => { pressBack(); });
    unmount();
    expect(vodSession.parked?.id).toBe(film.Id);
    expect(emptied()).toBe(0);
    expect(stopped).not.toHaveBeenCalled();
  });

  it('a film still loading when the app goes to the background is paused, and plays when the app returns', () => {
    show();
    mockVideo.pause.mockClear(); mockVideo.play.mockClear();
    act(() => { playbackLifecycle.background(); });
    expect(mockVideo.pause).toHaveBeenCalled();
    ready(); // it finishes loading while the app is away
    expect(mockVideo.play).not.toHaveBeenCalled();
    act(() => { playbackLifecycle.foregrounded(); });
    expect(mockVideo.play).toHaveBeenCalledTimes(1);
  });

  it('a playback error while the app is away falls back to a transcode without starting to play', () => {
    show();
    act(() => { playbackLifecycle.background(); });
    mockVideo.play.mockClear();
    act(() => { mockVideo.listeners.get('statusChange')?.({ status: 'error', error: { message: 'codec' } }); });
    expect(loaded()).toBe(2); // direct, then the server transcode
    expect(mockVideo.play).not.toHaveBeenCalled();
  });
});
