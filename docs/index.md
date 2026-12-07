---
layout: default
title: Home
nav_order: 1
permalink: /
---

# Orbit
{: .fs-9 }

A Sky Q-style home screen for Fire TV and Android TV that puts your Jellyfin, Emby or Plex library, your recordings and live IPTV in one remote-friendly app.
{: .fs-6 .fw-300 }

[Install Orbit]({{ site.baseurl }}/install/){: .btn .btn-primary .fs-5 .mb-4 .mb-md-0 .mr-2 }
[View on GitHub](https://github.com/Nikorag/OrbitTV){: .btn .fs-5 .mb-4 .mb-md-0 }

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
  <img src="{{ site.baseurl }}/assets/screenshot-home.jpg" alt="Home: a rotating hero banner above Today's top picks, which are live programmes ranked for what to watch now" width="860" />
</p>

<p align="center">
  <img src="{{ site.baseurl }}/assets/screenshot-guide.jpg" alt="TV guide: the side menu has become the channel filters, with the guide grid on the right" width="860" />
</p>

<p align="center">
  <img src="{{ site.baseurl }}/assets/screenshot-overlay.jpg" alt="Channel overlay over live TV, showing the channel, the programme and what is on next" width="860" />
</p>

<p align="center">
  <img src="{{ site.baseurl }}/assets/screenshot-record.jpg" alt="Programme options for a future programme: watch, record, record series, favourite" width="860" />
</p>

<p align="center">
  <img src="{{ site.baseurl }}/assets/screenshot-shows.jpg" alt="TV shows library grid" width="420" />
  <img src="{{ site.baseurl }}/assets/screenshot-detail.jpg" alt="Show detail page with season tabs and episodes" width="420" />
</p>

<p align="center">
  <img src="{{ site.baseurl }}/assets/screenshot-recordings.jpg" alt="Recordings, grouped by show, with a Scheduled tile" width="860" />
</p>

## Support

Orbit is free and built in spare time. If it is useful to you, you can [buy me a coffee on Ko-fi](https://ko-fi.com/nikorag). Never expected, always appreciated.

## Licence

[MIT](https://github.com/Nikorag/OrbitTV/blob/main/LICENSE)
