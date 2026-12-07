# OrbitTV: Next Steps for the Vega port

Written during the plan phase. The shared format template (`templates/nextsteps_format_template.md`) was not available from the Builder Tools server, so this file uses the section names the workflow lists. Later phases append build errors, validation results and test notes.

## ⚠️ Manual Steps

- [ ] **Fonts.** Figtree (300/400/500/600) loaded through `expo-font` / `@expo-google-fonts/figtree`, which Vega's RN 0.83 stack does not offer. The Vega app starts in system fonts. Decide how to ship Figtree on Vega (no KB guidance was found for RN 0.83).
- [ ] **Parental Controls.** The app plays video. Consider Vega Parental Controls for content restriction compliance: see `vega_parental_controls_api.md` and `vega_media_content_metadata_api.md` (content rating builder).
- [ ] **App icon.** Vega needs a 512x512 PNG in `assets/image/`. The source icon `assets/icon.png` is 1024x1024; resize that file (do not redraw it).

### App Submission
- [ ] Register for an Amazon Developer account (if you don't have one)
  - 📄 https://developer.amazon.com/
- [ ] Submit your Vega app to the Amazon Appstore: Upload VPKG → Target devices → Add Appstore details → Review and submit
  - 📄 https://developer.amazon.com/docs/app-submission/submitting-apps-to-amazon-appstore.html
- [ ] If targeting both FOS and Vega: Submit both binaries under the same app listing (same package name required). This preserves shared metadata, IAP items, and customer purchases
  - 📄 https://developer.amazon.com/docs/app-submission/submitting-apps-to-amazon-appstore.html#target-vega-fire-os

## 🔧 Code Gaps — Needs Manual Review

| Area | Source | What does not carry over | Confidence |
|---|---|---|---|
| Video playback | `src/lib/liveStream.ts`, `src/lib/vodSession.ts`, `src/screens/PlayerScreen.tsx`, `LiveVideoSlot`, `VodVideoSlot` | `expo-video` has no Vega equivalent. The plan rewrites playback on `@amazon-devices/react-native-w3cmedia` (`VideoPlayer`, `KeplerVideoSurfaceView`), but HLS (live and Jellyfin transcodes) needs a JS MSE player (Hls.js with Amazon patches); raw MPEG-TS IPTV streams are unverified; the shared-player "parking" behaviour and `player.replace(null)` have no direct equivalent | low |
| Live MPEG-TS | `mpegts.js` (web-only file `liveStream.web.ts`) | Not a listed Vega player | low |
| `native:OrbitLauncher` — installed-app launcher | `NativeModules.OrbitLauncher` (`src/lib/launcher.ts:8`, `LauncherModule.kt`) | No Vega API found to list installed apps, read icons, or launch by package. The Apps screen shows nothing on Vega | low |
| Fonts | `src/App.tsx:3`, `src/App.tsx:49` | See Manual Steps | low |
| Cleartext HTTP | `android:usesCleartextTraffic="true"` (LAN Jellyfin/Plex/Emby, IPTV over http) | Solved: `[network-traffic-policy.cleartext] allowed-domains = ["*"]` in manifest.toml | done |
| File cache | `src/lib/storage.ts` | `expo-file-system` `File`/`Paths` replaced with `KeplerFileSystem` at `/data/orbit-live.json`; `writeStringToFile` create/overwrite behaviour is assumed, verify on device | medium |
| Back and exit | `src/App.tsx` (`BackHandler`, `exitApp`) | Android's hold-Back-to-quit lives in `MainActivity.kt` with no JS equivalent; re-check Back behaviour on device | medium |
| Vibration permission | `AndroidManifest.xml` | `VIBRATE` has no Vega equivalent and is unused in the app's own code; not carried over | medium |

<!-- verifier_unresolved:begin -->
| # | Integration / Pattern | Confidence | What's Missing | Suggested Approach |
|---|---|---|---|---|
| V1 | `file:src/lib/launcher.ts` verifier_unresolved | low | src/lib/launcher.ts still holds a Platform.OS check for 'android'; port it to Vega | migrate it or record it as a documented gap |
| V2 | `l1.manifest:icon` verifier_unresolved | low | manifest.toml has no a [package] icon | migrate it or record it as a documented gap |
| V3 | `native:OrbitLauncher` verifier_unresolved | low | in scope but not built: still reached through NativeModules in src/lib/launcher.ts; replace it with a Vega package or a Turbo Module; its documented gap is not accepted: no row for `native:OrbitLauncher` in the NextSteps.md 🔧 Code Gaps table; migrate it or record it as a documented gap | migrate it or record it as a documented gap |
<!-- verifier_unresolved:end -->

## 🏗️ Build & Deployment Issues

- Release build (`npx react-native build-vega --build-type Release`) succeeds and installs on the VVD; the app launches and stays running (no new crash after the fix). First launch crashed with `__fbBatchedBridgeConfig is not set` because `launcher.ts` touched `NativeModules` at load; fixed by stubbing the launcher. Not yet visually verified (no screenshots taken).
- Debug builds need Metro on port 8081, which the VVD's `gvproxy` occupies on this machine; use Release or pick another port.
- The VVD stopped by itself once during the session; restart with `vega virtual-device start`.

- EXECUTE verifier (advisory) still lists `native:OrbitLauncher` as unresolved because `src/lib/launcher.ts` references `NativeModules.OrbitLauncher`; it is a documented gap (module is absent on Vega, Apps screen hidden). The 18 dependency units could not be auto-checked (no add/remove action in the guide), so they are not marked built.

- SplashScreen uses a default black image. Replace `assets/raw/SplashScreenImages.zip` with your branded splash screen (see `vega_splash_screen_manager.md` for format).
- `npx tsc --noEmit` reports ~59 errors, mostly from web-only code (`src/phone/*`, `WebVodVideo`) and missing DOM typings, plus readonly gradient colour tuples; Metro/Babel does not type-check, so the build is unaffected, but they need cleaning up.
- `src/lib/xtream.ts` uses `new URL(...)`; Vega's JS runtime may lack full `URL` support. Verify on device.

_None recorded yet. Phase 4 appends build errors here._

## ⚡ Performance

_Phase 6 (optional) appends baselines here._

## ✅ Testing Checklist

- [ ] App launches on the Vega Virtual Device and on a physical Fire TV; first frame under 1.5 s
- [ ] D-pad focus reaches every screen (Home, Guide, Library, Search, Recordings, Sources, Detail) and Back behaves as on Android TV
- [ ] On-screen keyboard appears in the edit dialogs (`com.amazon.inputmethod.service`)
- [ ] Jellyfin direct-play and transcoded (HLS) video play, seek, and resume; Back parks and resumes a video
- [ ] Live TV channels play from an M3U playlist (HLS and raw TS) and from Xtream; retry after a dropped stream works
- [ ] Guide data and the playlist cache survive an app restart (`/data/orbit-live.json`)
- [ ] Plain-http LAN servers connect (cleartext)
- [ ] Gradients, SVG icons and posters render as on Android TV

## Findings from device testing
- Jellyfin 12.4.0 rejects `api_key=` (401); use `ApiKey=` (or the MediaBrowser Authorization header). The original Orbit app still uses `api_key=`.
- HLS on Vega needs the Amazon-patched hls.js with a fetch loader. Vega's `clearTimeout`/`clearInterval` throw on unset handles, so `vegaVideo.tsx` patches them.
- Remote: Vega `useTVEventHandler` fires key-down and key-up for every press (`eventKeyAction` 0/1) and names media keys `play`, `skip_forward`, `skip_backward`. `PlayerScreen.tsx` ignores key-up and maps those names.
- `vega device install-app -p` updates in place and keeps app data; `vega run-app` uninstalls first, which wipes saved sources.
- Raw MPEG-TS (`.ts`) live streams have no player yet (mpegts.js not wired).
