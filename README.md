<p align="center">
  <img src="docs/assets/logo.png" alt="Orbit logo" width="140" />
</p>

<h1 align="center">Orbit</h1>

<p align="center">
  <b>A Sky Q-style home screen for Fire TV and Android TV that puts your Jellyfin, Emby or Plex library, your recordings and live IPTV in one remote-friendly app.</b><br />
  Live guide, recording from the guide, a rotating "what's on" hero, and everything reachable with a D-pad.
</p>

<p align="center">
  <a href="https://github.com/Nikorag/OrbitTV/releases"><img alt="Release" src="https://img.shields.io/github/v/release/Nikorag/OrbitTV?sort=semver&color=0c3ad8" /></a>
  <a href="https://github.com/Nikorag/OrbitTV/actions/workflows/test.yml"><img alt="Tests" src="https://img.shields.io/github/actions/workflow/status/Nikorag/OrbitTV/test.yml?branch=main&label=tests" /></a>
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-green" /></a>
  <a href="https://ko-fi.com/nikorag"><img alt="Support on Ko-fi" src="https://img.shields.io/badge/Ko--fi-support-ff5e5b?logo=ko-fi&logoColor=white" /></a>
  <img alt="Platform: Fire TV and Android TV" src="https://img.shields.io/badge/platform-Fire%20TV%20%7C%20Android%20TV-lightgrey" />
  <img alt="Expo SDK 58" src="https://img.shields.io/badge/Expo-SDK%2058-000020" />
  <img alt="Node 22+" src="https://img.shields.io/badge/node-%E2%89%A522-339933" />
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-3178c6" />
</p>

---

## What it does

