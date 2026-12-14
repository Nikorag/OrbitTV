/** A trimmed copy of iptv-org/iptv's PLAYLISTS.md (the real layout, a handful of rows per section). */
export const PLAYLISTS_MD = `## Playlists
### Grouped by category
https://iptv-org.github.io/iptv/index.category.m3u
    <tr><td>Animation</td><td align="right">179</td><td nowrap><code>https://iptv-org.github.io/iptv/categories/animation.m3u</code></td></tr>
    <tr><td>Kids</td><td align="right">453</td><td nowrap><code>https://iptv-org.github.io/iptv/categories/kids.m3u</code></td></tr>
    <tr><td>News</td><td align="right">1078</td><td nowrap><code>https://iptv-org.github.io/iptv/categories/news.m3u</code></td></tr>
    <tr><td>Sports</td><td align="right">513</td><td nowrap><code>https://iptv-org.github.io/iptv/categories/sports.m3u</code></td></tr>
    <tr><td>Undefined</td><td align="right">1474</td><td nowrap><code>https://iptv-org.github.io/iptv/categories/undefined.m3u</code></td></tr>
### Grouped by language
https://iptv-org.github.io/iptv/index.language.m3u
    <tr><td align="left">English</td><td align="right">2936</td><td align="left" nowrap><code>https://iptv-org.github.io/iptv/languages/eng.m3u</code></td></tr>
    <tr><td align="left">French</td><td align="right">498</td><td align="left" nowrap><code>https://iptv-org.github.io/iptv/languages/fra.m3u</code></td></tr>
    <tr><td align="left">Undefined</td><td align="right">22</td><td align="left" nowrap><code>https://iptv-org.github.io/iptv/languages/undefined.m3u</code></td></tr>
### Grouped by broadcast area
#### Countries
https://iptv-org.github.io/iptv/index.country.m3u
- 🇫🇷 France <code>https://iptv-org.github.io/iptv/countries/fr.m3u</code>
- 🇬🇧 United Kingdom <code>https://iptv-org.github.io/iptv/countries/uk.m3u</code>
  - Wales <code>https://iptv-org.github.io/iptv/subdivisions/gb-wls.m3u</code>
- 🇺🇸 United States <code>https://iptv-org.github.io/iptv/countries/us.m3u</code>
  - Alabama <code>https://iptv-org.github.io/iptv/subdivisions/us-al.m3u</code>
  - Alaska <code>https://iptv-org.github.io/iptv/subdivisions/us-ak.m3u</code>
- Undefined <code>https://iptv-org.github.io/iptv/countries/undefined.m3u</code>
#### Regions
- Africa <code>https://iptv-org.github.io/iptv/regions/afr.m3u</code>
- Americas <code>https://iptv-org.github.io/iptv/regions/amer.m3u</code>
- Europe <code>https://iptv-org.github.io/iptv/regions/eur.m3u</code>
### Grouped by sources
https://iptv-org.github.io/iptv/sources/<FILENAME>.m3u
https://iptv-org.github.io/iptv/raw/<FILENAME>.m3u`;

/** A bigger synthetic index (the real one lists ~400 playlists), for tests that need a believable catalogue. */
export const bigPlaylistsMd = (n = 40) => PLAYLISTS_MD + '\n' + Array.from({ length: n }, (_, i) => `    <tr><td>Extra ${i}</td><td align="right">${i + 1}</td><td nowrap><code>https://iptv-org.github.io/iptv/categories/extra${i}.m3u</code></td></tr>`).join('\n');
