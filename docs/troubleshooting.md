---
layout: default
title: Troubleshooting
nav_order: 9
---

# Troubleshooting
{: .no_toc }

| Symptom | Try |
|---|---|
| Live channel won't play | On a TV, Orbit retries a failed or dropped stream three times (after 1, 3 and 6 seconds) before showing an error (the browser build does not retry yet). If it still fails, check the stream URL plays in VLC; some providers limit simultaneous connections |
| Guide is empty or out of date | Add the XMLTV URL in Settings and press **Refresh now** (the status line under it says why a download failed; downloads give up after ten minutes); channel `tvg-id`s must match the guide's channel ids (names are used as a fallback) |
| "Jellyfin doesn't have a channel called..." when recording | Set up Live TV in Jellyfin or Emby with the same playlist and guide so names match |
| Tile or icon looks wrong on Fire TV | Uninstall and reinstall the APK, then restart the stick |
| Remote does nothing during video | Update to the latest release; older builds had no focus target on the player |
| Need logs | `adb logcat -s ReactNativeJS` |