Orbit is a TV app for people who already run their own media: a [Jellyfin](https://jellyfin.org), [Emby](https://emby.media) or [Plex](https://plex.tv) server for films and shows (and, with Jellyfin or Emby, recordings), and an IPTV provider that gives you an M3U playlist and an XMLTV guide. It stitches them into one interface in the style of a Sky Q box:

1. **A live TV guide you can drive with a remote.** Up and Down change channel, Left and Right move through time, and the picture keeps playing in a preview window while you browse.
2. **A proper channel overlay.** Press Select while watching to see the channel, what's on now and what's next. Up and Down flick through channels, Left and Right browse the schedule.
3. **Recording from the guide.** Pick any future programme and record it, or record the whole series. Orbit schedules it on your Jellyfin or Emby server and marks it in the guide with a red dot (two for a series).
4. **Your library.** Movies, TV shows with season tabs, resume points, and your recordings grouped by show.
5. **A home screen that tells you what to watch.** A hero banner rotates every 10 seconds through random titles from your library and programmes that are on right now, and "Today's top picks" ranks what's on using your favourites and what has just started.

It runs entirely on your own hardware: Orbit talks to your media server and your playlist URLs directly. There is no Orbit server and no account.

## Screenshots

Screenshots are from a Fire TV Stick 4K Max.

<p align="center">
  <img src="docs/assets/screenshot-home.jpg" alt="Home: a rotating hero banner above Today's top picks, which are live programmes ranked for what to watch now" width="860" />
</p>

<p align="center">
  <img src="docs/assets/screenshot-guide.jpg" alt="TV guide: the side menu has become the channel filters, with the guide grid on the right" width="860" />
</p>

<p align="center">
  <img src="docs/assets/screenshot-overlay.jpg" alt="Channel overlay over live TV, showing the channel, the programme and what is on next" width="860" />
</p>

<p align="center">
  <img src="docs/assets/screenshot-record.jpg" alt="Programme options for a future programme: watch, record, record series, favourite" width="860" />
</p>

<p align="center">
  <img src="docs/assets/screenshot-shows.jpg" alt="TV shows library grid" width="420" />
  <img src="docs/assets/screenshot-detail.jpg" alt="Show detail page with season tabs and episodes" width="420" />
</p>

<p align="center">
  <img src="docs/assets/screenshot-recordings.jpg" alt="Recordings, grouped by show, with a Scheduled tile" width="860" />
</p>

## Features

- **Sky-style guide.** Up and Down change channel, Left and Right move through time, long-press OK for options. The side menu turns into the channel filters (All plus each playlist group), and Back steps out: grid, then filters, then main menu.
- **Live preview with sound.** Watching something and press Back: the picture shrinks into the top-left preview and keeps playing. It is the same video element as full screen, so it never opens a second stream. Back again returns to full screen.
- **Channel overlay.** Glass-style overlay over live TV with the channel number, programme art and description, plus the previous and next programmes. Selecting a future programme opens the recording options.
- **Record from the guide.** Single recordings and series recordings are created on Jellyfin or Emby (Live TV must be set up there; not available with Plex). Recorded and scheduled programmes carry a red dot, series two.
- **Recordings screen.** Everything Jellyfin or Emby recorded, grouped by show, with a tile for scheduled recordings.
- **Media server: Jellyfin, Emby or Plex.** Choose which in Settings > Media server. Jellyfin and Emby give you everything (library, recordings, Live TV scheduling). Plex gives you the library: movies and shows, Continue watching, search, track selection and watched state, but no recording or Live TV scheduling. Plex signs in with the server address and an X-Plex-Token.
- **Library.** Movies and TV shows, with detail pages, season tabs, resume, direct play with transcode fallback, play, pause and seek with a progress bar, audio and subtitle track selection (remembered per series), and mark as watched or unwatched.
- **Coming soon (Radarr and Sonarr).** Optional. Upcoming films and episodes show in a *Coming soon* row on Home, with the release date on each tile. Opening one shows its details page with Play greyed out and when it will be available. For a series you already have, the page gains an *Available now | Coming soon* switch above the season tabs, so you can browse its upcoming episodes by season.
- **Programme artwork.** The guide's thumbnails are looked up by title on [TMDB](https://www.themoviedb.org) (optional API key) and then [TVMaze](https://www.tvmaze.com), with a category placeholder (entertainment, sport, news, kids) when nothing is found. Results are cached.
- **Requests (Seerr).** Optional. Add your Seerr, Jellyseerr or Overseerr address and API key in Settings > Coming soon. Search then shows a *Not in your library* section with a request dialog (films, or tick the seasons of a show you want; seasons already requested or available are skipped), and Home gets a *Your requests* row with their status. Requests are made as the account the API key belongs to.
- **Home Assistant (MQTT).** Optional. Turn on Settings > Home Assistant and give Orbit your MQTT broker, and it appears in Home Assistant as a device showing what is playing, with Play, Pause and Stop buttons. Android only; see [Configuration](docs/configuration.md#home-assistant).
- **Recording about to start.** While you watch live TV (full screen or in the preview) and a recording on another channel is due to start within two minutes (or already has) and would need your stream, a notice offers *Switch to that channel*, *Cancel this recording* or *Stop watching*. Back or *Keep watching* dismisses it for that recording. It follows the Recording guard setting.
- **Recording clashes.** Scheduling a recording that overlaps others (more channels than you have streams, padding included) warns you straight away with *Keep both* or *Cancel this recording*, and the Scheduled page flags clashing recordings. The limit is the Recording guard setting, or the server's tuner count (Jellyfin or Emby).
- **Next up.** A Home row with the next unwatched episode of each show you're following (Next Up on Jellyfin and Emby, On Deck on Plex), under Continue watching.
- **Home hero.** Random library titles and programmes that are on now, rotating every 10 seconds. The title colour is chosen from the artwork for contrast. Press Up from the picks to focus it, Left and Right to browse, OK to open.
- **Today's top picks.** Live programmes ranked by favourites, the last channel you watched, how recently they started, length and description, de-duplicated by title. Then your next unfinished episode and the latest films.
- **Apps launcher.** An *Apps* menu (Android TV and Fire TV only) with your apps as squares in a carousel. The streaming apps it finds installed (BBC iPlayer, Netflix, Disney+, Prime Video, ITVX, Channel 4, Channel 5, NOW, Jellyfin and Plex) are added automatically. Everything else is added from *All Apps*: select an app there to add or remove it. Hold OK on an app in the carousel to remove it. Select an app to launch it.
- **Search.** A letter strip down the side; searches your movies and shows and your live channels.
- **Resume last channel.** Optionally start the last channel you watched in the preview window when the app opens.
- **Favourites.** Mark channels from the guide, then pick *Favourites* in the guide's filter list for a favourites-only guide.
- **Fast on small hardware.** Tuned for a Fire TV Stick with under 2 GB of RAM: a 12 MB XMLTV guide parses in about two seconds, guides and libraries are cached, and poster prefetching is limited.
- **Runs in a browser too.** `npx expo start --web` gives you the whole app with the keyboard standing in for the remote, which makes development quick.

## Requirements

- A **Fire TV or Android TV** device (Fire TV Stick 4K Max tested). ARM 32 and 64-bit builds are produced.
- A **Jellyfin, Emby or Plex server** (for movies and shows; recordings need Jellyfin or Emby). Optional if you only want live TV.
- Optional: **Radarr** and/or **Sonarr** (v3 or later) for the Coming soon row.
- An **IPTV playlist** (M3U) and ideally an **XMLTV guide**. Optional if you only want your media server.
- For **recording**: Jellyfin or Emby Live TV configured with the same playlist and guide, so channel names match.
- To build it yourself: Node.js 22+, JDK 17 and the Android SDK.

## Recommended: use Dispatcharr alongside Orbit

For live TV we suggest running [Dispatcharr](https://github.com/dispatcharr/dispatcharr) in tandem with Orbit. Dispatcharr is a self-hosted IPTV manager: it sits between your provider and your apps, lets you tidy channels, groups and guide data in one place, and serves a clean M3U playlist and XMLTV guide. Point Orbit's **Playlist URL** and **Guide URL** (Settings, IPTV playlist) at Dispatcharr, and use the same playlist and guide in Jellyfin Live TV so recording matches by channel name.

## Install

Orbit is sideloaded; it is not in an app store.

1. Download `orbit-tv-vX.Y.Z.apk` from the [latest release](https://github.com/Nikorag/OrbitTV/releases/latest).
2. On the TV, enable developer options and ADB debugging (on Fire TV: *Settings, My Fire TV, About*, press OK on the device name seven times, then *Developer options, ADB debugging* and *Apps from unknown sources*).
3. From your computer:

   ```sh
   adb connect <tv-ip>:5555
   adb install -r orbit-tv-vX.Y.Z.apk
   ```

   Alternatively put the APK somewhere you can fetch it and use the **Downloader** app on the TV.

To update, install the new APK over the old one. Your settings are kept.

### Build it yourself

```sh
git clone https://github.com/Nikorag/OrbitTV.git && cd OrbitTV
npm install
cd android
EXPO_TV=1 ./gradlew assembleRelease -PreactNativeArchitectures=armeabi-v7a,arm64-v8a
# APK: android/app/build/outputs/apk/release/app-release.apk
```

## First run

Open **Settings** at the bottom of the menu.

1. **Media server:** choose **Jellyfin**, **Emby** or **Plex** on the *Media server* row (Jellyfin is the default).
   - *Jellyfin / Emby:* enter the server address (for example `http://192.168.1.10:8096`), your username, then **Password**. Only the access token is stored, never the password.
   - *Plex:* enter the server address (for example `http://192.168.1.10:32400`), optionally a name, then your **Plex token** (your `X-Plex-Token`: in Plex Web open any item, then ⋯, *Get Info*, *View XML*, and copy `X-Plex-Token` from the address). The token is stored on the device. Plex gives you the library only: no recording or Live TV scheduling.
2. **IPTV playlist:** for an Xtream Codes provider enter the server, username and password (Orbit builds the playlist and guide URLs); otherwise enter the M3U URL and, if you have one, the XMLTV guide URL. Orbit downloads and caches both; choose how often to refresh.
3. Optional: a free **TMDB API key** for better programme artwork.

Then go to **Home**. Text entry uses the TV's on-screen keyboard.

## Remote controls

### Anywhere

| Button | Does |
|---|---|
| Up / Down / Left / Right | Move focus |
| OK / Select | Open or press |
| Back | Go back one step, to the page you came from with the same item focused. From a menu screen, returns to what is playing (full screen) or Home. On Home, exits |
| Hold Back | Quit the app from any screen |

### Home

| Button | Does |
|---|---|
| OK on **Home** in the menu | Focus jumps to *Today's top picks* |
| Up from the picks | Focus the hero |
| Left / Right on the hero | Browse the hero slides |
| OK on the hero | Open that title, or tune to that channel |

### TV guide

| Button | Does |
|---|---|
| OK on **TV guide** in the menu | The menu becomes the channel filters (All channels, Favourites once you have some, then each group). With nothing to filter by, focus goes straight to the guide |
| OK on a filter | Apply it and focus the guide |
| Up / Down | Previous / next channel |
| Left / Right | Move through time (past the edge to move the window) |
| OK on a programme airing now | Watch it |
| OK on a future programme, or long-press OK | Options: Watch, Record, Record series, Favourite |
| Back | Guide, then the filters, then the main menu |

### Watching live TV

| Button | Does |
|---|---|
| OK / Select | Show the overlay |
| Up / Down | Browse channels (overlay shows each one) |
| Left / Right | Browse the schedule |
| OK on another channel | Tune to it |
| OK on a future programme | Recording options |
| Back | Hide the overlay, then back to the menu with the picture in the preview |

### Watching your library

| Button | Does |
|---|---|
| OK / Play-Pause | Play or pause, and show the controls |
| Left / Right | Seek 10 seconds |
| Rewind / Fast-forward | Seek 30 seconds |
| Hold OK (R or O in the browser) on an episode | Mark it or its season watched or unwatched, or clear its resume point |
| Up | Open the audio and subtitle menu (when the video has a choice) |
| OK on the *Up next* card | Play the next episode now |
| Back on the *Up next* card | Cancel it and keep watching |
| Back | Pause and return to the page you started it from, with the picture parked in the preview (from a menu screen, Back resumes it full screen) |
| End of an episode or film | Plays the next episode, or returns to the page you started from if there isn't one |

### In the browser

| Key | Does |
|---|---|
| Arrow keys | D-pad |
| Enter | OK |
| Space | Play / pause |
| Escape or Backspace | Back |
| `R` or `O` | Long-press OK (programme options) |

## Configuration

Everything is under **Settings**.

| Section | Setting | Default | |
|---|---|---|---|
| Media server | Server type (Jellyfin, Emby or Plex), server address, username (or name), password (or Plex token) | Jellyfin | Sign in; shows connection status |
| IPTV sources | A list of sources: **Add a playlist (M3U URL)**, **Add an Xtream provider**, or **Browse IPTV-org playlists**. Open a source to rename it, switch it on or off, change its priority, edit its URLs or login, refresh just that source, see its status and last refresh, or remove it | | Each source is independent. A source's guide (XMLTV) is optional but needed for the guide, artwork and recording. See [IPTV sources](#iptv-sources-muxing-and-iptv-org) |
| | TMDB API key | none | Optional; TVMaze is used without it |
| | Refresh playlists | Daily | Manual, Daily or Weekly: how often each source's channel list is downloaded again. The guide is renewed about once a day on Daily and Weekly, because only the next day and a half of it is kept in memory. Orbit checks at launch, every half hour while it is open and when it comes back to the foreground. If a download fails the previous channels and guide stay on screen and it tries again an hour later. **Refresh all sources** (or **Refresh this source** on a source's page) forces both |
| | Group channels by | Playlist group | Playlist group (`group-title`) or Channel number. Number mode hides the group filters |
| | Hide empty channels | On | Hide channels with no guide data once a guide is loaded |
| | Resume last channel | Off | On startup, play the last channel in the preview window. Back makes it full screen |
| Coming soon | Radarr address and API key | | Upcoming films from Radarr's calendar (digital or disc release, else cinema date) |
| | Sonarr address and API key | | Upcoming episodes from Sonarr's calendar. **Check connections** tests both |
| Playback | Prefer direct play | On | Play the original file when the device can; falls back to server transcoding |
| | Autoplay next episode | On | In the last 30 seconds of a series episode an *Up next* card appears; it starts the next episode after 10 seconds unless you cancel |
| | Recording guard | Auto | Before tuning a channel that would take a stream from a recording in progress, asks first (*Watch anyway* or *Cancel*). Watching the channel that is being recorded is always allowed. Auto uses the server's tuner count (needs an admin account to read it) or 1; or pick 1-4 streams, or Off |
| | Offer to watch from start | On | When you tune to a programme that is also in your library (matched by series name plus season and episode, or episode title; films by exact title) or being recorded, a card offers to play it from the beginning and dismisses itself after 5 seconds. Needs `<sub-title>` or `<episode-num>` in your guide for series |
| | Transcode quality | Auto | Auto, 1080p or 720p |
| Display | Show clock | On | Clock beside the logo |
| | Home hero | Mixed | Mixed, Jellyfin or On Now ("Jellyfin" means your library, whichever server you use) |
| About | Version | | |

## How "Today's top picks" decides

Each programme airing now gets a score:

| Signal | Effect |
|---|---|
| On a favourite channel | +4 |
| The channel you last watched | +1.5 |
| Started in the last 12 minutes | +2 |
| Less than 8 minutes left | -3 |
| 80 minutes or longer (a film) | +1 |
| Has a description | +1 |
| News outside the 5pm to 8pm bulletins | -1.5 |
| Kids' programmes late at night | -2 |
| Entertainment in the evening | +0.5 |

Ties go to the lower channel number, repeated titles collapse to one, and the top four are shown first. They are followed by your next unfinished episode and the newest films. The logic is in [`src/lib/picks.ts`](src/lib/picks.ts) and is unit tested.

## Fire TV notes

- **Home tile.** On a sideloaded Fire TV the apps row draws the tile from the square app icon on a grey background; the wide banner is only used by Android TV and Google TV launchers. Amazon only shows full-width tiles for Appstore installs. After changing the icon, the Fire TV caches the old one: uninstall and reinstall, then restart the stick.
- **Remote keys.** Fire TV delivers remote keys only while a view has focus, and reports every press the same way. Orbit keeps an invisible focus target on the player so the remote works over video.
- **Memory.** Poster prefetching and the number of images on screen are deliberately limited; a Stick 4K Max has about 1.7 GB of RAM.

## Privacy

Orbit only talks to the servers you configure (your media server and your playlist and guide URLs) plus TMDB and TVMaze for artwork lookups. Programme titles are sent to those two services to find pictures; nothing else is. Settings and the media server's access token (or Plex token) are stored on the device. The app allows plain-HTTP connections because home servers usually don't have certificates.

**Web image.** The Docker image (`ghcr.io/nikorag/orbittv`) serves the browser build and a `/proxy` route that lets the page reach plain-HTTP servers on your network. That route has no login of its own: anyone who can open the site can make requests through it to the hosts it allows (home-network addresses by default). Don't expose the container to the internet without authentication in front of it (a reverse proxy with auth, a VPN or Tailscale). `ORBIT_PROXY=0` turns the route off and `ORBIT_PROXY_ALLOW` (a regex) adds hosts; see the comments in [`docker/default.conf.template`](docker/default.conf.template).

## IPTV sources, muxing and IPTV-org

Orbit can use any number of IPTV sources at once. Each source has its own settings, cache and refresh, and every enabled source feeds **one** channel lineup.

- **Sources.** Settings, IPTV sources. Add M3U playlists, Xtream providers and IPTV-org playlists, rename them, switch them on and off (an off source keeps its settings but contributes no channels), refresh them one at a time and remove them. The list order is the **priority**: use *Move up* and *Move down* on a source's page.
- **One channel, several streams.** A channel found on more than one source appears once. Entries are treated as the same channel when they share a `tvg-id` (the IPTV-org `@SD`/`@HD` suffix is ignored) or, with no `tvg-id`, have the same name once quality tags such as `HD`, `1080p` or `[Geo-blocked]` are ignored. Orbit prefers to keep channels apart when unsure: `BBC One` and `BBC One Wales`, `ITV1` and `ITV1 +1`, `UK: CNN` and `US: CNN`, and entries with different `tvg-country` or `tvg-language` are never merged. Logos are not used to match.
- **Fallback.** A merged channel plays from the highest priority source. If that stream fails it is retried once and then the next source's stream is tried automatically, with a "Switched to ..." notice. **Hold OK** on a channel in the player to pick a stream yourself (your choice is remembered per channel). A stream that failed recently is tried last next time, and comes back into use by itself.
- **Guide.** Each source's guide is kept separately and merged per channel by `tvg-id` and then name: the highest priority guide that knows the channel wins, and lower priority guides only fill gaps, so a channel never shows overlapping or duplicate programmes.
- **IPTV-org.** *Browse IPTV-org playlists* lists the playlists published by [iptv-org/iptv](https://github.com/iptv-org/iptv): countries, regions, languages, categories and states or provinces. The list is read from the repository's own [PLAYLISTS.md](https://github.com/iptv-org/iptv/blob/master/PLAYLISTS.md) (so it follows upstream), saved for a week and reused offline. Pick as many as you like: each becomes its own source and downloads only that small playlist. IPTV-org streams are community-maintained and often go offline; a playlist that upstream has dropped shows an error you can clear by removing it.
- **Upgrading.** Your existing playlist or Xtream login becomes the first source automatically, with its guide, cache, favourites and every other setting untouched.

## Troubleshooting

| Symptom | Try |
|---|---|
| Live channel won't play | On a TV, Orbit retries a failed or dropped stream three times (after 1, 3 and 6 seconds) before showing an error (the browser build does not retry yet). If it still fails, check the stream URL plays in VLC; some providers limit simultaneous connections |
| Guide is empty or out of date | Add the XMLTV URL in Settings and press **Refresh now** (the status line under it says why a download failed; downloads give up after ten minutes); channel `tvg-id`s must match the guide's channel ids (names are used as a fallback) |
| "Jellyfin doesn't have a channel called..." when recording | Set up Live TV in Jellyfin or Emby with the same playlist and guide so names match |
| Tile or icon looks wrong on Fire TV | Uninstall and reinstall the APK, then restart the stick |
| Remote does nothing during video | Update to the latest release; older builds had no focus target on the player |
| Need logs | `adb logcat -s ReactNativeJS` |

## Development

```sh
npm install
npm run typecheck     # strict TypeScript
npm test              # Jest unit tests
npx expo start --web  # the app in a browser; keyboard stands in for the remote
```

| Path | |
|---|---|
| `src/App.tsx` | Shell: stage scaling, navigation, focus hand-off, Back handling |
| `src/screens/` | Home, Guide, Library, Detail, Player, Recordings, Search, Settings |
| `src/components/` | Shared UI organised as Atomic Design (`atoms/`, `molecules/`, `organisms/`), each with Storybook stories and tests; see [CONTRIBUTING](CONTRIBUTING.md#ui-guidelines-atomic-design) |
| `src/lib/` | UI-free logic: M3U and XMLTV parsers, Jellyfin/Emby and Plex clients, artwork lookup, picks scoring, storage, blurhash |
| `src/state/` | App-wide state |
| `android/` | The Android TV project, committed because it carries TV-specific changes |
| `docs/assets/` | Logo and screenshots |

The layout is authored at 1280 by 720 and scaled to the screen. Files named `*.web.ts(x)` are the browser versions of native-only modules.

### Tests and CI

Unit tests cover the logic that doesn't depend on the TV's focus engine: the playlist and guide parsers (including a performance guard for large guides), the picks scoring, recording-state matching, artwork categories, the colour-contrast maths, settings storage, when the playlist and guide are due a refresh, live-stream retries and resume positions. `src/state/AppState.test.tsx` loads and refreshes a playlist and guide end to end against a fake network.

| Workflow | When | What |
|---|---|---|
| [**Tests**](.github/workflows/test.yml) | Every pull request and push to `main` | `npm ci`, typecheck, Jest |
| [**Security**](.github/workflows/security.yml) | Every pull request, push to `main` and weekly | `npm audit`, dependency review, secret scan (CodeQL runs via GitHub's default setup) |
| [**Storybook**](.github/workflows/storybook.yml) | Every pull request and push to `main` | Builds Storybook, runs every story's interaction test and compares screenshots with the approved baselines |
| [**Android build**](.github/workflows/android.yml) | Pull requests that touch `android/`, `package.json`, the lockfile, `app.json` or `babel.config.js` | Compiles the release APK (32-bit ARM only) so a broken native build is caught before a release; publishes nothing |
| [**Release APK**](.github/workflows/release.yml) | Pushing a tag like `v1.2.0` | Runs the tests, builds the Fire TV / Android TV APK (32 and 64-bit ARM), attaches `orbit-tv-v1.2.0.apk` and its SHA-256 checksum to a GitHub release, and publishes the web image once the APK has built |

Every action is pinned to a commit SHA and each job gets only the token permissions it needs; Dependabot raises the pins.

To cut a release:

```sh
git tag v1.2.0 && git push origin v1.2.0
```

The tag sets the version name (`1.2.0`) and the build number (`major*10000 + minor*100 + patch`). Release builds are signed with the debug key unless a release keystore is configured; see [Release signing](CONTRIBUTING.md#release-signing).

## AI usage disclosure

Roughly 96% of this project's code was written by AI (Claude, via Claude Code). It is directed, reviewed and accepted by a senior software architect with 15 years of experience, who decides what gets built, how it is structured and what ships. The AI writes most of the code. A person owns the design and the result.

Checks are in place to keep quality up and to catch regressions and security flaws:

- Every change goes through a pull request tied to an issue. Nothing is committed straight to `main`.
- CI runs the TypeScript typecheck and the full Jest suite on every pull request and push to `main`, and again before any release APK is built (see [Tests and CI](#tests-and-ci)).
- New logic is kept in UI-free modules with unit tests, so behaviour is pinned down and regressions show up as failing tests.
- Changes are exercised in the browser preview and on a real Fire TV before release, because focus and remote handling can't be proven by unit tests alone.
- A [**Security** workflow](.github/workflows/security.yml) runs on every pull request, on `main` and weekly: `npm audit` on runtime dependencies (high and critical fail the build), dependency review of anything a PR adds, and a secret scan. GitHub's CodeQL code scanning (default setup, JavaScript/TypeScript and Actions) analyses the code alongside it, and Dependabot proposes dependency and Actions updates.
- Credentials are handled conservatively: Media server passwords are never stored (only the access token), and the app talks only to the servers you configure (see [Privacy](#privacy)).

None of this makes the software flawless. Orbit is a personal tool I built for my own household and have made public in case it's useful to others. It is provided as is, so if you find a bug or a security problem, please [open an issue](https://github.com/Nikorag/OrbitTV/issues/new/choose).

## Contributing

Bug reports, ideas and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first; it covers setup, running on a TV, the Fire TV focus gotchas and the pull request checklist. Use the [issue templates](https://github.com/Nikorag/OrbitTV/issues/new/choose) for bugs and feature requests.

## Support

Orbit is free and built in spare time. If it is useful to you, you can [buy me a coffee on Ko-fi](https://ko-fi.com/nikorag). Never expected, always appreciated.

## Licence

[MIT](LICENSE)
