/**
 * The Apps screen: which of the apps installed on the TV show in the carousel.
 * Streaming apps we know about are added automatically when they're installed; anything else is added by hand
 * from All Apps. Removing an app remembers that, so a default doesn't come back.
 */
export type InstalledApp = { id: string; label: string };
export type AppsChoice = { added: string[]; hidden: string[] };

type Known = { name: string; packages: string[]; label: RegExp };

/** In carousel order. Matched by package name (Android TV / Fire TV / phone builds) or by the app's label as a fallback. */
export const KNOWN_APPS: Known[] = [
  { name: 'BBC iPlayer', packages: ['air.uk.co.bbc.android.mediacentre', 'uk.co.bbc.iplayer'], label: /iplayer/i },
  { name: 'Netflix', packages: ['com.netflix.ninja', 'com.netflix.mediaclient'], label: /^netflix$/i },
  { name: 'Disney+', packages: ['com.disney.disneyplus'], label: /^disney\s*\+?$/i },
  { name: 'Prime Video', packages: ['com.amazon.amazonvideo.livingroom', 'com.amazon.avod.thirdpartyclient'], label: /^(amazon )?prime video$/i },
  { name: 'ITVX', packages: ['air.ITVMobilePlayer', 'com.itv.itvx'], label: /^itvx?( hub)?$/i },
  { name: 'Channel 4', packages: ['com.channel4.ondemand', 'uk.co.channel4.channel4'], label: /^(channel 4|all 4)$/i },
  { name: 'Channel 5', packages: ['com.channel5.my5', 'uk.co.channel5.my5'], label: /^(channel 5|my5)$/i },
  { name: 'NOW', packages: ['com.nowtv.nowtv', 'com.bskyb.nowtv.beta', 'com.bskyb.nowtv'], label: /^(now|now tv|nowtv)$/i },
  { name: 'Jellyfin', packages: ['org.jellyfin.androidtv', 'org.jellyfin.mobile'], label: /^jellyfin/i },
  { name: 'Plex', packages: ['com.plexapp.android'], label: /^plex$/i },
];

export const NO_CHOICE: AppsChoice = { added: [], hidden: [] };

/** The installed app for each known service, in carousel order (a TV build wins over a phone build). */
export function defaultApps(installed: InstalledApp[]): InstalledApp[] {
  const out: InstalledApp[] = [];
  for (const k of KNOWN_APPS) {
    const byId = k.packages.map((p) => installed.find((a) => a.id === p)).find(Boolean);
    const hit = byId ?? installed.find((a) => k.label.test(a.label.trim()));
    if (hit && !out.some((o) => o.id === hit.id)) out.push(hit);
  }
  return out;
}

/** What the carousel shows: the known apps that are installed (unless removed), then the ones added by hand. */
export function visibleApps(installed: InstalledApp[], choice: AppsChoice): InstalledApp[] {
  const out = defaultApps(installed).filter((a) => !choice.hidden.includes(a.id));
  for (const id of choice.added) {
    const a = installed.find((x) => x.id === id);
    if (a && !out.some((o) => o.id === id)) out.push(a);
  }
  return out;
}

export const addApp = (c: AppsChoice, id: string): AppsChoice => ({
  added: c.added.includes(id) ? c.added : [...c.added, id],
  hidden: c.hidden.filter((h) => h !== id),
});

export const removeApp = (c: AppsChoice, id: string): AppsChoice => ({
  added: c.added.filter((a) => a !== id),
  hidden: c.hidden.includes(id) ? c.hidden : [...c.hidden, id],
});
