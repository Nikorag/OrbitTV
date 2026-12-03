import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { TrackMenu } from './TrackMenu';
import type { JfStream } from '../../../lib/tracks';

const streams: JfStream[] = [
  { Index: 0, Type: 'Video' },
  { Index: 1, Type: 'Audio', Language: 'eng', DisplayTitle: 'English - TrueHD', IsDefault: true },
  { Index: 2, Type: 'Audio', Language: 'fra', DisplayTitle: 'French - AC3' },
  { Index: 3, Type: 'Subtitle', Language: 'eng', DisplayTitle: 'English - SRT' },
];

describe('TrackMenu', () => {
  const setup = (s = streams) => {
    const onChoose = jest.fn(), onClose = jest.fn();
    render(<TrackMenu streams={s} choice={{}} onChoose={onChoose} onClose={onClose} />);
    return { onChoose, onClose };
  };
  it('lists audio and subtitle tracks, with a subtitles Off row', () => {
    setup();
    expect(screen.getByText('AUDIO')).toBeInTheDocument();
    expect(screen.getByText('SUBTITLES')).toBeInTheDocument();
    expect(screen.getByText('Off')).toBeInTheDocument();
    expect(screen.getByText('French', { exact: false })).toBeInTheDocument();
  });
  it('picking audio reports only the audio part, then closes', () => {
    const { onChoose, onClose } = setup();
    fireEvent.click(screen.getByText('French', { exact: false }));
    expect(onChoose).toHaveBeenCalledWith({ audio: 2 });
    expect(onClose).toHaveBeenCalled();
  });
  it('picking Off reports subtitle null', () => {
    const { onChoose } = setup();
    fireEvent.click(screen.getByText('Off'));
    expect(onChoose).toHaveBeenCalledWith({ subtitle: null });
  });
  it('explains server-side subtitles only when there are some', () => {
    setup();
    expect(screen.getByText(/added to the picture by the server/)).toBeInTheDocument();
  });
  it('says so when there are no audio tracks', () => {
    setup([{ Index: 0, Type: 'Video' }]);
    expect(screen.getByText('No audio tracks')).toBeInTheDocument();
  });
});
