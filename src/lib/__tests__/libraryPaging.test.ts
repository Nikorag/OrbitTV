jest.mock('react-native', () => ({ Image: { prefetch: jest.fn() }, Platform: { OS: 'ios' } }));
import { cachedLibrary, loadMoreLibrary, PAGE } from '../library';
import type { JfItem } from '../jellyfin';

const make = (n: number): JfItem[] => Array.from({ length: n }, (_, i) => ({ Id: `id${i}`, Name: `Item ${i}`, Type: 'Series' }));

/** A fake Jellyfin with `total` series that serves libraryPage like the real thing. */
function fakeJf(total: number) {
  const all = make(total);
  const libraryPage = jest.fn(async ({ startIndex = 0, limit = 200 }: { startIndex?: number; limit?: number }) => ({ items: all.slice(startIndex, startIndex + limit), total }));
  return { libraryPage } as any;
}

describe('library paging', () => {
  it('loads the whole library a page at a time and then stops asking', async () => {
    const jf = fakeJf(PAGE * 2 + 30);
    const k = { types: 'Series' };
    let r = await loadMoreLibrary(jf, k);
    expect(r.items).toHaveLength(PAGE);
    expect(r.total).toBe(PAGE * 2 + 30);
    r = await loadMoreLibrary(jf, k);
    r = await loadMoreLibrary(jf, k);
    expect(r.items).toHaveLength(PAGE * 2 + 30);
    expect(new Set(r.items.map((i) => i.Id)).size).toBe(PAGE * 2 + 30);
    await loadMoreLibrary(jf, k); // already complete: no more requests
    expect(jf.libraryPage).toHaveBeenCalledTimes(3);
    expect(jf.libraryPage.mock.calls.map((c: any[]) => c[0].startIndex)).toEqual([0, PAGE, PAGE * 2]);
  });

  it('shares one request between overlapping calls and caches what was loaded', async () => {
    const jf = fakeJf(500);
    const k = { types: 'Movie' };
    const [a, b] = await Promise.all([loadMoreLibrary(jf, k), loadMoreLibrary(jf, k)]);
    expect(a).toBe(b);
    expect(jf.libraryPage).toHaveBeenCalledTimes(1);
    expect(cachedLibrary(jf, k)?.items).toHaveLength(PAGE);
    expect(cachedLibrary(jf, { types: 'Series' })).toBeUndefined();
  });

  it('keeps movies and series listings separate', async () => {
    const jf = fakeJf(150);
    await loadMoreLibrary(jf, { types: 'Movie' });
    await loadMoreLibrary(jf, { types: 'Series' });
    expect(jf.libraryPage).toHaveBeenCalledTimes(2);
  });
});

describe('library paging when the server\'s count is off', () => {
  it('stops asking once a page adds nothing new', async () => {
    const all = make(PAGE + 10);
    // The server says there are more items than it will ever return (something was deleted while scrolling).
    const libraryPage = jest.fn(async ({ startIndex = 0, limit = 200 }: { startIndex?: number; limit?: number }) => ({ items: all.slice(startIndex, startIndex + limit), total: PAGE + 50 }));
    const jf = { libraryPage } as any;
    const k = { types: 'Movie' };
    await loadMoreLibrary(jf, k);
    await loadMoreLibrary(jf, k);
    const r = await loadMoreLibrary(jf, k); // nothing new comes back
    expect(r.items).toHaveLength(PAGE + 10);
    expect(r.total).toBe(PAGE + 10);
    await loadMoreLibrary(jf, k);
    await loadMoreLibrary(jf, k);
    expect(libraryPage).toHaveBeenCalledTimes(3);
  });
});
