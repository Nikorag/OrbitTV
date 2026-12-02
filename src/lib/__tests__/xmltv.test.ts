import { decodeEntities, parseXmltv, parseXmltvTime } from '../xmltv';

describe('parseXmltvTime', () => {
  it('applies the UTC offset', () => {
    expect(parseXmltvTime('20261130120000 +0100')).toBe(Date.UTC(2026, 10, 30, 11, 0, 0));
    expect(parseXmltvTime('20261130120000 -0500')).toBe(Date.UTC(2026, 10, 30, 17, 0, 0));
  });
  it('defaults to UTC and tolerates missing seconds', () => {
    expect(parseXmltvTime('20261130120000')).toBe(Date.UTC(2026, 10, 30, 12, 0, 0));
    expect(parseXmltvTime('202611301200')).toBe(Date.UTC(2026, 10, 30, 12, 0, 0));
  });
  it('returns NaN for rubbish', () => {
    expect(parseXmltvTime('soon')).toBeNaN();
  });
});

describe('decodeEntities', () => {
  it('decodes named, numeric and CDATA text', () => {
    expect(decodeEntities('Tom &amp; Jerry &quot;Live&quot;')).toBe('Tom & Jerry "Live"');
    expect(decodeEntities('caf&#233; &#x41;')).toBe('café A');
    expect(decodeEntities('<![CDATA[a < b]]>')).toBe('a < b');
  });
  it('leaves unknown entities alone', () => {
    expect(decodeEntities('&nope;')).toBe('&nope;');
  });
});

const T = (h: number) => `202611301${String(h).padStart(2, '0')}000 +0000`.replace(/^(\d{8})1/, '$1');
const XML = `<?xml version="1.0"?>
<tv>
  <channel id="bbc1.uk"><display-name>BBC One</display-name><display-name lang="en">BBC 1</display-name></channel>
  <channel id="itv.uk"><display-name>ITV</display-name></channel>
  <programme start="20261130100000 +0000" stop="20261130110000 +0000" channel="bbc1.uk">
    <title>Morning &amp; Co</title><desc>Chat.</desc><category>Entertainment</category>
  </programme>
  <programme start="20261130110000 +0000" stop="20261130120000 +0000" channel="bbc1.uk"><title>News</title></programme>
  <programme start="20261130090000 +0000" stop="20261130100000 +0000" channel="bbc1.uk"><title>Earlier</title></programme>
  <programme start="20261130100000 +0000" stop="20261130110000 +0000" channel="itv.uk"><title>Other channel</title></programme>
  <programme start="20261201100000 +0000" stop="20261201110000 +0000" channel="bbc1.uk"><title>Tomorrow</title></programme>
</tv>`;
const from = Date.UTC(2026, 10, 30, 9, 30);
const until = Date.UTC(2026, 11, 1, 0, 0);

describe('parseXmltv', () => {
  it('maps display names to channel ids', async () => {
    const epg = await parseXmltv(XML, { from, until });
    expect(epg.names['bbc one']).toBe('bbc1.uk');
    expect(epg.names['bbc 1']).toBe('bbc1.uk');
    expect(epg.names['itv']).toBe('itv.uk');
  });

  it('keeps only programmes inside the window, sorted by start', async () => {
    const epg = await parseXmltv(XML, { from, until });
    // "Earlier" ends before the window opens (at 10:00 > 09:30 it still overlaps), "Tomorrow" is beyond `until`.
    expect(epg.byChannel['bbc1.uk'].map((p) => p.title)).toEqual(['Earlier', 'Morning & Co', 'News']);
  });

  it('decodes text, descriptions and categories', async () => {
    const epg = await parseXmltv(XML, { from, until });
    expect(epg.byChannel['bbc1.uk'][1]).toMatchObject({ title: 'Morning & Co', desc: 'Chat.', category: 'Entertainment' });
  });

  it('can restrict to wanted channels', async () => {
    const epg = await parseXmltv(XML, { from, until, wanted: new Set(['itv.uk']) });
    expect(Object.keys(epg.byChannel)).toEqual(['itv.uk']);
  });

  it('skips programmes that end before the window starts', async () => {
    const epg = await parseXmltv(XML, { from: Date.UTC(2026, 10, 30, 10, 30), until });
    expect(epg.byChannel['bbc1.uk'].map((p) => p.title)).toEqual(['Morning & Co', 'News']);
  });

  it('copes with an empty guide', async () => {
    const epg = await parseXmltv('<tv></tv>', { from, until });
    expect(epg.byChannel).toEqual({});
  });

  it('is fast on a large guide (guards against the old regex-over-everything parser)', async () => {
    const parts: string[] = ['<tv>'];
    for (let c = 0; c < 200; c++) {
      parts.push(`<channel id="c${c}"><display-name>Channel ${c}</display-name></channel>`);
      for (let i = 0; i < 40; i++) {
        const s = Date.UTC(2026, 10, 30, 0, 0) + i * 1800000;
        const f = (ms: number) => new Date(ms).toISOString().replace(/[-:T]/g, '').slice(0, 14) + ' +0000';
        parts.push(`<programme start="${f(s)}" stop="${f(s + 1800000)}" channel="c${c}"><title>Show ${i}</title><desc>${'x'.repeat(200)}</desc></programme>`);
      }
    }
    parts.push('</tv>');
    const t0 = Date.now();
    const epg = await parseXmltv(parts.join('\n'), { from: Date.UTC(2026, 10, 30), until: Date.UTC(2026, 11, 2) });
    expect(Object.keys(epg.byChannel)).toHaveLength(200);
    expect(Date.now() - t0).toBeLessThan(5000);
  });
});
