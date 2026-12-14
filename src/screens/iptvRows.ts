import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../state/AppState';
import { ago, IptvSource, isIptvOrg, nameFromUrl, sourceUrls, statusLine } from '../lib/sources';
import { CatalogueResult, loadCatalogue, Preset, PRESET_KINDS, PresetKind, sortPresets } from '../lib/iptvOrg';
import { settingsNav } from '../lib/settingsNav';
import type { Editing, Row } from './sourceRows';

/**
 * Settings > IPTV sources. The left-hand menu is a tree (IPTV_TREE); each leaf is a page of plain rows (label, value,
 * OK to act), so it works with a D-pad and renders the same on the TV and on the phone layout. A source's own page
 * opens from the list as a drill-down inside its leaf. Long lists (hundreds of countries) are paged, with search.
 */
export type MenuNode = { key: string; label: string; children?: MenuNode[] };

export const IPTV_TREE: MenuNode[] = [
  { key: 'status', label: 'Status' },
  {
    key: 'sources', label: 'Sources', children: [
      { key: 'list', label: 'List of sources' },
      {
        key: 'add', label: 'Add source', children: [
          { key: 'xtream', label: 'Xtream' },
          { key: 'm3u', label: 'M3U' },
          { key: 'org', label: 'IPTV-org', children: PRESET_KINDS.map((k) => ({ key: k.kind, label: k.label })) },
        ],
      },
    ],
  },
  { key: 'settings', label: 'Settings' },
];

/** The menu items shown for a trail of entered branches (relative to IPTV sources; [] = its top level). */
export function childrenAt(trail: readonly string[]): MenuNode[] {
  let nodes = IPTV_TREE;
  for (const k of trail) nodes = nodes.find((n) => n.key === k)?.children ?? [];
  return nodes;
}
export const nodeAt = (trail: readonly string[], key: string) => childrenAt(trail).find((n) => n.key === key);

/** Labels from the top of IPTV sources down to a page, e.g. ['IPTV sources', 'Sources', 'Add source', 'IPTV-org', 'Countries']. */
export function crumbsForPage(page: string): string[] {
  const out = ['IPTV sources'];
  let nodes = IPTV_TREE;
  for (const k of page.split('/')) {
    const n = nodes.find((x) => x.key === k);
    if (!n) break;
    out.push(n.label);
    nodes = n.children ?? [];
  }
  return out;
}

/** The page a menu position shows: a branch shows its first leaf. Returns the path, e.g. 'sources/add/org/country'. */
export function pageFor(trail: readonly string[], key: string): string {
  const path = [...trail, key];
  let node = nodeAt(trail, key);
  while (node?.children?.length) { node = node.children[0]; path.push(node.key); }
  return path.join('/');
}

const PAGE = 30;
const KIND_LABEL = { m3u: 'M3U playlist', xtream: 'Xtream provider', iptvorg: 'IPTV-org community playlist' } as const;

/** Move the menu: `trail` = branches entered (relative to IPTV sources), `key` = the highlighted item. */
export type Navigate = (trail: string[], key: string) => void;

