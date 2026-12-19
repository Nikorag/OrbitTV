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
| Media server | Server type (Jellyfin, Emby, Plex, M3U VOD or Xtream VOD), server address (or playlist address), username (or name), password (or Plex token); an M3U playlist needs only its address | Jellyfin | Sign in; shows connection status |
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
| Home Assistant | Publish to Home Assistant | Off | Shows Orbit in Home Assistant as a device over MQTT. See [Home Assistant](#home-assistant) |
| | Broker address, port, username, password | port 1883 | Your MQTT broker (usually the Mosquitto add-on). Plain MQTT only, no TLS. Leave the username empty for an anonymous broker |
| | Device name | Orbit | What the device is called in Home Assistant. Give each TV its own |
| | Status | | Connected, or why it is not (wrong password, broker unreachable) |
| About | Version | | |

## Home Assistant

With **Publish to Home Assistant** on, Orbit connects to your MQTT broker and announces itself through Home Assistant's MQTT discovery, so it appears under **Settings > Devices & services > MQTT** with no YAML. It needs the MQTT integration and a broker, for example the Mosquitto add-on. It works on Fire TV and Android TV, not in the browser.

Home Assistant's MQTT integration cannot create a *media player* from discovery, so Orbit shows up as one device with:

| Entity | What it shows |
|---|---|
| **Playback** (sensor) | `idle`, `playing`, `paused` or `buffering` |
| **Now playing** (sensor) | The programme or film title, with attributes `kind` (`live` or `video`), `subtitle` (the episode, or the channel name), `channel` and `duration` (seconds, library video) |
| **Play**, **Pause**, **Stop** (buttons) | Control what is playing |

What the buttons do:

- **Library video:** Play resumes it. Pause and Stop both pause it, where it is, so its resume point is kept.
- **Live TV:** it cannot be paused, so Pause and Stop both stop the channel (and leave the full-screen player). Play tunes the last channel again in the preview window, unless that would take a stream from a recording in progress (see Recording guard).

The device goes *unavailable* in Home Assistant when Orbit is closed or the TV loses power (the broker publishes the offline message), and comes back when Orbit connects again. Turning the setting off leaves the device in Home Assistant, unavailable; delete it from the MQTT integration if you no longer want it. Commands are plain text on `orbit/<id>/command` (`play`, `pause`, `stop`), so automations can publish them directly.

## IPTV sources, muxing and IPTV-org

Orbit can use any number of IPTV sources at once. Each source has its own settings, cache and refresh, and every enabled source feeds **one** channel lineup.

- **Sources.** Settings, IPTV sources. Add M3U playlists, Xtream providers and IPTV-org playlists, rename them, switch them on and off (an off source keeps its settings but contributes no channels), refresh them one at a time and remove them. The list order is the **priority**: use *Move up* and *Move down* on a source's page.
- **One channel, several streams.** A channel found on more than one source appears once. Entries are treated as the same channel when they share a `tvg-id` (the IPTV-org `@SD`/`@HD` suffix is ignored) or, with no `tvg-id`, have the same name once quality tags such as `HD`, `1080p` or `[Geo-blocked]` are ignored. Orbit prefers to keep channels apart when unsure: `BBC One` and `BBC One Wales`, `ITV1` and `ITV1 +1`, `UK: CNN` and `US: CNN`, and entries with different `tvg-country` or `tvg-language` are never merged. Logos are not used to match.
- **Fallback.** A merged channel plays from the highest priority source. If that stream fails it is retried once and then the next source's stream is tried automatically, with a "Switched to ..." notice. **Hold OK** on a channel in the player to pick a stream yourself (your choice is remembered per channel). A stream that failed recently is tried last next time, and comes back into use by itself.
- **Guide.** Each source's guide is kept separately and merged per channel by `tvg-id` and then name: the highest priority guide that knows the channel wins, and lower priority guides only fill gaps, so a channel never shows overlapping or duplicate programmes.
- **IPTV-org.** *Browse IPTV-org playlists* lists the playlists published by [iptv-org/iptv](https://github.com/iptv-org/iptv): countries, regions, languages, categories and states or provinces. The list is read from the repository's own [PLAYLISTS.md](https://github.com/iptv-org/iptv/blob/master/PLAYLISTS.md) (so it follows upstream), saved for a week and reused offline. Pick as many as you like: each becomes its own source and downloads only that small playlist. IPTV-org streams are community-maintained and often go offline; a playlist that upstream has dropped shows an error you can clear by removing it.
- **Upgrading.** Your existing playlist or Xtream login becomes the first source automatically, with its guide, cache, favourites and every other setting untouched.
