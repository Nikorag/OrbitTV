---
layout: default
title: Vega OS port
nav_order: 14
permalink: /vega/
---

# Vega OS port (issue #87)

Status: **planning only.** Nothing here has been built or run on Vega; the Vega SDK was not available when this was written, so every Vega-side name below is an assumption to check against Amazon's Vega docs.

## Where the app stands today

Orbit is Expo + `react-native-tvos`, with `*.web.ts(x)` files as the only platform seam. The pieces that tie it to Expo / native modules:

| Concern | Today | Files |
|---|---|---|
| Entry / bootstrap | `registerRootComponent` from `expo` | `index.js` |
| Video (VOD + live) | `expo-video` (native), `hls.js` / `mpegts.js` (web) | `PlayerScreen.tsx`, `LiveVideoSlot`, `VodVideoSlot`, `WebVodVideo`, `liveStream.ts`, `vodSession.ts` |
| Key-value storage | `@react-native-async-storage/async-storage` | `lib/storage.ts` |
| File cache (EPG, channels) | `expo-file-system` (`File`, `Paths`) | `lib/storage.ts`, `lib/artwork.ts` |
| Gradients | `expo-linear-gradient` (15 call sites) | components |
| Fonts / status bar | `expo-font`, `expo-status-bar`, `@expo-google-fonts/figtree` | `App.tsx` |
| Remote keys | `useTVEventHandler` (`lib/tv.ts`, web stand-in in `tv.web.ts`) | `App.tsx`, screens |
| Android-only native code | hold-Back-to-quit in `MainActivity.kt`, launcher icons, manifest | `android/` |

Everything else (screens, Jellyfin/Plex/Emby clients, M3U/XMLTV parsing, focus handling) is plain TypeScript/React and should carry over.

## Suggested steps

1. **Confirm the Vega target.** Check the Vega SDK's supported React Native version, whether Expo modules run at all (assume not), how Metro selects platform files, and the packaging/manifest format. Install the SDK and get a hello-world running on the Vega simulator.
2. **Add seams before adding Vega.** Put each Expo-bound concern behind a small module with a per-platform file, as `tv.ts`/`tv.web.ts` already do:
   - `lib/kv.ts` (get/set/remove) over AsyncStorage, `lib/fileCache.ts` over `expo-file-system`;
   - `components/atoms/Gradient` over `expo-linear-gradient` (one place to swap);
   - a `VideoSurface` interface over `expo-video` used by `PlayerScreen` and the video slots;
   - an app entry that doesn't import `expo`.
   These are behaviour-neutral refactors for Android TV / web and can be merged ahead of the port, guarded by the existing tests.
3. **Vega implementations** of each seam using Vega's own packages (media playback, storage, input events).
4. **Remote keys:** map Vega's key events to the `TVEvent` shape in `tv.ts`; re-check the Fire TV gotchas in CONTRIBUTING.md (they may not apply).
5. **Build/CI:** a separate Vega build job, kept out of the existing Android/web pipelines until it is stable.

## Open questions

- Which Vega OS devices/versions to target first?
- Does Vega's media player support the live MPEG-TS/HLS streams and the transcode URLs the app uses today?
- Can the Vega build live in this repo, or does it need its own project directory sharing `src/`?
