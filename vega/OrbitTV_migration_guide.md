# OrbitTV — FOS RN to VegaScript Migration Guide

## App Summary
- **Source**: /Users/Jamie.Bartlett/projects/personal/orbit/app
- **Unit list**: analysis/.verify/source-units/
- App name: OrbitTV
- Package: com.orbit.tv
- RN version (FOS): 0.88 (dependencies, react-native-tvos)
- Files needing a rewrite: 21
- Native units: 1
- Dependencies with Vega equivalent: 6
- Dependencies needing manual work: 2
- Integrations detected: none

## Template Variables
- `{{packageId}}`: com.orbit.tv
- `{{componentId}}`: com.orbit.tv.main
- `{{name}}`: com.orbit.tv
- `{{nameLowerCase}}`: com.orbit.tv

## Integration Detection

Detection ran every FOS Detection Signals table from the 7 integration overviews (IAP, Quick Subscribe, Media Controls, Live TV, Content Personalization, Content Launcher, APS) against: the `file.json` unit list, `android/app/src/` (Java/Kotlin and `AndroidManifest.xml`), `android/app/build.gradle`, `android/app/libs/` (absent), `package.json`, `app.json` plugins, and `src/` + `index.js` (JS-side bridge calls: `NativeModules.IAP*`/`MediaSession*`/`LauncherBridge`/`APS*`, `DeviceEventEmitter`, `Linking` deep-link handlers).

- **Detected integrations**: none
- **Evidence**: no match for any signal. `AndroidManifest.xml` declares only `INTERNET` and `VIBRATE` permissions (plus two removed storage permissions): no voice-control permission, no `BIND_TV_INPUT` service, no Comrade/Content Launcher receiver, no IAP `ResponseReceiver`. No Amazon SDK dependency in `package.json` or `build.gradle`, no `libs/` folder.
- **Prerequisite integrations to add**: none
- **Branching**: none

`{detected_integrations}` is empty. No integration packages, manifest entries or headless services are added by Step 7.

## Dependency Analysis

FOS RN variant: **A (Expo-based)**. `package.json` has `expo` and `app.json` lists `@react-native-tvos/config-tv` in `expo.plugins`; `react-native` is aliased to `react-native-tvos@0.88.1-0` (RN line 0.88). Target on Vega: RN 0.83 with `@amazon-devices/react-native-kepler`. Source of Vega package names: `vega_supported_libraries_and_services.md` (RN 0.83 Expo allow list applied). Versions are NOT pinned here; Phase 3 resolves them with `vega project install` and `vega project install --fix`.

### Runtime dependencies

**unit_id**: dependency:react-native
- Action: `replace_import` / `remove_dependency` (template-provided). Replace the `react-native-tvos` alias with the Vega runtime `@amazon-devices/react-native-kepler`, which the scaffold already contains. Import specifier `react-native` stays `react-native`. Confidence: high.

**unit_id**: dependency:react
- Action: copy as-is (the scaffold provides React; do not bundle it). Confidence: high.

**unit_id**: dependency:react-dom
- Action: `remove_dependency`. Web-only renderer; Vega has no DOM. Used only by the web build. Confidence: high.

**unit_id**: dependency:react-native-web
- Action: `remove_dependency`. Web-only; not part of the Vega app. Confidence: high.

**unit_id**: dependency:expo
- Action: `remove_dependency`. Vega does not use Expo; the Vega CLI and `@amazon-devices/react-native-kepler` replace the toolchain. Entry `registerRootComponent` from `expo` in `index.js` is handled in the Root Component section. Confidence: high.

**unit_id**: dependency:@react-native-tvos/config-tv
- Action: `remove_dependency`. Expo config plugin for Android TV; see Android Project Units (plugin). Confidence: high.

**unit_id**: dependency:expo-build-properties
- Action: `remove_dependency`. Expo config plugin (`usesCleartextTraffic`); see Android Project Units (plugin) for the cleartext-traffic note. Confidence: high.

**unit_id**: dependency:expo-status-bar
- Action: `remove_dependency`. No import of `expo-status-bar` exists in `src/` or `index.js` (the app uses `StatusBar` from `react-native`). Confidence: high.

**unit_id**: dependency:@react-native-async-storage/async-storage
- Action: `replace_import` + `add_dependency`: `@amazon-devices/react-native-async-storage__async-storage` (fully supported). Confidence: high.

**unit_id**: dependency:expo-file-system
- Action: `remove_dependency` + `add_dependency`: `@amazon-devices/kepler-file-system` (`KeplerFileSystem`), per `vega_file_system_api.md`. The app uses the object API (`new File(Paths.cache, ...)`, `exists`, `create`, `text`, `write`) in `src/lib/storage.ts`; the Vega KB maps file access to `KeplerFileSystem` (string read/write, no `exists`/`create`), so this is an API rewrite handled in the `src/lib/storage.ts` section, not an import swap. Confidence: medium.

**unit_id**: dependency:expo-linear-gradient
- Action: `replace_import` + `add_dependency`: `@amazon-devices/expo-linear-gradient` (on the RN 0.83 Expo allow list, fully supported). Confidence: high.

**unit_id**: dependency:react-native-svg
- Action: `replace_import` + `add_dependency`: `@amazon-devices/react-native-svg` (partial support: additional props come in later releases). Confidence: medium.

**unit_id**: dependency:expo-video
- Action: `remove_dependency` + `add_dependency`: `@amazon-devices/react-native-w3cmedia` (`VideoPlayer`, `KeplerVideoSurfaceView`). `expo-video` is not on the RN 0.83 Expo allow list and has native code. This is a full rewrite to the W3C media API, not an import swap (per `port_tv_app_to_vega_media_playback_mapping.md`): each file that uses `expo-video` gets its own section in Source Analysis. Media service entries are added to `manifest.toml` (Target File Modifications). Confidence: medium (the KB maps `react-native-video`, not `expo-video`; the target API is the same).

**unit_id**: dependency:expo-font
- Action: `remove_dependency` + `manual_review`. `expo-font` is available on RN 0.72 only, not on the RN 0.83 allow list.
- **Gap**: no_vega_equivalent — font loading with `useFonts` in `src/App.tsx:49`. The app renders in system fonts until a Vega font setup is chosen. Confidence: low (no KB coverage for RN 0.83 custom fonts).

