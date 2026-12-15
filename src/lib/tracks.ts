/** Audio and subtitle track choices for Jellyfin video (pure logic; the player and server calls live elsewhere). */

export type JfStream = {
  Index: number;
  Type: string; // Video | Audio | Subtitle | ...
  Language?: string;
  DisplayTitle?: string;
  Title?: string;
  Codec?: string;
  Channels?: number;
  ChannelLayout?: string;
  IsDefault?: boolean;
  IsForced?: boolean;
  IsExternal?: boolean;
};

/** Subtitle formats the player can draw itself from a WebVTT track (the rest are pictures, which only the server can put on the video). */
const TEXT_SUBTITLE = new Set(['subrip', 'srt', 'ass', 'ssa', 'webvtt', 'vtt', 'mov_text', 'text', 'subviewer', 'microdvd']);

/** Is this subtitle stream text? Text can be sent beside the video; picture subtitles (PGS, DVD) have to be burned in, which re-encodes the whole video. */
export function isTextSubtitle(streams: JfStream[], index: number | null | undefined): boolean {
  if (index == null) return false;
  const s = streams.find((x) => x.Type === 'Subtitle' && x.Index === index);
  return !!s?.Codec && TEXT_SUBTITLE.has(s.Codec.toLowerCase());
}

/** What the viewer picked. `undefined` = leave it to the server's default; subtitle `null` = off. */
export type TrackChoice = { audio?: number; subtitle?: number | null };

/** Remembered per series: the languages last chosen. subtitle `'off'` means subtitles were turned off. */
export type TrackPref = { audio?: string; subtitle?: string | 'off' };

export const audioStreams = (s: JfStream[]) => s.filter((x) => x.Type === 'Audio');
export const subtitleStreams = (s: JfStream[]) => s.filter((x) => x.Type === 'Subtitle');

const LANGS: Record<string, string> = { eng: 'English', fre: 'French', fra: 'French', ger: 'German', deu: 'German', spa: 'Spanish', ita: 'Italian', jpn: 'Japanese', kor: 'Korean', chi: 'Chinese', zho: 'Chinese', por: 'Portuguese', rus: 'Russian', dut: 'Dutch', nld: 'Dutch', swe: 'Swedish', nor: 'Norwegian', dan: 'Danish', fin: 'Finnish', pol: 'Polish', tur: 'Turkish', ara: 'Arabic', hin: 'Hindi', und: 'Unknown' };
const CODECS: Record<string, string> = { truehd: 'TrueHD', eac3: 'Dolby Digital+', ac3: 'Dolby Digital', dts: 'DTS', aac: 'AAC', mp3: 'MP3', flac: 'FLAC', opus: 'Opus', subrip: 'SRT', srt: 'SRT', ass: 'ASS', ssa: 'SSA', pgssub: 'PGS', hdmv_pgs_subtitle: 'PGS', dvd_subtitle: 'DVD', dvdsub: 'DVD', webvtt: 'WebVTT', mov_text: 'Text' };

export const languageName = (code?: string) => (code ? LANGS[code.toLowerCase()] ?? code.toUpperCase() : 'Unknown');

/** A readable name for the menu: Jellyfin's own DisplayTitle when it has one, otherwise built from the stream. */
export function streamLabel(s: JfStream): string {
  if (s.DisplayTitle) return s.DisplayTitle;
  const parts = [languageName(s.Language)];
  if (s.Codec) parts.push(CODECS[s.Codec.toLowerCase()] ?? s.Codec.toUpperCase());
  if (s.Type === 'Audio' && s.ChannelLayout) parts.push(s.ChannelLayout);
  else if (s.Type === 'Audio' && s.Channels) parts.push(s.Channels === 6 ? '5.1' : s.Channels === 8 ? '7.1' : s.Channels === 2 ? 'Stereo' : `${s.Channels}ch`);
  if (s.IsForced) parts.push('Forced');
  if (s.IsExternal) parts.push('External');
  return parts.join(' - ');
}

/** The audio stream the server plays when nothing is chosen. */
export function defaultAudio(streams: JfStream[]): number | undefined {
  const a = audioStreams(streams);
  return (a.find((x) => x.IsDefault) ?? a[0])?.Index;
}

/** The subtitle stream shown by default (a default or forced one), or null for none. */
export function defaultSubtitle(streams: JfStream[]): number | null {
  const s = subtitleStreams(streams);
  return (s.find((x) => x.IsDefault) ?? s.find((x) => x.IsForced))?.Index ?? null;
}

/** Fill in what the viewer left unset with the server defaults. */
export function resolveChoice(streams: JfStream[], c: TrackChoice): { audio?: number; subtitle: number | null } {
  return {
    audio: c.audio ?? defaultAudio(streams),
    subtitle: c.subtitle === undefined ? defaultSubtitle(streams) : c.subtitle,
  };
}

/** True when the choice is exactly what the server would play anyway (so no special stream is needed). */
export function isDefaultChoice(streams: JfStream[], c: TrackChoice): boolean {
  const r = resolveChoice(streams, c);
  return r.audio === defaultAudio(streams) && r.subtitle === defaultSubtitle(streams);
}

/** The best stream for a remembered language: prefers a full track over a forced one. */
function byLanguage(list: JfStream[], lang: string): JfStream | undefined {
  const m = list.filter((x) => (x.Language ?? '').toLowerCase() === lang.toLowerCase());
  return m.find((x) => !x.IsForced) ?? m[0];
}

/** Turn a remembered preference into a choice for these streams. Nothing remembered, or no such language, stays default. */
export function choiceFromPref(streams: JfStream[], pref: TrackPref | undefined): TrackChoice {
  const c: TrackChoice = {};
  if (!pref) return c;
  if (pref.audio) {
    const a = byLanguage(audioStreams(streams), pref.audio);
    if (a) c.audio = a.Index;
  }
  if (pref.subtitle === 'off') c.subtitle = null;
  else if (pref.subtitle) {
    const s = byLanguage(subtitleStreams(streams), pref.subtitle);
    if (s) c.subtitle = s.Index;
  }
  return c;
}

/** The preference to remember after the viewer's choice. Streams without a language aren't remembered. */
export function prefFromChoice(streams: JfStream[], c: TrackChoice, prev?: TrackPref): TrackPref {
  const p: TrackPref = { ...prev };
  const r = resolveChoice(streams, c);
  if (c.audio !== undefined) {
    const lang = audioStreams(streams).find((x) => x.Index === r.audio)?.Language;
    if (lang) p.audio = lang; else delete p.audio;
  }
  if (c.subtitle !== undefined) {
    if (r.subtitle === null) p.subtitle = 'off';
    else {
      const lang = subtitleStreams(streams).find((x) => x.Index === r.subtitle)?.Language;
      if (lang) p.subtitle = lang; else delete p.subtitle;
    }
  }
  return p;
}

/** Is there anything for the viewer to choose between? */
export const hasTrackChoices = (streams: JfStream[]) => audioStreams(streams).length > 1 || subtitleStreams(streams).length > 0;
