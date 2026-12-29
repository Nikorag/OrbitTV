---
layout: default
title: First run
nav_order: 4
---

# First run
{: .no_toc }

Open **Settings** at the bottom of the menu.

1. **Media server:** choose **Jellyfin**, **Emby** or **Plex** on the *Media server* row (Jellyfin is the default).
   - *Jellyfin / Emby:* enter the server address (for example `http://192.168.1.10:8096`), your username, then **Password**. Only the access token is stored, never the password.
   - *Plex:* enter the server address (for example `http://192.168.1.10:32400`), optionally a name, then your **Plex token** (your `X-Plex-Token`: in Plex Web open any item, then ⋯, *Get Info*, *View XML*, and copy `X-Plex-Token` from the address). The token is stored on the device. Plex gives you the library only: no recording or Live TV scheduling.
2. **IPTV playlist:** for an Xtream Codes provider enter the server, username and password (Orbit builds the playlist and guide URLs); otherwise enter the M3U URL and, if you have one, the XMLTV guide URL. Orbit downloads and caches both; choose how often to refresh.
3. Optional: a free **TMDB API key** for better programme artwork.

**Tip:** typing addresses, logins and keys with a remote is slow. On the first row of *Media server* (or *IPTV sources*, or *Coming soon*) choose **Set up from your phone**, scan the QR code with your phone's camera (same home network as the TV) and fill the form in there, passwords included. The TV serves that page itself, so nothing goes through an outside server. The code works for one save and for ten minutes; choose *New code* to change something else. Don't share a picture of the code: it is what keeps the form private. (The row appears in the Android TV / Fire TV app and in Volcano OS, not in an ordinary browser tab.)

Then go to **Home**. Text entry uses the TV's on-screen keyboard.