**unit_id**: dependency:@expo-google-fonts/figtree
- Action: `remove_dependency` + `manual_review`. The package only supplies Figtree font files to `expo-font`'s `useFonts`; with `expo-font` unavailable on RN 0.83 it cannot load.
- **Gap**: no_vega_equivalent — Figtree weights (300, 400, 500, 600) loaded via `useFonts` in `src/App.tsx:3`. Confidence: low.

**unit_id**: dependency:fflate
- Action: copy as-is (pure JS, no native code). Confidence: high.

**unit_id**: dependency:hls.js
- Action: copy as-is (pure JS). Hls.js is a supported Vega MSE player ("patches by Amazon"); the Amazon-patched build and the `VideoPlayer` MSE wiring are covered in the `expo-video` playback sections. Confidence: medium.

**unit_id**: dependency:mpegts.js
- Action: copy as-is (pure JS, no native code); it is a web MSE player used for live MPEG-TS streams (`src/lib/liveStream.web.ts` is a web-only file). Not listed in the Vega supported players, so live MPEG-TS playback on Vega is unverified. Confidence: low.

### devDependencies
Copied as-is unless Android/Expo/web-specific. Dropped: `babel-preset-expo` (Expo tooling), and the web/Storybook tooling (`vite`, `storybook`, `@storybook/*`, `playwright-core`, `pixelmatch`, `pngjs`, `jest-environment-jsdom`, `@testing-library/*`, `@typescript/native`). The Vega template supplies Jest and TypeScript. No unit_id (devDependencies).

### Import Replacements
- `@react-native-async-storage/async-storage` → `@amazon-devices/react-native-async-storage__async-storage`
- `expo-linear-gradient` → `@amazon-devices/expo-linear-gradient`
- `react-native-svg` → `@amazon-devices/react-native-svg`

## Manifest Analysis

Sources: `android/app/src/main/AndroidManifest.xml`, `android/app/build.gradle` (`versionCode`/`versionName` defaults), `app.json`. KB: `port_tv_app_to_vega_app_manifest_mapping.md`, `port_tv_app_to_vega_app_versioning_mapping.md`. No `whisperplay.xml` (no DIAL). `component.json` lists no components (the only activity is the launcher `MainActivity`). No integration-specific manifest signals (`{detected_integrations}` is empty).

| FOS manifest entry | Vega `manifest.toml` | Action | Confidence |
|---|---|---|---|
| `applicationId` / namespace `com.orbit.tv` | `[package] id = "com.orbit.tv"` | `replace_api_call` | high |
| `android:label="@string/app_name"` (app name "Orbit TV", from `app.json` `expo.name`) | `[package] title = "Orbit TV"` | `replace_api_call` | high |
| `android:icon` (`@drawable/tv_icon`), app icon asset `assets/icon.png` (1024x1024) | `[package] icon = "@image/..."`: Vega needs a 512x512 PNG in `assets/image/`. The source icon is 1024x1024, so EXECUTE must use the real source icon resized to 512x512 (no new artwork), or record a gap | `replace_api_call` | medium |
| `android:banner="@drawable/tv_banner"` | none (Vega has no home-screen banner) | N/A | high |
| `MainActivity` with `MAIN` + `LEANBACK_LAUNCHER`, `launchMode="singleTask"` | `[[components.interactive]]`: `id = "com.orbit.tv.main"`, `launch-type = "singleton"`, `categories = ["com.amazon.category.main"]`; `runtime-module` comes from the scaffold | `replace_api_call` | high |
| `uses-permission INTERNET` | `[[needs.service]]` `id = "com.amazon.networking"` (the app cannot work offline: Jellyfin/Plex/Emby and IPTV playlists) | `replace_api_call` | high |
| `uses-permission VIBRATE` | no equivalent found. No `Vibration` or `VIBRATE` use in `src/` or the app's own Java/Kotlin code, so it only comes from libraries. Not carried over | `remove_code` | medium |
| `READ_EXTERNAL_STORAGE` / `WRITE_EXTERNAL_STORAGE` with `tools:node="remove"` | none (already removed on FOS) | N/A | high |
| `uses-feature` touchscreen, faketouch, leanback (all `required=false`) | none (Vega has no hardware feature declarations) | N/A | high |
| `queries` intents for `LEANBACK_LAUNCHER`, `LAUNCHER` and https `VIEW` (lets the Apps screen list and launch installed apps) | no manifest equivalent known. Tied to the `OrbitLauncher` native module (see Native Module Analysis) | `manual_review` | low |
| `android:usesCleartextTraffic="true"` (plain-http LAN servers) | no KB coverage for a cleartext-traffic setting on Vega | `manual_review` | low |
| `meta-data expo.modules.updates.*` | none (Expo Updates is removed with Expo) | `remove_code` | high |
| TV text input: `TextInput` in `src/components/organisms/EditModal/EditModal.tsx` (found in source, not in the Android manifest) | `[[wants.service]]` `id = "com.amazon.inputmethod.service"` | `add_to_manifest` | high |
| Deep links (`intent-filter` with `VIEW` + `<data>`) | none present, nothing to map | N/A | high |

### Versioning
- `versionName` 1.3.1 → build flag `--build-version 1.3.1`
- `versionCode` 10301 → build flag `--build-number 10301` (existing codes are valid)
- Build command: Vega CLI `vega build` replaces `./gradlew assembleRelease` (output is a VPKG, not an APK)

## Android Project Units

No `patch:` units and no `gradle_sdk:` units exist (`patch.json` and `gradle_sdk.json` are empty). Two Expo config plugins in `app.json`:

**unit_id**: plugin:@react-native-tvos/config-tv
- Configures Android TV (leanback launcher intent, TV banner `./assets/banner.png`, TV icon `./assets/tv-icon.png`). Vega needs none of this: the launcher component and icon are declared in `manifest.toml` (see Manifest Analysis; Vega has no banner).
- Action: `remove_dependency`. Confidence: high.

**unit_id**: plugin:expo-build-properties
- Sets `android.usesCleartextTraffic = true`. Vega has no documented equivalent (see Manifest Analysis, cleartext row).
- Action: `remove_dependency` + `manual_review` (cleartext HTTP to LAN servers must be checked on device). Confidence: low.