export function useIptvRows(active: boolean, page: string, setEditing: (e: Editing | null) => void, shared: Row[], navigate?: Navigate): Row[] {
  const app = useApp();
  const { sources, sourceStatus: status } = app;
  const [openId, setOpenId] = useState<string | null>(null); // a source's own page, opened from the list
  const [from, setFrom] = useState<string | undefined>(); // the source to focus when the list shows
  const [confirm, setConfirm] = useState<string | null>(null); // source id awaiting a second press to remove
  const [browse, setBrowse] = useState({ page: 1, q: '' });
  const [xt, setXt] = useState({ url: '', user: '', pass: '' }); // the Add > Xtream form
  const [m3, setM3] = useState({ url: '', epg: '' }); // the Add > M3U form
  const [cat, setCat] = useState<{ loading: boolean; res?: CatalogueResult }>({ loading: false });
  const orgKind = page.startsWith('sources/add/org/') ? (page.split('/')[3] as PresetKind) : null;

  useEffect(() => { setOpenId(null); setConfirm(null); setBrowse({ page: 1, q: '' }); }, [page, active]);
  useEffect(() => { setConfirm(null); }, [openId]);

  // Back steps out of a source's page to the list before the menus see it.
  useEffect(() => {
    if (!active || !openId) { settingsNav.set(null); return; }
    settingsNav.set(() => { setFrom(openId); setOpenId(null); return true; });
    return () => settingsNav.set(null);
  }, [active, openId]);

  const loadCat = useCallback((force = false) => {
    setCat((c) => ({ ...c, loading: true }));
    loadCatalogue({ force }).then((res) => setCat({ loading: false, res }));
  }, []);
  useEffect(() => { if (active && orgKind && !cat.res && !cat.loading) loadCat(); }, [active, orgKind, cat.res, cat.loading, loadCat]);

  return useMemo(() => {
    if (!active) return [];
    const text = (title: string, initial: string, placeholder: string, onSubmit: (v: string) => void, secret = false) => () =>
      setEditing({ title, initial, placeholder, secret, onSubmit: (v) => { onSubmit(v); setEditing(null); } });
    const toList = (id: string) => { setFrom(id); navigate?.(['sources'], 'list'); };

    // ---------- Status ----------
    if (page === 'status') {
      const on = sources.filter((x) => x.enabled).length;
      return [
        { id: 'lineup', label: 'Channel lineup', hint: 'Channels from every enabled source are combined into one lineup; a channel found on several sources appears once.', value: app.liveStatus.message ?? (sources.length ? 'Nothing loaded' : 'No sources yet'), tone: app.liveStatus.kind === 'ok' ? 'ok' : app.liveStatus.kind === 'error' ? 'error' : undefined, info: true },
        ...(on ? [{ id: 'reload', label: 'Refresh all sources', hint: 'Download every enabled source again.', value: app.liveStatus.kind === 'busy' ? app.liveStatus.message ?? 'Working…' : 'Press OK', onPress: () => { app.refreshLive(); } } as Row] : []),
      ];
    }

    // ---------- Settings ----------
    if (page === 'settings') return shared;

    // ---------- Sources > one source ----------
    const s = page === 'sources/list' && openId ? sources.find((x) => x.id === openId) : undefined;
    if (s) {
      const i = sources.indexOf(s);
      const st = status[s.id];
      const u = sourceUrls(s);
      const set = (patch: Partial<IptvSource>) => app.updateSource(s.id, patch);
      const mask = (v?: string) => (v ? '••••••••' : 'Not set');
      const rows: Row[] = [
        { id: 'b', label: '‹ Back to the list', value: '', preferred: true, onPress: () => { setFrom(s.id); setOpenId(null); } },
        { id: 'n', label: 'Name', value: s.name, onPress: text('Source name', s.name, 'My playlist', (v) => v && set({ name: v })) },
        { id: 'on', label: 'Enabled', hint: 'Turn a source off to take its channels out of the lineup without losing its settings.', value: s.enabled ? 'On' : 'Off', onPress: () => set({ enabled: !s.enabled }) },
        { id: 'pri', label: 'Priority', hint: 'When a channel is on several sources, the highest one is played first and the others are kept as fallbacks.', value: `${i + 1} of ${sources.length}`, info: true },
        ...(i > 0 ? [{ id: 'up', label: 'Move up (higher priority)', value: '', onPress: () => app.moveSource(s.id, -1) } as Row] : []),
        ...(i < sources.length - 1 ? [{ id: 'down', label: 'Move down (lower priority)', value: '', onPress: () => app.moveSource(s.id, 1) } as Row] : []),
      ];
      if (s.kind === 'xtream') {
        rows.push(
          { id: 'xu', label: 'Xtream server', value: s.xtreamUrl || 'Not set', onPress: text('Xtream server address', s.xtreamUrl ?? '', 'http://provider.example.com:8080', (v) => set({ xtreamUrl: v })) },
          { id: 'xn', label: 'Xtream username', value: s.xtreamUser || 'Not set', onPress: text('Xtream username', s.xtreamUser ?? '', 'Username', (v) => set({ xtreamUser: v })) },
          { id: 'xp', label: 'Xtream password', value: mask(s.xtreamPass), onPress: text('Xtream password', s.xtreamPass ?? '', '', (v) => set({ xtreamPass: v }), true) },
        );
      } else if (s.kind === 'm3u') {
        rows.push(
          { id: 'm3u', label: 'Playlist URL (M3U)', value: s.m3uUrl || 'Not set', onPress: text('M3U playlist URL', s.m3uUrl, 'https://example.com/playlist.m3u', (v) => set({ m3uUrl: v })) },
          { id: 'epg', label: 'Guide URL (XMLTV)', value: s.epgUrl || (u.epgUrl ? 'Inferred from the playlist' : 'Not set'), onPress: text('XMLTV guide URL (optional)', s.epgUrl, 'https://example.com/guide.xml', (v) => set({ epgUrl: v })) },
        );
      } else {
        rows.push(
          { id: 'org', label: 'IPTV-org', hint: 'A community-maintained playlist from github.com/iptv-org/iptv. Streams come and go: some will not play, and channels with several streams fall back automatically.', value: s.preset ? `${s.preset.kind}: ${s.preset.key}` : '', info: true },
          { id: 'epg', label: 'Guide URL (XMLTV, optional)', value: s.epgUrl || 'Not set', onPress: text('XMLTV guide URL (optional)', s.epgUrl, 'https://example.com/guide.xml', (v) => set({ epgUrl: v })) },
        );
      }
      if (s.kind !== 'xtream' && !s.epgUrl.trim()) rows.push({ id: 'hdr', label: 'Use the playlist\'s own guide', hint: 'Some playlists name a guide in their header. Off by default: those guides can be large.', value: s.epgFromPlaylist ? 'On' : 'Off', onPress: () => set({ epgFromPlaylist: !s.epgFromPlaylist }) });
      rows.push(
        { id: 'go', label: 'Refresh this source', hint: 'Download just this source again. The others are not touched.', value: st?.kind === 'busy' ? st.message ?? 'Working…' : 'Press OK', onPress: () => { app.refreshSource(s.id); } },
        { id: 'st', label: 'Status', value: statusLine(s, st), tone: st?.kind === 'ok' ? 'ok' : st?.kind === 'error' ? 'error' : undefined, info: true },
        { id: 'last', label: 'Last refreshed', value: st?.lastSuccessAt ? ago(st.lastSuccessAt) : 'Never', info: true },
        ...(st?.lastError ? [{ id: 'err', label: 'Last error', value: st.lastError, tone: 'error', info: true } as Row] : []),
        confirm === s.id
          ? { id: 'rm', label: 'Press OK again to remove this source', value: 'Remove', tone: 'error', onPress: () => { app.removeSource(s.id); setConfirm(null); setOpenId(null); } }
          : { id: 'rm', label: 'Remove source', value: '', onPress: () => setConfirm(s.id) },
      );
      return rows;
    }

    // ---------- Sources > List of sources ----------
    if (page === 'sources/list') {
      if (!sources.length) return [{ id: 'none', label: 'No sources yet', hint: 'Go back and choose Add source.', value: '', info: true }];
      return sources.map((x, i): Row => {
        const st = status[x.id];
        return {
          id: `src-${x.id}`, label: `${i + 1}. ${x.name}`, hint: KIND_LABEL[x.kind], preferred: x.id === from,
          value: statusLine(x, st), tone: !x.enabled ? undefined : st?.kind === 'error' ? 'error' : st?.kind === 'ok' ? 'ok' : undefined,
          onPress: () => setOpenId(x.id),
        };
      });
    }

    // ---------- Sources > Add source > Xtream ----------
    if (page === 'sources/add/xtream') {
      const ready = !!(xt.url.trim() && xt.user.trim() && xt.pass.trim());
      return [
        { id: 'xu', label: 'Xtream server', hint: 'Orbit builds the playlist and guide for you.', value: xt.url || 'Not set', onPress: text('Xtream server address', xt.url, 'http://provider.example.com:8080', (v) => setXt({ ...xt, url: v })) },
        { id: 'xn', label: 'Xtream username', value: xt.user || 'Not set', onPress: text('Xtream username', xt.user, 'Username', (v) => setXt({ ...xt, user: v })) },
        { id: 'xp', label: 'Xtream password', value: xt.pass ? '••••••••' : 'Not set', onPress: text('Xtream password', xt.pass, '', (v) => setXt({ ...xt, pass: v }), true) },
        { id: 'go', label: 'Add provider', hint: ready ? undefined : 'Fill in the server, username and password first.', value: ready ? 'Press OK' : '', info: !ready, onPress: () => { const n = app.addSource({ kind: 'xtream', name: 'Xtream provider', xtreamUrl: xt.url.trim(), xtreamUser: xt.user.trim(), xtreamPass: xt.pass.trim() }); setXt({ url: '', user: '', pass: '' }); toList(n.id); } },
      ];
    }

    // ---------- Sources > Add source > M3U ----------
    if (page === 'sources/add/m3u') {
      const ready = /^https?:\/\//i.test(m3.url.trim());
      return [
        { id: 'm3u', label: 'Playlist URL (M3U)', value: m3.url || 'Not set', onPress: text('M3U playlist URL', m3.url, 'https://example.com/playlist.m3u', (v) => setM3({ ...m3, url: v })) },
        { id: 'epg', label: 'Guide URL (XMLTV, optional)', value: m3.epg || 'Not set', onPress: text('XMLTV guide URL (optional)', m3.epg, 'https://example.com/guide.xml', (v) => setM3({ ...m3, epg: v })) },
        { id: 'go', label: 'Add playlist', hint: ready ? undefined : 'Enter a playlist address starting with http:// or https://.', value: ready ? 'Press OK' : '', info: !ready, onPress: () => { const n = app.addSource({ kind: 'm3u', name: nameFromUrl(m3.url), m3uUrl: m3.url.trim(), epgUrl: m3.epg.trim() }); setM3({ url: '', epg: '' }); toList(n.id); } },
      ];
    }

    // ---------- Sources > Add source > IPTV-org > Countries, Regions... ----------
    if (orgKind) {
      const res = cat.res;
      const presets = res?.catalogue?.presets ?? [];
      const added = (p: Preset) => sources.find((x) => isIptvOrg(x) && x.preset?.kind === p.kind && x.preset.key === p.key);
      const catRow: Row = cat.loading
        ? { id: 'cat', label: 'IPTV-org playlists', value: 'Loading the list…', info: true }
        : !res?.catalogue
          ? { id: 'cat', label: 'IPTV-org playlists', hint: 'The list of playlists is read from github.com/iptv-org/iptv.', value: res?.error ?? 'Not loaded', tone: 'error', onPress: () => loadCat(true) }
          : { id: 'cat', label: 'IPTV-org playlists', hint: res.stale ? `Could not reach the repository (${res.error}). Showing the list saved ${ago(res.catalogue.fetchedAt)}.` : undefined, value: res.stale ? 'Press OK to retry' : `${presets.length} playlists · updated ${ago(res.catalogue.fetchedAt)}`, tone: res.stale ? 'error' : undefined, onPress: () => loadCat(true) };
      const meta = PRESET_KINDS.find((k) => k.kind === orgKind)!;
      const needle = browse.q.trim().toLowerCase();
      const all = sortPresets(presets.filter((p) => p.kind === orgKind && (!needle || p.name.toLowerCase().includes(needle) || p.key.toLowerCase() === needle)));
      const shown = all.slice(0, browse.page * PAGE);
      return [
        catRow,
        { id: 'q', label: 'Search', hint: `${meta.hint} Pick as many as you like: each becomes its own source.`, value: browse.q || 'All', onPress: text(`Search ${meta.label.toLowerCase()}`, browse.q, 'e.g. united', (v) => setBrowse({ page: 1, q: v })) },
        ...shown.map((p) => {
          const a = added(p);
          return {
            id: `p-${p.id}`, label: `${p.flag ? `${p.flag}  ` : ''}${a ? '✓ ' : ''}${p.name}`,
            value: a ? 'Added · OK to remove' : p.count ? `${p.count} channels · Add` : 'Add',
            tone: a ? 'ok' : undefined,
            onPress: () => (a ? app.removeSource(a.id) : void app.addSource({ kind: 'iptvorg', name: `IPTV-org: ${p.name}`, m3uUrl: p.url, preset: { kind: p.kind, key: p.key } })),
          } as Row;
        }),
        ...(all.length > shown.length ? [{ id: 'more', label: `Show more (${all.length - shown.length} left)`, value: '', onPress: () => setBrowse({ ...browse, page: browse.page + 1 }) } as Row] : []),
        ...(!all.length && !cat.loading ? [{ id: 'none', label: 'Nothing matches', value: '', info: true } as Row] : []),
      ];
    }
    return [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, page, openId, sources, status, cat, confirm, from, browse, xt, m3, app.liveStatus, shared, navigate]);
}
