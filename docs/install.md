---
layout: default
title: Install
nav_order: 3
---

# Install
{: .no_toc }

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

## Build it yourself

```sh
git clone https://github.com/Nikorag/OrbitTV.git && cd OrbitTV
npm install
cd android
EXPO_TV=1 ./gradlew assembleRelease -PreactNativeArchitectures=armeabi-v7a,arm64-v8a
# APK: android/app/build/outputs/apk/release/app-release.apk
```
