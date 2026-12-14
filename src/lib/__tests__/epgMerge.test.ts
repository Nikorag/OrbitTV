import { guideLookup, mergeProgrammes, programmesFromGuides, SourceGuide } from '../epgMerge';
import { muxChannels } from '../mux';
import { source } from '../../testing/iptvFixtures';
import type { EpgData, EpgProgramme } from '../xmltv';

const H = 3600_000;
const T0 = Date.UTC(2030, 0, 1, 20, 0, 0);
const prog = (title: string, from: number, to: number): EpgProgramme => ({ title, start: T0 + from * H, stop: T0 + to * H });
const guide = (sourceId: string, byChannel: Record<string, EpgProgramme[]>, names: Record<string, string> = {}): SourceGuide => ({ sourceId, epg: { fetchedAt: T0, byChannel, names } as EpgData });

describe('mergeProgrammes', () => {
  it('keeps the highest priority schedule whole and only fills the gaps from the others', () => {
    const a = [prog('News', 0, 1), prog('Film', 2, 4)];
    const b = [prog('Other news', 0, 1), prog('Quiz', 1, 2), prog('Other film', 2, 4), prog('Late', 4, 5)];
    expect(mergeProgrammes([a, b]).map((p) => p.title)).toEqual(['News', 'Quiz', 'Film', 'Late']);
  });
  it('never produces overlapping or duplicate entries', () => {
    const a = [prog('A', 0, 2)];
    const b = [prog('A', 0, 2), prog('A copy', 0.5, 1.5), prog('B', 2, 3)];
    const out = mergeProgrammes([a, b]);
    expect(out.map((p) => p.title)).toEqual(['A', 'B']);
    for (let i = 1; i < out.length; i++) expect(out[i].start).toBeGreaterThanOrEqual(out[i - 1].stop);
  });
  it('tolerates a few seconds of disagreement at the edges', () => {
    const a = [prog('A', 0, 1)];
    const b = [{ title: 'B', start: T0 + H - 20_000, stop: T0 + 2 * H }];
    expect(mergeProgrammes([a, b]).map((p) => p.title)).toEqual(['A', 'B']);
  });
  it('returns the only non-empty list untouched, and nothing for nothing', () => {
    const a = [prog('A', 0, 1)];
    expect(mergeProgrammes([[], a, []])).toBe(a);
    expect(mergeProgrammes([])).toEqual([]);
  });
});

describe('guides across sources', () => {
  const [bbc] = muxChannels([source('A', [{ name: 'BBC One', url: 'http://a/1', tvg: 'BBCOne.uk' }]), source('B', [{ name: 'BBC One HD', url: 'http://b/1', tvg: 'bbcone.uk@HD' }])]);

  it('single source: the same lookup as before (tvg-id, then display name)', () => {
    const [c] = muxChannels([source('A', [{ name: 'Quest', url: 'http://a/q', tvg: 'q.uk' }, { name: 'Dave', url: 'http://a/d' }])]);
    const [, d] = muxChannels([source('A', [{ name: 'Quest', url: 'http://a/q', tvg: 'q.uk' }, { name: 'Dave', url: 'http://a/d' }])]);
    const g = [guide('A', { 'q.uk': [prog('Quest show', 0, 1)], 'dave-id': [prog('Dave show', 0, 1)] }, { dave: 'dave-id' })];
    expect(programmesFromGuides(c, g)[0].title).toBe('Quest show');
    expect(programmesFromGuides(d, g)[0].title).toBe('Dave show');
  });
  it('a muxed channel finds guide data in whichever source has it, matched on the stream\'s own id', () => {
    expect(programmesFromGuides(bbc, [guide('A', {}), guide('B', { 'bbcone.uk@HD': [prog('From B', 0, 1)] })]).map((p) => p.title)).toEqual(['From B']);
  });
  it('prefers the higher priority source and fills its gaps from the next', () => {
    const out = programmesFromGuides(bbc, [guide('A', { 'BBCOne.uk': [prog('A1', 0, 1)] }), guide('B', { 'bbcone.uk@HD': [prog('B1', 0, 1), prog('B2', 1, 2)] })]);
    expect(out.map((p) => p.title)).toEqual(['A1', 'B2']);
  });
  it('matches guide data to the channel when the guide belongs to a different source than the stream', () => {
    // a guide-only source whose ids match the channel's tvg-id
    expect(programmesFromGuides(bbc, [guide('EPG', { 'BBCOne.uk': [prog('Shared', 0, 1)] })]).map((p) => p.title)).toEqual(['Shared']);
  });
  it('gives nothing, without failing, when no guide knows the channel or there are no guides', () => {
    expect(programmesFromGuides(bbc, [guide('A', { other: [prog('x', 0, 1)] })])).toEqual([]);
    expect(programmesFromGuides(bbc, [])).toEqual([]);
  });
  it('caches merged lookups per channel', () => {
    const lookup = guideLookup([guide('A', { 'BBCOne.uk': [prog('A1', 0, 1)] }), guide('B', { 'bbcone.uk@HD': [prog('B2', 1, 2)] })]);
    expect(lookup(bbc)).toBe(lookup(bbc));
    expect(guideLookup([])(bbc)).toEqual([]);
  });
});