## Root Component

### Entry (`index.js`)
- **File**: entry `index.js`. Root component `src/App.tsx` (default export `App`). `file.json` does not list either; EXECUTE ports them into the template's `index.js` and `src/App.tsx`. `src/App.tsx` is not a registered component under another name, so it has no `dest`.
- **Entry setup** (all in `index.js`, besides the register call):
  - `import './src/lib/webRemote';`: a no-op on native (`src/lib/webRemote.ts` is `export {}`; the keyboard mapping lives in `webRemote.web.ts`, web only). Keep the import, copied file `src/lib/webRemote.ts`.
  - `import { installProxy } from './src/lib/proxy'; installProxy();`: does nothing unless the page is served over `https:` (web only). Keep as is; copied file `src/lib/proxy.ts`.
- **Changes**:
  - `replace_import` / `replace_api_call`: `import { registerRootComponent } from 'expo'; registerRootComponent(App);` becomes the template's `AppRegistry.registerComponent` registration for the interactive component, with the Vega component name from the scaffold. Confidence: high (`dependency:expo` removed).
  - Keep the `webRemote` and `proxy` imports unchanged. Confidence: high.

### Root component (`src/App.tsx`)
- **Providers** (outermost first): `AppProvider` (from `src/state/AppState.tsx`, no props) wraps `Shell`. No other providers; `ContentFocusContext.Provider` (value `contentFocus` ref) is rendered inside `Shell`.
- **Navigation**: no navigation library. `Shell` keeps its own stack: `type Route = detail {id} | soon {item} | player {source}`, held in `useState<Route[]>`, with `push`/`pop` callbacks. The sidebar `menu` state (`MenuKey`: home, guide, library, search, apps, recordings, sources and others) chooses the screen under the stack; the initial route is `menu = 'home'` with an empty stack. Phone layout: `useIsPhone()` returns `<PhoneApp />` instead (web narrow window; `useIsPhone` copied unchanged).
- **Imports** (first-party → `file.json` `dest`, each the same as its source path): `./components/atoms/Backdrop/Backdrop`, `./components/organisms/Sidebar/Sidebar`, `./state/AppState`, `./screens/HomeScreen`, `GuideScreen`, `LibraryScreen`, `DetailScreen`, `PlayerScreen`, `SourcesScreen`, `SearchScreen`, `AppsScreen`, `ComingSoonScreen`, `RecordingsScreen`, `./phone/PhoneApp`, `./phone/useIsPhone`, `./lib/arr`, `./components/molecules/GuideNav/GuideNav`, `./lib/storage`, `./lib/library`, `./lib/liveStream`, `./hooks/useRecordingGuard`, `./hooks/useRecordingNotice`, `./lib/recordingGuard`, `./lib/vodSession`, `./lib/dbg`, `./data`, `./lib/m3u`, `./lib/jellyfin`, `./theme`, `./lib/contentFocus`. Each keeps its `src/...` `dest`.
- **Changes**:
  - `remove_dependency` usage: line 3 `import { useFonts, Figtree_300Light, ... } from '@expo-google-fonts/figtree'` and line 49 `const [loaded] = useFonts({...})`. Remove both and treat `loaded` as `true` (line 214: `if (!loaded || !app.ready)` becomes `if (!app.ready)`). Gap recorded under `dependency:expo-font` and `dependency:@expo-google-fonts/figtree`. Text then renders in the system font. Confidence: medium.
  - `replace_import`: line 33 `import { LinearGradient } from 'expo-linear-gradient'` → `'@amazon-devices/expo-linear-gradient'` (covered by Import Replacements). Confidence: high.
  - `parameter_change`: line 238 `Platform.OS === 'web' ? 'clip' : 'hidden'` stays valid (on Vega `Platform.OS` is `'kepler'`, so it takes the `'hidden'` branch). No change. Confidence: high.
  - Keep as is: `BackHandler.addEventListener('hardwareBackPress', ...)` (line 73) and `BackHandler.exitApp()` (line 166), `AppState` (line 184), `StatusBar hidden` (line 259) from `react-native`. Back handling and exit behavior must be re-checked on device (the Android build has a hold-Back-to-quit change in `MainActivity.kt` with no JS equivalent). Confidence: medium.

## Source Analysis

**unit_id**: file:src/components/atoms/Art/Art.tsx
- Pattern: line 3 `import { LinearGradient } from 'expo-linear-gradient'` (`expo_import`).
- Action: `replace_import`. Old: `'expo-linear-gradient'`. New: `'@amazon-devices/expo-linear-gradient'` (package added in Dependency Analysis; same `LinearGradient` component, `colors`/`start`/`end`/`locations`/`style` props unchanged). Confidence: high.

**unit_id**: file:src/components/atoms/Glass/Glass.tsx
- Pattern: line 3 `import { LinearGradient } from 'expo-linear-gradient'` (`expo_import`).
- Action: `replace_import`. Old: `'expo-linear-gradient'`. New: `'@amazon-devices/expo-linear-gradient'` (package added in Dependency Analysis; same `LinearGradient` component, `colors`/`start`/`end`/`locations`/`style` props unchanged). Confidence: high.
- Keep as is: line 6, `Platform.OS === 'web' ? {backdropFilter...} : null`. `Platform.OS` is `'kepler'` on Vega, so the non-web branch is taken, as on Android TV. Confidence: high.
- Keep as is: line 12, `Platform.OS === 'web' ? 'rgba(20,28,48,0.03)' : 'rgba(10,14,28,0.3)'`. `Platform.OS` is `'kepler'` on Vega, so the non-web branch is taken, as on Android TV. Confidence: high.

**unit_id**: file:src/components/atoms/Glow/Glow.tsx
- Pattern: line 3 `import { LinearGradient } from 'expo-linear-gradient'` (`expo_import`).
- Action: `replace_import`. Old: `'expo-linear-gradient'`. New: `'@amazon-devices/expo-linear-gradient'` (package added in Dependency Analysis; same `LinearGradient` component, `colors`/`start`/`end`/`locations`/`style` props unchanged). Confidence: high.

