import { choiceFromPref, defaultAudio, defaultSubtitle, hasTrackChoices, isDefaultChoice, isTextSubtitle, JfStream, prefFromChoice, resolveChoice, streamLabel } from '../tracks';
import { JellyfinClient } from '../jellyfin';

const streams: JfStream[] = [
  { Index: 0, Type: 'Video', Codec: 'h264' },
  { Index: 1, Type: 'Audio', Language: 'eng', Codec: 'truehd', ChannelLayout: '7.1', IsDefault: true },
  { Index: 2, Type: 'Audio', Language: 'fre', Codec: 'ac3', Channels: 6 },
  { Index: 3, Type: 'Subtitle', Language: 'eng', Codec: 'subrip' },
  { Index: 4, Type: 'Subtitle', Language: 'eng', Codec: 'subrip', IsForced: true },
  { Index: 5, Type: 'Subtitle', Language: 'fre', Codec: 'hdmv_pgs_subtitle' },
];

describe('labels', () => {
  it('uses the DisplayTitle when Jellyfin gives one', () => {
    expect(streamLabel({ Index: 1, Type: 'Audio', DisplayTitle: 'English - TrueHD - 7.1 - Default' })).toBe('English - TrueHD - 7.1 - Default');
  });
  it('builds one from language, codec and layout otherwise', () => {
    expect(streamLabel(streams[1])).toBe('English - TrueHD - 7.1');
    expect(streamLabel(streams[2])).toBe('French - Dolby Digital - 5.1');
    expect(streamLabel(streams[4])).toBe('English - SRT - Forced');
    expect(streamLabel(streams[5])).toBe('French - PGS');
  });
});

describe('defaults', () => {
  it('finds the default audio and subtitle', () => {
    expect(defaultAudio(streams)).toBe(1);
    expect(defaultSubtitle(streams)).toBe(4); // forced subtitles show by default
    expect(defaultSubtitle(streams.filter((s) => s.Index !== 4))).toBeNull();
  });
  it('falls back to the first audio stream when none is flagged default', () => {
    expect(defaultAudio([{ Index: 7, Type: 'Audio' }, { Index: 8, Type: 'Audio' }])).toBe(7);
  });
  it('recognises a choice that equals the defaults', () => {
    expect(isDefaultChoice(streams, {})).toBe(true);
    expect(isDefaultChoice(streams, { audio: 1, subtitle: 4 })).toBe(true);
    expect(isDefaultChoice(streams, { audio: 2 })).toBe(false);
    expect(isDefaultChoice(streams, { subtitle: null })).toBe(false);
  });
  it('resolves unset parts to the defaults', () => {
    expect(resolveChoice(streams, { audio: 2 })).toEqual({ audio: 2, subtitle: 4 });
  });
});

describe('remembering languages', () => {
  it('turns a remembered language into a choice, preferring full over forced subtitles', () => {
    expect(choiceFromPref(streams, { audio: 'fre', subtitle: 'eng' })).toEqual({ audio: 2, subtitle: 3 });
  });
  it('remembers subtitles off', () => {
    expect(choiceFromPref(streams, { subtitle: 'off' })).toEqual({ subtitle: null });
  });
  it('ignores a language the title does not have', () => {
    expect(choiceFromPref(streams, { audio: 'jpn', subtitle: 'jpn' })).toEqual({});
    expect(choiceFromPref(streams, undefined)).toEqual({});
  });
  it('stores the languages of what was chosen, keeping the other half', () => {
    expect(prefFromChoice(streams, { audio: 2 }, { subtitle: 'eng' })).toEqual({ audio: 'fre', subtitle: 'eng' });
    expect(prefFromChoice(streams, { subtitle: null })).toEqual({ subtitle: 'off' });
    expect(prefFromChoice(streams, { subtitle: 5 })).toEqual({ subtitle: 'fre' });
  });
});

describe('choices', () => {
  it('only offers the menu when there is something to choose', () => {
    expect(hasTrackChoices(streams)).toBe(true);
    expect(hasTrackChoices([{ Index: 0, Type: 'Video' }, { Index: 1, Type: 'Audio' }])).toBe(false);
    expect(hasTrackChoices([{ Index: 1, Type: 'Audio' }, { Index: 2, Type: 'Subtitle' }])).toBe(true);
  });
});

describe('stream URL', () => {
  const jf = new JellyfinClient({ baseUrl: 'http://jf', token: 't', userId: 'u', userName: 'n', deviceId: 'd' });
  it('adds nothing for default tracks', () => {
    const u = jf.hlsUrl('i', 's', 1000);
    expect(u).not.toContain('AudioStreamIndex');
    expect(u).not.toContain('SubtitleStreamIndex');
  });
  it('selects the audio stream and burns in the chosen subtitles', () => {
    const u = jf.hlsUrl('i', 's', 1000, false, { audio: 2, subtitle: 5 });
    expect(u).toContain('AudioStreamIndex=2');
    expect(u).toContain('SubtitleStreamIndex=5');
    expect(u).toContain('SubtitleMethod=Encode');
  });
  it('sends text subtitles beside the video instead of burning them in', () => {
    const u = jf.hlsUrl('i', 's', 1000, false, { subtitle: 5, subtitleText: true });
    expect(u).toContain('SubtitleStreamIndex=5');
    expect(u).toContain('SubtitleMethod=Hls');
    expect(u).not.toContain('Encode');
  });
  it('turns subtitles off explicitly', () => {
    expect(jf.hlsUrl('i', 's', 1000, false, { subtitle: null })).toContain('SubtitleStreamIndex=-1');
  });
});

describe('isTextSubtitle', () => {
  const streams = [
    { Index: 2, Type: 'Subtitle', Codec: 'subrip' }, { Index: 3, Type: 'Subtitle', Codec: 'PGSSUB' }, { Index: 4, Type: 'Subtitle', Codec: 'ass' }, { Index: 5, Type: 'Audio', Codec: 'aac' },
  ];
  it('is true for text formats only', () => {
    expect([2, 3, 4, 5, 9, null, undefined].map((i) => isTextSubtitle(streams, i))).toEqual([true, false, true, false, false, false, false]);
  });
});
