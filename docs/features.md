---
layout: default
title: Features
nav_order: 2
---

# Features
{: .no_toc }

- **Sky-style guide.** Up and Down change channel, Left and Right move through time, long-press OK for options. The side menu turns into the channel filters (All plus each playlist group), and Back steps out: grid, then filters, then main menu.
- **Live preview with sound.** Watching something and press Back: the picture shrinks into the top-left preview and keeps playing. It is the same video element as full screen, so it never opens a second stream. Back again returns to full screen.
- **Channel overlay.** Glass-style overlay over live TV with the channel number, programme art and description, plus the previous and next programmes. Selecting a future programme opens the recording options.
- **Record from the guide.** Single recordings and series recordings are created on Jellyfin or Emby (Live TV must be set up there; not available with Plex). Recorded and scheduled programmes carry a red dot, series two.
- **Recordings screen.** Everything Jellyfin or Emby recorded, grouped by show, with a tile for scheduled recordings.
- **Media server: Jellyfin, Emby, Plex, or M3U / Xtream VOD.** Choose which in Settings > Media server. Jellyfin and Emby give you everything (library, recordings, Live TV scheduling). Plex gives you the library: movies and shows, Continue watching, search, track selection and watched state, but no recording or Live TV scheduling. Plex signs in with the server address and an X-Plex-Token. **M3U (VOD)** takes just a playlist address and lists its films and series (entries in a group such as Movies or Series, with /movie/ or /series/ in the address, or with S01E02 in the name; everything else is treated as live TV and ignored). **Xtream (VOD)** signs in with the provider address, username and password and lists the provider's films and series through its API (episodes load when you open a show). Neither has watched state, Continue watching, recording or transcoding.
- **Library.** Movies and TV shows, with detail pages, season tabs, resume, direct play with transcode fallback, play, pause and seek with a progress bar, audio and subtitle track selection (remembered per series), and mark as watched or unwatched.
- **Coming soon (Radarr and Sonarr).** Optional. Upcoming films and episodes show in a *Coming soon* row on Home, with the release date on each tile. Opening one shows its details page with Play greyed out and when it will be available. For a series you already have, the page gains an *Available now | Coming soon* switch above the season tabs, so you can browse its upcoming episodes by season.
- **Programme artwork.** The guide's thumbnails are looked up by title on [TMDB](https://www.themoviedb.org) (optional API key) and then [TVMaze](https://www.tvmaze.com), with a category placeholder (entertainment, sport, news, kids) when nothing is found. Results are cached.
- **Requests (Seerr).** Optional. Add your Seerr, Jellyseerr or Overseerr address and API key in Settings > Coming soon. Search then shows a *Not in your library* section with a request dialog (films, or tick the seasons of a show you want; seasons already requested or available are skipped), and Home gets a *Your requests* row with their status. Requests are made as the account the API key belongs to.
- **Set up from your phone.** In Settings > Media server, *Set up from your phone* shows a QR code. Scan it on the same Wi-Fi and a form opens on your phone for your server addresses, playlist and guide URLs and API keys. The TV hosts the page itself (no outside server), only while the QR code is open; the link carries a one-time secret and saved keys are never sent back to the phone.
- **Recording about to start.** While you watch live TV (full screen or in the preview) and a recording on another channel is due to start within two minutes (or already has) and would need your stream, a notice offers *Switch to that channel*, *Cancel this recording* or *Stop watching*. Back or *Keep watching* dismisses it for that recording. It follows the Recording guard setting.
- **Recording clashes.** Scheduling a recording that overlaps others (more channels than you have streams, padding included) warns you straight away with *Keep both* or *Cancel this recording*, and the Scheduled page flags clashing recordings. The limit is the Recording guard setting, or the server's tuner count (Jellyfin or Emby).
- **Next up.** A Home row with the next unwatched episode of each show you're following (Next Up on Jellyfin and Emby, On Deck on Plex), under Continue watching.
- **Home hero.** Random library titles and programmes that are on now, rotating every 10 seconds. The title colour is chosen from the artwork for contrast. Press Up from the picks to focus it, Left and Right to browse, OK to open.
- **Today's top picks.** Live programmes ranked by favourites, the last channel you watched, how recently they started, length and description, de-duplicated by title. Then your next unfinished episode and the latest films.
- **Apps launcher.** An *Apps* menu (Android TV and Fire TV only) with your apps as squares in a carousel. The streaming apps it finds installed (BBC iPlayer, Netflix, Disney+, Prime Video, ITVX, Channel 4, Channel 5, NOW, Jellyfin and Plex) are added automatically. Everything else is added from *All Apps*: select an app there to add or remove it. Hold OK on an app in the carousel to remove it. Select an app to launch it.
- **Search.** A letter strip down the side; searches your movies and shows and your live channels.
- **Resume last channel.** Optionally start the last channel you watched in the preview window when the app opens.
- **Favourites.** Mark channels from the guide and get a favourites-only guide.
- **Fast on small hardware.** Tuned for a Fire TV Stick with under 2 GB of RAM: a 12 MB XMLTV guide parses in about two seconds, guides and libraries are cached, and poster prefetching is limited.
- **Runs in a browser too.** `npx expo start --web` gives you the whole app with the keyboard standing in for the remote, which makes development quick.