**unit_id**: file:src/components/molecules/Tile/Tile.tsx
- Pattern: line 3 `import { LinearGradient } from 'expo-linear-gradient'` (`expo_import`).
- Action: `replace_import`. Old: `'expo-linear-gradient'`. New: `'@amazon-devices/expo-linear-gradient'` (package added in Dependency Analysis; same `LinearGradient` component, `colors`/`start`/`end`/`locations`/`style` props unchanged). Confidence: high.

**unit_id**: file:src/components/organisms/HeroBanner/HeroBanner.tsx
- Pattern: line 3 `import { LinearGradient } from 'expo-linear-gradient'` (`expo_import`).
- Action: `replace_import`. Old: `'expo-linear-gradient'`. New: `'@amazon-devices/expo-linear-gradient'` (package added in Dependency Analysis; same `LinearGradient` component, `colors`/`start`/`end`/`locations`/`style` props unchanged). Confidence: high.

**unit_id**: file:src/components/organisms/Sidebar/Sidebar.tsx
- Pattern: line 3 `import { LinearGradient } from 'expo-linear-gradient'` (`expo_import`).
- Action: `replace_import`. Old: `'expo-linear-gradient'`. New: `'@amazon-devices/expo-linear-gradient'` (package added in Dependency Analysis; same `LinearGradient` component, `colors`/`start`/`end`/`locations`/`style` props unchanged). Confidence: high.

**unit_id**: file:src/phone/ComingSoon.tsx
- Pattern: line 3 `import { LinearGradient } from 'expo-linear-gradient'` (`expo_import`).
- Action: `replace_import`. Old: `'expo-linear-gradient'`. New: `'@amazon-devices/expo-linear-gradient'` (package added in Dependency Analysis; same `LinearGradient` component, `colors`/`start`/`end`/`locations`/`style` props unchanged). Confidence: high.

**unit_id**: file:src/phone/Detail.tsx
- Pattern: line 3 `import { LinearGradient } from 'expo-linear-gradient'` (`expo_import`).
- Action: `replace_import`. Old: `'expo-linear-gradient'`. New: `'@amazon-devices/expo-linear-gradient'` (package added in Dependency Analysis; same `LinearGradient` component, `colors`/`start`/`end`/`locations`/`style` props unchanged). Confidence: high.

**unit_id**: file:src/phone/Home.tsx
- Pattern: line 3 `import { LinearGradient } from 'expo-linear-gradient'` (`expo_import`).
- Action: `replace_import`. Old: `'expo-linear-gradient'`. New: `'@amazon-devices/expo-linear-gradient'` (package added in Dependency Analysis; same `LinearGradient` component, `colors`/`start`/`end`/`locations`/`style` props unchanged). Confidence: high.

**unit_id**: file:src/phone/PhoneApp.tsx
- Pattern: line 3 `import { LinearGradient } from 'expo-linear-gradient'` (`expo_import`).
- Action: `replace_import`. Old: `'expo-linear-gradient'`. New: `'@amazon-devices/expo-linear-gradient'` (package added in Dependency Analysis; same `LinearGradient` component, `colors`/`start`/`end`/`locations`/`style` props unchanged). Confidence: high.

**unit_id**: file:src/screens/ComingSoonScreen.tsx
- Pattern: line 3 `import { LinearGradient } from 'expo-linear-gradient'` (`expo_import`).
- Action: `replace_import`. Old: `'expo-linear-gradient'`. New: `'@amazon-devices/expo-linear-gradient'` (package added in Dependency Analysis; same `LinearGradient` component, `colors`/`start`/`end`/`locations`/`style` props unchanged). Confidence: high.

**unit_id**: file:src/screens/DetailScreen.tsx
- Pattern: line 3 `import { LinearGradient } from 'expo-linear-gradient'` (`expo_import`).
- Action: `replace_import`. Old: `'expo-linear-gradient'`. New: `'@amazon-devices/expo-linear-gradient'` (package added in Dependency Analysis; same `LinearGradient` component, `colors`/`start`/`end`/`locations`/`style` props unchanged). Confidence: high.
- Keep as is: line 39, `const native = Platform.OS !== 'web'`. `Platform.OS` is `'kepler'` on Vega, so the non-web branch is taken, as on Android TV. Confidence: high.
- Keep as is: line 94, `useTVEventHandler` imported from the app's own `../lib/tv`. `src/lib/tv.ts` re-exports `useTVEventHandler` from `react-native`, which is also where Vega provides it; the web stand-in is `tv.web.ts` (web only). Confidence: high.

**unit_id**: file:src/screens/HomeScreen.tsx
- Pattern: line 3 `import { LinearGradient } from 'expo-linear-gradient'` (`expo_import`).
- Action: `replace_import`. Old: `'expo-linear-gradient'`. New: `'@amazon-devices/expo-linear-gradient'` (package added in Dependency Analysis; same `LinearGradient` component, `colors`/`start`/`end`/`locations`/`style` props unchanged). Confidence: high.
- Keep as is: line 47, `const nativePage = Platform.OS !== 'web'`. `Platform.OS` is `'kepler'` on Vega, so the non-web branch is taken, as on Android TV. Confidence: high.
- Keep as is: line 232, `useTVEventHandler` imported from the app's own `../lib/tv`. `src/lib/tv.ts` re-exports `useTVEventHandler` from `react-native`, which is also where Vega provides it; the web stand-in is `tv.web.ts` (web only). Confidence: high.

**unit_id**: file:src/screens/RecordingPages.tsx
- Pattern: line 3 `import { LinearGradient } from 'expo-linear-gradient'` (`expo_import`).
- Action: `replace_import`. Old: `'expo-linear-gradient'`. New: `'@amazon-devices/expo-linear-gradient'` (package added in Dependency Analysis; same `LinearGradient` component, `colors`/`start`/`end`/`locations`/`style` props unchanged). Confidence: high.
- Keep as is: line 111, `Platform.OS !== 'web'` (also lines 112 and 134). `Platform.OS` is `'kepler'` on Vega, so the non-web branch is taken, as on Android TV. Confidence: high.

