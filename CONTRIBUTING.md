# Contributing to Orbit

Thanks for helping. Orbit is a TV app, so the rule of thumb is: **everything must work with a remote control**: a D-pad, Select and Back. If you can't reach or leave a screen with those, it isn't finished.

## Ways to help

- **Report a bug** or **suggest a feature** with the [issue templates](https://github.com/Nikorag/OrbitTV/issues/new/choose). Photos of the TV are welcome. Please blank out playlist URLs, server addresses and API keys.
- **Fix something** from the issue list. Comment first on anything big so we don't duplicate work.
- **Improve the docs**: the README's remote-control and settings tables should always match the app.

## Setup

You need Node.js 22 or newer. To build the TV app you also need JDK 17 and the Android SDK.

```sh
git clone https://github.com/Nikorag/OrbitTV.git && cd OrbitTV
npm install
npm run typecheck   # strict TypeScript
npm test            # unit tests
npx expo start --web   # run in a browser; the keyboard arrows, Enter and Escape stand in for the remote
```

Tests and type-checking run on every pull request, so run them before you push.

### Running on a TV

```sh
adb connect <tv-ip>:5555        # enable ADB debugging in the TV's developer options first
cd android
EXPO_TV=1 ./gradlew assembleRelease -PreactNativeArchitectures=armeabi-v7a,arm64-v8a
adb install -r app/build/outputs/apk/release/app-release.apk
adb logcat -s ReactNativeJS      # JS logs; `dbg()` in src/lib/dbg.ts prints timestamps
```

The `android/` folder is committed because it holds TV-specific changes (hold-Back-to-quit in `MainActivity.kt`, launcher icons, the manifest). Don't regenerate it with `expo prebuild --clean` without re-applying them.

### Fire TV gotchas worth knowing

- **Key events:** Fire TV only delivers remote keys to the app while a view has focus, and it reports every press with `eventKeyAction` 1. Don't filter on key-up/down.
- **Focus doesn't move on its own:** preferred focus is only read when a view mounts. To hand focus to a view that is already on screen, remount it (change its `key`) or unmount the view that currently holds focus.
- **Low-end hardware:** a Fire TV Stick 4K Max has about 1.7 GB of RAM and a slow JS thread. Avoid regexes over big strings (see `src/lib/xmltv.ts`), avoid re-rendering the whole screen on a timer, and keep image counts low.
- **Home tile:** sideloaded apps get a tile drawn from the square app icon (`android:icon`); `android:banner` is ignored. Icon sizes live in `android/app/src/main/res/drawable-*dpi/tv_icon.png`.

## Project layout

| Path | What's in it |
|---|---|
| `src/App.tsx` | The shell: stage scaling, navigation state, focus hand-off, Back handling |
| `src/screens/` | One file per screen (Home, Guide, Library, Detail, Player, Recordings, Search, Sources) |
| `src/components/` | Shared UI: `Focusable` (the D-pad focus primitive), `Sidebar`, `GuideNav`, tiles, glass overlays |
| `src/lib/` | Logic with no UI: M3U and XMLTV parsers, Jellyfin client, artwork lookup, picks scoring, storage, blurhash |
| `src/state/AppState.tsx` | App-wide state: settings, channels, guide, Jellyfin session |
| `android/` | The Android TV project (committed) |
| `docs/assets/` | README logo and screenshots |

Files named `*.web.ts(x)` are the browser versions of native-only modules (video, remote-key shims).

## Tests

Tests live next to the code in `__tests__/` folders and run with Jest (`npm test`). They cover the logic that has no UI: the playlist and guide parsers, the "what to watch" scoring, recording-state matching, artwork categories, colour/contrast maths and settings storage.

When you change that logic, add a test that fails without your change. UI behaviour that depends on the TV's focus engine can't be unit tested, so describe in the pull request how you tried it (real device, emulator or web).

## Pull requests

1. Branch from `main` (`fix/guide-focus`, `feat/hero-carousel`).
2. Keep it focused: one change per pull request is far easier to review.
3. Make sure `npm run typecheck` and `npm test` pass. CI runs both.
4. Fill in the pull request template, with screenshots for anything visual.
5. Don't commit secrets, playlist URLs, API keys or keystores.

## Releases

Maintainers publish a release by pushing a tag:

```sh
git tag v1.2.0 && git push origin v1.2.0
```

The **Release APK** workflow runs the tests, builds the APK for Fire TV and Android TV, and attaches it to a GitHub release. The tag sets the version name (`1.2.0`) and the build number (`major*10000 + minor*100 + patch`). Release builds are currently signed with the debug key, so they install fine for sideloading but aren't suitable for a store.

## Code style

- TypeScript strict mode. No `any` unless there's no alternative, with a comment saying why.
- Prefer small functions in `src/lib/` that are easy to test over logic inside components.
- Comments explain *why* (TV quirks, performance), not what.
