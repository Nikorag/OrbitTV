import { parseM3U } from '../m3u';

const PLAYLIST = `#EXTM3U
#EXTINF:-1 tvg-id="bbc1.uk" tvg-chno="101" tvg-logo="http://x/bbc1.png" group-title="Entertainment",BBC ONE HD
http://host/stream/1
#EXTINF:-1 tvg-id="" group-title="News",Sky News, Live
http://host/stream/2
#EXTINF:-1,Plain Channel
#EXTGRP:Movies
http://host/stream/3
#EXTVLCOPT:network-caching=1000
#EXTINF:-1 tvg-name="From Attr" group-title="",
http://host/stream/4
`;

describe('parseM3U', () => {
  const channels = parseM3U(PLAYLIST);

  it('reads every entry that has a stream URL', () => {
    expect(channels).toHaveLength(4);
  });

  it('reads tvg attributes', () => {
    expect(channels[0]).toMatchObject({
      id: 'http://host/stream/1',
      tvgId: 'bbc1.uk',
      name: 'BBC ONE HD',
      num: 101,
      group: 'Entertainment',
      logo: 'http://x/bbc1.png',
      url: 'http://host/stream/1',
    });
  });

  it('keeps commas inside the display name', () => {
    expect(channels[1].name).toBe('Sky News, Live');
    expect(channels[1].tvgId).toBeUndefined();
  });

  it('numbers channels by playlist order when tvg-chno is missing', () => {
    expect(channels[1].num).toBe(2);
    expect(channels[2].num).toBe(3);
  });

  it('uses #EXTGRP when there is no group-title, and falls back to "Other"', () => {
    expect(channels[2].group).toBe('Movies');
    expect(channels[3].group).toBe('Other');
  });

  it('falls back to tvg-name, then a generated name', () => {
    expect(channels[3].name).toBe('From Attr');
    expect(parseM3U('#EXTINF:-1,\nhttp://a/b')[0].name).toBe('Channel 1');
  });

  it('ignores junk and handles CRLF line endings', () => {
    expect(parseM3U('')).toEqual([]);
    expect(parseM3U('#EXTM3U\r\n#EXTINF:-1,One\r\nhttp://a/1\r\n')).toHaveLength(1);
  });
});