**unit_id**: file:src/lib/storage.ts
- Patterns: line 1 AsyncStorage default import; line 2 `import { File, Paths } from 'expo-file-system'`; lines 122 to 140 the live playlist/guide cache file (`new File(Paths.cache, 'orbit-live.json')`, `f.exists`, `await f.text()`, `f.create()`, `await f.write(...)`). Both cache functions already wrap everything in `try/catch` and treat failures as "no cache".
- Action: `replace_import` (line 1). Old `'@react-native-async-storage/async-storage'`. New `'@amazon-devices/react-native-async-storage__async-storage'` (Import Replacements). All `AsyncStorage.getItem/setItem/removeItem` calls stay unchanged. Confidence: high.
- Action: `replace_import` (line 2). Old `import { File, Paths } from 'expo-file-system'`. New `import { KeplerFileSystem as FileSystem } from '@amazon-devices/kepler-file-system'`. Confidence: medium.
- Action: `replace_api_call` (line 122). Old `const cacheFile = () => new File(Paths.cache, 'orbit-live.json');`. New `const CACHE_PATH = '/data/orbit-live.json';`. `/data` is writable and persists across reboots (`/tmp` is cleared on reboot, which would lose the cache); the Android cache dir may survive reboots too, so `/data` is the closer match. No `mkdir` is needed (sandbox directories exist). Confidence: medium.
- Action: `replace_api_call` (`loadLiveCache`, lines 126 to 128). Old `const f = cacheFile(); if (!f.exists) return null; const raw = JSON.parse(await f.text())`. New `const raw = JSON.parse(await FileSystem.readFileAsString(CACHE_PATH, 'UTF-8'))`. Vega has no `exists`; a missing file makes the read reject, and the surrounding `catch` already returns `null`. Confidence: medium (error types are undocumented, but the code needs none).
- Action: `replace_api_call` (`saveLiveCache`, lines 137 to 139). Old `const f = cacheFile(); if (!f.exists) f.create(); await f.write(JSON.stringify(...))`. New `await FileSystem.writeStringToFile(CACHE_PATH, JSON.stringify({ ...c, channels: packChannels(c.channels) }), 'UTF-8')`. Remove the `exists`/`create` lines. Per the KB, `writeStringToFile` is assumed to create and overwrite the file; verify on device. Returns `Promise<number>` (bytes written), ignored. Confidence: medium.
- Notes: the cached JSON can be large (whole playlist and guide). The KB documents only string I/O with `'UTF-8'`, which is all this code uses. No manifest entry is needed for file access.

**unit_id**: file:src/lib/launcher.ts
- Patterns: line 8 `Platform.OS === 'android' ? NativeModules.OrbitLauncher : undefined` (reasons `platform_android`, `native_call`). Calls on the native module: `getApps()`, `getIcon(id)`, `launch(id)` (call site file: `src/lib/launcher.ts` only).
- Action: keep as is, deliberately. `Platform.OS` is `'kepler'` on Vega, so `native` is `undefined`, `launcherAvailable` is `false`, `listApps()` resolves `[]`, `launchApp()` resolves `false` and `appIcon()` resolves `null`. The file already degrades this way on the web and in tests. Do NOT change `'android'` to `'kepler'`: that would look up `NativeModules.OrbitLauncher`, which does not exist on Vega. Confidence: high.
- Gap: handled in Native Module Analysis (`native:OrbitLauncher`). The Apps screen has nothing to show on Vega.

**unit_id**: file:src/lib/vodSession.ts
- Patterns: line 1 `import { createVideoPlayer, VideoPlayer } from 'expo-video'`; shared single player created in the `player` getter (lines 16 to 20: `createVideoPlayer(null)`, `player.loop = false`); `pause()` (lines 26, 49, 57); `currentTime` read and write (lines 32, 55); `replace(null)` (lines 49 and 57). Consumers: `PlayerScreen.tsx` and `VodVideoSlot.tsx` use `vodSession.player`.
- Action: `replace_import` (line 1). Old `import { createVideoPlayer, VideoPlayer } from 'expo-video'`. New `import { VideoPlayer } from '@amazon-devices/react-native-w3cmedia'` (package added in Dependency Analysis for `expo-video`). Confidence: medium.
- Action: `replace_api_call` (`player` getter). Old `player = createVideoPlayer(null); player.loop = false;`. New `player = new VideoPlayer(); player.loop = false;`. On Vega the player must also be `await player.initialize()`d and given a surface handle (`setSurfaceHandle`) by `KeplerVideoSurfaceView`'s `onSurfaceViewCreated`; the synchronous getter therefore cannot finish setup by itself. Phase 3 must move `initialize()` into the surface-created callback (see the PlayerScreen and VodVideoSlot sections). Confidence: low.
- Action: keep, same W3C names: `player.pause()`, `player.currentTime` (seconds, readable and writable, as on the HTMLMediaElement), `player.loop`. Confidence: medium.
- Action: `manual_review` for `player.replace(null)` (empty the player). Vega has no `replace`; the KB documents setting `src` and `deinitialize()`. Replacement: clear the source (`player.src = ''`) and stop it, or `deinitialize()` when the player is released. No KB coverage for clearing a source without deinitializing. Confidence: low.
- Action: `manual_review` for "parking" (pausing a video in place so its last frame stays in the sidebar preview and Back resumes it). The frame lives in the native surface; Vega also requires releasing media resources (`deinitialize()`) when the app is backgrounded (`port_tv_app_to_vega_foreground_background_mapping.md`). A parked video's frame, and `refresh()` (`currentTime = currentTime` to redraw), may not behave the same. Verify on device. Confidence: low.

