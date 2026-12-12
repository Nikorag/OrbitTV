---
layout: default
title: Configuration
nav_order: 6
---

# Configuration
{: .no_toc }

Everything is under **Settings**.

| Section | Setting | Default | |
|---|---|---|---|
| Media server | Server type (Jellyfin, Emby or Plex), server address, username (or name), password (or Plex token) | Jellyfin | Sign in; shows connection status |
| IPTV playlist | Provider type (M3U or Xtream), then Xtream server / username / password, or Playlist URL (M3U) and Guide URL (XMLTV) | | Guide is optional but needed for the guide, artwork and recording |
| | TMDB API key | none | Optional; TVMaze is used without it |
| | Refresh playlist | Daily | Manual, Daily or Weekly: how often the channel list is downloaded again. The guide is renewed about once a day on Daily and Weekly, because only the next day and a half of it is kept in memory. Orbit checks at launch, every half hour while it is open and when it comes back to the foreground. If a download fails the previous channels and guide stay on screen and it tries again an hour later. **Refresh now** forces both |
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