**unit_id**: file:src/lib/liveStream.ts
- Patterns: line 2 `import { createVideoPlayer, VideoPlayer } from 'expo-video'`; `createVideoPlayer(null)` (line 40) with `loop = false`, `muted = false`; `player.addListener('statusChange', ...)` (line 43) with status values `readyToPlay`, `loading`, `error` and `error.message`; `p.replace({ uri, contentType: 'hls' | 'auto' })` and `p.play()` (lines 31 and 32); `player?.pause(); player?.replace(null)` (line 91). Consumers: `LiveVideoSlot`, `PlayerScreen`.
- Action: `replace_import`. Old `from 'expo-video'`. New `import { VideoPlayer } from '@amazon-devices/react-native-w3cmedia'`. Confidence: medium.
- Action: `replace_api_call`. Old `player = createVideoPlayer(null); player.loop = false; player.muted = false`. New `player = new VideoPlayer(); player.loop = false; player.muted = false` plus `await player.initialize()` and a surface handle (see `LiveVideoSlot`). Confidence: low.
- Action: `replace_api_call` (status listener, W3C events instead of `statusChange`): `readyToPlay` becomes `player.addEventListener('canplay', ...)` or `'playing'`; `loading` becomes `'waiting'` (and `'loadstart'`); `error` becomes `'error'`. The error object differs in shape (the KB notes this), so `error?.message` needs a fallback to the existing text 'This stream could not be played.' The retry logic (`RETRY_DELAYS_MS`, `attempts`, `retryTimer`) is plain JS and stays unchanged. Listener removal uses `removeEventListener`. Confidence: medium.
- Action: `replace_api_call` (`load(url)`). Old `p.replace({ uri: url, contentType: /\.m3u8(\?|$)/i.test(url) ? 'hls' : 'auto' }); p.play()`. New: for URLs matching `.m3u8`, use a JavaScript MSE player on the `VideoPlayer` (Hls.js with Amazon's patches, already a dependency: see `port_tv_app_to_vega_media_adaptive_streaming_mapping.md`); for other URLs set `player.src = url` (URL mode) and call `player.play()`. Android's `contentType: 'auto'` also played raw MPEG-TS IPTV streams natively; Vega URL-mode support for those is not documented. Confidence: low.
- Action: `manual_review` for `player.replace(null)` in `stop()`: no Vega `replace` (see `vodSession.ts`). Clear `src` and pause, or deinitialize. Confidence: low.
- Action: `manual_review` for `resume()` (reload to rejoin the live edge after backgrounding): Vega requires `deinitialize()` of the player when backgrounded, so resume must recreate and re-initialize the player rather than only calling `load(url)`. Confidence: low.
- Gap: live playback depends on HLS/MPEG-TS support through `VideoPlayer` and is unverified. Flag in NextSteps.md.

**unit_id**: file:src/components/organisms/LiveVideoSlot/LiveVideoSlot.tsx
- Patterns: line 3 `import { VideoView } from 'expo-video'`; line 8 `<VideoView player={liveStream.player} nativeControls={false} contentFit={fit} surfaceType="textureView" style={StyleSheet.absoluteFill} pointerEvents="none" />`. `fit` is `'contain' | 'cover'`.
- Action: `replace_import`. Old `VideoView` from `'expo-video'`. New `KeplerVideoSurfaceView` from `'@amazon-devices/react-native-w3cmedia'`. Confidence: medium.
- Action: `replace_api_call`. Old `<VideoView player={liveStream.player} nativeControls={false} contentFit={fit} surfaceType="textureView" style={StyleSheet.absoluteFill} pointerEvents="none" />`. New `<KeplerVideoSurfaceView style={StyleSheet.absoluteFill} pointerEvents="none" onSurfaceViewCreated={...} onSurfaceViewDestroyed={...} />`. `onSurfaceViewCreated(handle)`: `await player.initialize(); player.setSurfaceHandle(handle);`. `onSurfaceViewDestroyed(handle)`: `player.clearSurfaceHandle(handle)`. Drop `nativeControls` (no built-in controls) and `surfaceType` (ExoPlayer texture view setting). `contentFit` has no prop: contain/cover must be done with layout styling on the surface view. Confidence: medium.
- Notes: the same live player is shown in the sidebar preview and full screen. A Vega player has one surface handle at a time, so swapping between the two views must clear the old handle and set the new one. Confidence: low.

**unit_id**: file:src/components/organisms/VodVideoSlot/VodVideoSlot.tsx
- Patterns: line 3 `import { VideoView } from 'expo-video'`; line 8 `<VideoView player={vodSession.player} nativeControls={false} contentFit="cover" surfaceType="textureView" style={StyleSheet.absoluteFill} pointerEvents="none" />`.
- Action: `replace_import` and `replace_api_call`, the same as `LiveVideoSlot` with `vodSession.player` in place of `liveStream.player`, and `contentFit="cover"` expressed through layout styling (fixed fill, cropped). Confidence: medium.
- Notes: this slot shows a parked (paused) video as a still preview; the paused last frame depends on the surface keeping its frame (see `vodSession.ts`, parking). Confidence: low.

**unit_id**: file:src/screens/PlayerScreen.tsx
- Patterns: line 8 `useTVEventHandler` from the app's `../lib/tv` (keep); line 9 `import { VideoView } from 'expo-video'`; line 36 `const player = vodSession.player` (the shared player); lines 38 to 50 a web-only `webCtl` wrapper that gives a plain `<video>` the same API (`playing`, `currentTime`, `duration`, `play`, `pause`, `seekBy`); line 51 `ctl = (webVod ? webCtl : player)`; `loadVod` (lines 86 to 97: `player.replace({ uri, contentType: 'hls' | 'auto' })`, `player.play()`); `player.addListener('statusChange', ({ status, error }) => ...)` (line 165) with `readyToPlay` / `loading` / `error`; `ctl.currentTime` reads and writes (lines 147, 177, 227, 254, 326), `ctl.duration`, `ctl.playing` (lines 229, 329, 426, 491), `ctl.play()` / `ctl.pause()`, `ctl.seekBy(secs)` (line 370); the exit path parks or stops the shared player (lines 262 to 275); line 473 `<VideoView player={player} nativeControls={false} contentFit="contain" surfaceType="textureView" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />`. The web-only branches (`Platform.OS === 'web'`: `vodSrc`, `WebVodVideo`, hls.js) are not used on Vega.
- Action: `replace_import` (line 9). Old `import { VideoView } from 'expo-video'`. New `import { KeplerVideoSurfaceView } from '@amazon-devices/react-native-w3cmedia'`. Confidence: medium.
- Action: `replace_api_call` (line 473). Old `<VideoView player={player} nativeControls={false} contentFit="contain" surfaceType="textureView" style={...} />`. New `<KeplerVideoSurfaceView style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} onSurfaceViewCreated={...} onSurfaceViewDestroyed={...} />` with the surface-created and surface-destroyed handlers described under `LiveVideoSlot`. Remove `nativeControls`, `surfaceType`; `contentFit="contain"` becomes layout styling. Confidence: medium.
- Action: `replace_api_call` (`ctl`). On Vega the player is an HTMLMediaElement-like `VideoPlayer`, so the existing `webCtl` shape fits: replace the web wrapper with a controller over `player` that maps `playing` to `!player.paused`, keeps `currentTime` (seconds) and `duration`, `play()` / `pause()`, and implements `seekBy(n)` as `player.currentTime = Math.max(0, player.currentTime + n)` (Vega has no `seekBy`). Confidence: medium.
- Action: `replace_api_call` (`loadVod`, line 95 to 96). Old `player.replace({ uri, contentType: m === 'hls' ? 'hls' : 'auto' }); player.play();`. New: for `m === 'direct'` set `player.src = uri` (URL mode) and call `player.play()`; for `m === 'hls'` (Jellyfin transcode, `.m3u8`) attach a JavaScript MSE player (Hls.js with Amazon patches, per `port_tv_app_to_vega_media_adaptive_streaming_mapping.md`) to the `VideoPlayer`. Start position stays through the existing `onVodReady` (`ctl.currentTime = t` after the ready event, in seconds). Confidence: low.
- Action: `replace_api_call` (status listener, line 165). Old `player.addListener('statusChange', ({ status, error: err }) => ...)`. New W3C events on `player`: `'canplay'` (or `'playing'`) calls `onVodReady()`; `'waiting'` calls `setBuffering(true)`; `'error'` calls `onMediaError(...)` with a generic message fallback (the error object differs from `expo-video`'s). Return a cleanup that removes the listeners. Confidence: medium.
- Action: `manual_review` for parking on exit (lines 262 to 275: `vodSession.park` / `vodSession.stop`) and for Back-to-resume: see `vodSession.ts`; on Vega, release media resources when the app is backgrounded (`AppState` plus `player.deinitialize()`). Confidence: low.
- Action: keep as is: `useTVEventHandler((e) => ...)` (line 376) from `../lib/tv`; the invisible `Focusable` with `hasTVPreferredFocus` (line 476) which depends on the app's own `Focusable` atom (not on a Fire TV rule, so check on device). Confidence: medium.
- Gap: seeking while transcoding, audio/subtitle track changes (these restart the Jellyfin stream with new tracks through `applyChoice`, which is server-side and stays valid), and captions: `KeplerCaptionsView` is needed if the app draws subtitles (the app burns or selects subtitles through Jellyfin; no caption view in this file). No further gap.

## Native Module Analysis

**unit_id**: native:OrbitLauncher
- Implementation: classic bridge module `LauncherModule` (`ReactContextBaseJavaModule`, `getName()` is `OrbitLauncher`) in `android/app/src/main/java/com/orbit/tv/LauncherModule.kt`, registered by `LauncherPackage.kt`. JS call sites: `src/lib/launcher.ts` only (`getApps()`, `getIcon(id)`, `launch(id)`).
- What it does: lists every app installed on the TV with a leanback or normal launcher entry (Android `PackageManager.queryIntentActivities`, excluding Orbit), draws each app's icon to a 256x256 PNG data URI, and starts an app by package id. It powers the Apps screen. Package visibility comes from the manifest `<queries>` block.
- Integration match (Priority 1): none (`{detected_integrations}` is empty).
- KB lookup (Priority 2): searched the documentation for `PackageManager`, `queryIntentActivities`, listing installed apps and launching another app by package. The only related content is the Vega CLI/`vlcm` and `vmsgr` commands for testing backgrounding (developer tooling, not an app API). No app-facing Vega API to list installed apps or read their icons was found.
- **Gap**: no_vega_equivalent — installed-app listing, icons and launching by package through `NativeModules.OrbitLauncher` (`src/lib/launcher.ts:8`). Confidence: low (no KB coverage; not invented).
- Action: `remove_dependency` equivalent for native code: do not port `LauncherModule.kt`, `LauncherPackage.kt` or the manifest `<queries>` block. `src/lib/launcher.ts` already degrades to "launcher unavailable" when the module is absent (see its Source Analysis section), so the Apps screen shows nothing on Vega. Record in NextSteps.md. `src/screens/AppsScreen.tsx` and `src/lib/apps.ts` are copied unchanged.

## Target File Modifications

Sources: Steps 2 to 6 and 4b. Versions are not pinned: Phase 3 resolves them with `vega project install <pkg>` then `vega project install --fix`. `runtime-module` values come from the scaffold.

### manifest.toml
- `schema-version = 1` (first line, from the scaffold).
- `[package]`: `id = "com.orbit.tv"`, `title = "Orbit TV"`, `icon` pointing at the real app icon resized to 512x512 PNG in `assets/image/` (see Manifest Analysis); version comes from the build flags `--build-version 1.3.1 --build-number 10301`.
- `[[components.interactive]]`: `id = "com.orbit.tv.main"`, `launch-type = "singleton"`, `categories = ["com.amazon.category.main"]`, `runtime-module` from the scaffold.
- `[[needs.service]]` `id = "com.amazon.networking"` (`add_to_manifest`).
- `[[wants.service]]` `id = "com.amazon.inputmethod.service"` (on-screen keyboard for `EditModal`) (`add_to_manifest`).
- Media playback (for the `expo-video` replacement, from `port_tv_app_to_vega_media_playback_mapping.md`): `[[wants.service]]` ids `com.amazon.media.server`, `com.amazon.mediabuffer.service`, `com.amazon.mediatransform.service`, `com.amazon.mediametrics.service`, `com.amazon.gipc.uuid.*`, `com.amazon.audio.stream`, `com.amazon.audio.control`; `[[wants.privilege]]` `id = "com.amazon.devconf.privilege.accessibility"`; `[offers]` `[[offers.service]]` `id = "com.amazon.gipc.uuid.*"` (`add_to_manifest`).
- No `[[components.service]]`, `[[components.task]]`, `[[extras]]`, `[[processes.group]]`, deep-link or integration entries (none detected).
- Not carried over: `VIBRATE`, storage permissions, `uses-feature` entries, banner, `queries`, Expo update meta-data, cleartext flag (gaps in Manifest Analysis).

### package.json
- `add_dependency` (names only): `@amazon-devices/react-native-async-storage__async-storage`, `@amazon-devices/kepler-file-system`, `@amazon-devices/expo-linear-gradient`, `@amazon-devices/react-native-svg`, `@amazon-devices/react-native-w3cmedia`.
- `remove_dependency`: `expo`, `expo-build-properties`, `expo-file-system`, `expo-font`, `expo-status-bar`, `expo-video`, `expo-linear-gradient`, `@expo-google-fonts/figtree`, `@react-native-tvos/config-tv`, `@react-native-async-storage/async-storage`, `react-native-svg` (the non-Vega originals), `react-dom`, `react-native-web`, and the `react-native` tvos alias (the scaffold provides `@amazon-devices/react-native-kepler`).
- Keep as is: `react`, `fflate`, `hls.js`, `mpegts.js`.
- Dev dependencies: see Dependency Analysis.

### Source files
- `index.js`: `modify_file` (replace the `expo` `registerRootComponent` with `AppRegistry.registerComponent`; keep the `webRemote` and `proxy` imports). `src/App.tsx`: `modify_file` per the Root Component section.
- Files with their own section in Source Analysis are changed as written there. Every other file in `file.json` is copied unchanged, with the Import Replacements applied.
- Web-only files (`*.web.ts`, `*.web.tsx`) are not in `file.json` and are not copied.
- No `.android.*` files exist, so no `.kepler.*` renames.

## Best Practice Recommendations

From `react_native_for_vega_development_best_practices.md`, `react-native-for-vega-performance-best-practices.md` and `vega_runtime_privileges_api.md`:
- **Do not bundle React or React Native.** The scaffold provides them; keep `react` out of any custom bundle flags.
- **Native splash screen.** Use `usePreventHideSplashScreen` / `useHideSplashScreenCallback` from `@amazon-devices/react-native-kepler` to hold the splash until `app.ready` is true (the root component currently draws an empty background until then).
- **Cold start target under 1.5 s to first frame.** The app starts a playlist/guide load and Jellyfin calls on launch; defer non-critical work, and keep the cached live data (`orbit-live.json`) as the first paint.
- **Fixed 1280x720 stage.** The app lays out a fixed 1280x720 stage scaled to the window; do not hardcode other device sizes. Check scaling on the Vega Virtual Device and a physical Fire TV.
- **Image caching.** Vega's `Image` has built-in caching; the app's posters and landscape tiles rely on plain `Image`, which suits Vega (no FastImage needed).
- **Lists.** Prefer `FlatList` over `ScrollView` with `.map()` for long channel and library lists; check the Guide and Library screens on device.
- **Animation pacing.** On RN 0.83, `requestAnimationFrame` is not paced to the display rate. If any timer or `requestAnimationFrame` loop drives the UI, measure it on device and limit work by elapsed time.
- **Media.** Release the `VideoPlayer` (`deinitialize()`) when the app is backgrounded (certification requirement).
- **Runtime privileges.** The app uses no camera, microphone, location or storage privileges, so no `[[needs.privilege]]` / `[[wants.privilege]]` entries are needed beyond those listed in Target File Modifications.
- **Parental Controls** (the app plays video): see the Manual Steps in NextSteps.md.

## Migration Buckets

No integrations were detected, so there are no integration-named buckets. File units are placed by judgment from their directory and the analysis already written; those are tentative (`?`). Dependencies, plugins and the native unit default to `core` (confirmed).

| bucket_id | display_name | member unit_ids (✓ = confirmed, ? = tentative, needs confirmation) |
|---|---|---|
| core | Core | dependency:react-native ✓, dependency:react ✓, dependency:react-dom ✓, dependency:react-native-web ✓, dependency:expo ✓, dependency:@react-native-tvos/config-tv ✓, dependency:expo-build-properties ✓, dependency:expo-status-bar ✓, dependency:@react-native-async-storage/async-storage ✓, dependency:expo-file-system ✓, dependency:expo-linear-gradient ✓, dependency:react-native-svg ✓, dependency:expo-video ✓, dependency:expo-font ✓, dependency:@expo-google-fonts/figtree ✓, dependency:fflate ✓, dependency:hls.js ✓, dependency:mpegts.js ✓, plugin:@react-native-tvos/config-tv ✓, plugin:expo-build-properties ✓, native:OrbitLauncher ✓, file:src/components/atoms/Art/Art.tsx ? (atom used by many screens), file:src/components/atoms/Glass/Glass.tsx ? (atom used by many screens), file:src/components/atoms/Glow/Glow.tsx ? (atom used by many screens), file:src/components/molecules/Tile/Tile.tsx ? (molecule shared by several rows and screens), file:src/components/organisms/Sidebar/Sidebar.tsx ? (main navigation shell, components/organisms), file:src/phone/PhoneApp.tsx ? (phone layout shell, directory src/phone) |
| browse | Browse | file:src/screens/HomeScreen.tsx ? (Home screen, directory src/screens), file:src/components/organisms/HeroBanner/HeroBanner.tsx ? (hero banner shown on Home), file:src/phone/Home.tsx ? (phone Home layout) |
| details | Details | file:src/screens/DetailScreen.tsx ? (single item detail screen), file:src/screens/ComingSoonScreen.tsx ? (single upcoming item detail view), file:src/screens/RecordingPages.tsx ? (single recording and show pages), file:src/phone/Detail.tsx ? (phone detail layout), file:src/phone/ComingSoon.tsx ? (phone upcoming item detail view) |
| playback | Playback | file:src/screens/PlayerScreen.tsx ? (full screen player), file:src/lib/liveStream.ts ? (shared live player), file:src/lib/vodSession.ts ? (shared video player), file:src/components/organisms/LiveVideoSlot/LiveVideoSlot.tsx ? (live video surface), file:src/components/organisms/VodVideoSlot/VodVideoSlot.tsx ? (video surface for parked video) |
| persistence | Persistence | file:src/lib/storage.ts ? (settings, session and cache storage, mixes auth session storage with other data) |

### Unclassified
| unit_id | reason |
|---|---|
| file:src/lib/launcher.ts | Installed-app launcher bridge; no canonical bucket fits and nothing in its directory or analysis points to a reasonable one |
