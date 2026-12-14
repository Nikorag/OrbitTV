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
| `src/screens/` | One file per screen (Home, Guide, Library, Detail, Player, Recordings, Search, Settings) |
| `src/components/` | Shared UI in Atomic Design levels: `atoms/`, `molecules/`, `organisms/` (see [UI guidelines](#ui-guidelines-atomic-design)) |
| `src/hooks/` | UI hooks that render dialogs (recording guard and recording notice) |
| `src/lib/` | Logic with no UI: M3U and XMLTV parsers, Jellyfin/Emby client (`jellyfin.ts`), Plex client (`plex.ts`, behind the `MediaClient` interface), artwork lookup, picks scoring, storage, blurhash |
| `src/lib/sources.ts`, `mux.ts`, `epgMerge.ts`, `iptvOrg.ts` | IPTV sources (config, migration, status), the channel muxing/matching rules, cross-source guide merging, and IPTV-org preset discovery. Source, channel identity, streams and guide are separate concepts; `src/screens/iptvRows.ts` is the Settings UI for them |
| `src/lib/channelStore.ts` | The playlist and its indexes (id lookup, groups, number order, search, filtered *views*). Built for 60,000 channels: screens read channels through `useApp().store` and never `map`/`filter` the whole playlist per render |
| `src/phone/` | The phone / PWA layout (browser, width under 820): its own screens built on the same app state and media-server clients, used by `App.tsx` instead of the 1280x720 stage. `public/` holds the manifest, service worker and icons |
| `src/state/AppState.tsx` | App-wide state: settings, channels, guide, media server session |
| `android/` | The Android TV project (committed) |
| `docs/assets/` | README logo and screenshots |

Files named `*.web.ts(x)` are the browser versions of native-only modules (video, remote-key shims).

## UI guidelines (Atomic Design)

UI follows [Atomic Design](https://atomicdesign.bradfrost.com), and **the existing look is the source of truth**: refactor structure, never appearance.

| Level | Folder | What belongs there | Examples |
|---|---|---|---|
| Atoms | `src/components/atoms/` | Smallest reusable pieces, no app logic | `T` (text), `Button`, `Eyebrow`, `Badge`, `Disc`, `ModalScrim`, `Focusable`, `Art`, `Glass`, `Glow`, `OrbitMark`, `Backdrop` |
| Molecules | `src/components/molecules/` | A few atoms forming one unit | `Tile`, `RecTile`, `LiveTile`, `Empty`, `Pill`, `SectionTitle`, `Shelf`, `DialogPanel`, `FocusStrip`, `GuideNav`, `WatchMenu`, `TrackMenu` |
| Organisms | `src/components/organisms/` | Meaningful sections of an interface | `Sidebar`, `HeroBanner`, `TvGrid`, `ProgrammeActions`, `ConfirmDialog`, `ChoiceDialog`, `NextBanner`, `ChannelBanner`, `VodControls`, video slots |
| Templates | `src/components/templates/` | Page layouts that own structure, not content | `HeroGridLayout`: the sticky hero over a scrolling tile grid shared by Movies, TV shows and Recordings |
| Pages | `src/screens/` | Templates plus real data and state | Home, Guide, Library, Recordings, ... Library, Recordings and Settings have stories (`Pages/...`) driven by `src/testing/fakeApp.tsx` and an in-memory Jellyfin (`src/testing/mockJellyfin.ts`), plus Jest tests |

Each component lives in its own folder with an `index.ts`:

```
atoms/Focusable/
  Focusable.tsx
  Focusable.stories.tsx   Storybook stories (default, variants, states, `play` interaction tests)
  Focusable.test.tsx      Jest + Testing Library
  index.ts
```

Rules of thumb:

- A component imports from its own level or below (an atom never imports a molecule). Colours, fonts and sizes come from `src/theme.ts`; don't repeat literal values that already exist there.
- Reuse before you add. Look in Storybook (`npm run storybook`) first.
- New or changed UI needs a story and a component test, and must keep accessibility in mind (give interactive things a role and label).
- Moving or extracting a component must not change how it looks. The visual baselines below will tell you if it did.
- Screens migrate progressively: when you touch one, extract what it duplicates into the right level rather than rewriting it wholesale.

### Storybook and tests

| Command | What it does |
|---|---|
| `npm run storybook` | Component library at http://localhost:6006, browsable by level |
| `npm run build-storybook` | Static build into `storybook-static/` (CI builds it on every PR) |
| `npm test` | Jest: `logic` project (parsers, scoring, ...) and `components` project (React Native Web in jsdom, Testing Library) |
| `npm run test:stories` | Runs every story of the static build in Chromium: it must render, its `play` function must pass, and a screenshot is compared with the approved baseline in `test/visual/baselines` |

The video components (`LivePreview`, `LiveVideoSlot`, `VodVideoSlot`, `WebVodVideo`) need a real player, so they have no stories or tests and are checked on a device.

Visual baselines are the *approved* look. They are taken on CI's Linux runner (fonts render slightly differently on each OS), so don't commit ones generated on your machine. When a change is meant to alter a component, run the **Storybook** workflow manually on your branch (Actions, Run workflow, tick *update_baselines*), look at the new images in the commit it adds, and keep them only if the change is intended. To run the check locally, set `CHROME_PATH` to a Chrome binary, or run `npx playwright-core install chromium`; local results will differ a little from CI.

## Tests

Tests live next to the code in `__tests__/` folders and run with Jest (`npm test`). They cover the logic that has no UI: the playlist and guide parsers, the "what to watch" scoring, recording-state matching, artwork categories, colour/contrast maths, settings storage, refresh scheduling (`liveRefresh`), stream retries (`liveStream`) and resume positions (`playback`). `src/state/AppState.test.tsx` drives the whole provider (load, refresh, failures) against a fake network; use it as the pattern for anything that crosses state and storage.

Tests must not depend on the network or on what time it is: mock `fetch`, and pass `now` in or use Jest's fake timers where timing matters.

When you change that logic, add a test that fails without your change. UI behaviour that depends on the TV's focus engine can't be unit tested, so describe in the pull request how you tried it (real device, emulator or web).

## Pull requests

1. Branch from `main` (`fix/guide-focus`, `feat/hero-carousel`).
2. Keep it focused: one change per pull request is far easier to review.
3. Make sure `npm run typecheck` and `npm test` pass. CI runs both, and the Storybook workflow builds Storybook and runs the story and visual tests. A change under `android/` or to the dependencies also compiles the release APK (**Android build**).
4. Fill in the pull request template, with screenshots for anything visual.
5. Don't commit secrets, playlist URLs, API keys or keystores.

## Releases

Maintainers publish a release by pushing a tag:

```sh
git tag v1.2.0 && git push origin v1.2.0
```

The **Release APK** workflow runs the tests, builds the APK for Fire TV and Android TV and the Vega OS package (see [Vega OS](#vega-os)), attaches them and their SHA-256 checksums to a GitHub release, and publishes the web image once the APK has built. The tag sets the version name (`1.2.0`) and the build number (`major*10000 + minor*100 + patch`).

### Release signing

Release builds are signed with the Android debug key by default. That key is public (it is in this repository), so the signature proves nothing about who built an APK; it installs fine for sideloading but isn't suitable for a store.

`android/app/build.gradle` uses a real key instead when these environment variables are set, and the release workflow fills them from repository secrets of the same names:

| Variable / secret | |
|---|---|
| `ORBIT_KEYSTORE_FILE` | Path to the keystore. In CI, store the file base64-encoded in the `ORBIT_KEYSTORE_BASE64` secret and the workflow writes it out |
| `ORBIT_KEYSTORE_PASSWORD` | Keystore password |
| `ORBIT_KEY_ALIAS` | Key alias |
| `ORBIT_KEY_PASSWORD` | Key password |

Nothing changes until the secrets exist. **Switching is a one-way, breaking step for existing installs:** Android refuses to install an APK over one signed with a different key, so everyone has to uninstall (losing their settings) and reinstall once. Do it at a major version, say so in the release notes, and keep the keystore backed up somewhere safe: without it no update can ever be published for those installs. Never commit a keystore (`*.jks`, `*.keystore` and `*.p12` are ignored).

### Amazon Appstore

`.github/workflows/amazon-appstore.yml` submits a release's APK to the Amazon Appstore as an update to an existing listing. Create the listing once by hand in the Amazon Developer Console (text, icons, screenshots, content rating); the workflow only replaces the APK and submits it for review.

One-off setup:

1. In the Developer Console, create a Security Profile for the App Submission API (Tools, API Access) and note its client id and secret.
2. In the repository, create an environment called `amazon-appstore` (add required reviewers there if you want a manual approval before anything is submitted).
3. On that environment add the secrets `AMAZON_CLIENT_ID` and `AMAZON_CLIENT_SECRET`, and the variable `AMAZON_APP_ID` (the app's id in the Console).

Run it from Actions, choosing a release tag. Leave **dry_run** on the first time: it uploads to a scratch edit so Amazon validates the APK, then discards it without submitting. The workflow refuses an APK signed with the public debug key unless you tick **allow_debug_key**; set up [release signing](#release-signing) first. It also stops, rather than overwrites, if a draft edit is already open in the Console.

To submit automatically after every tagged release, set the repository variable `AMAZON_AUTO_SUBMIT` to `true`. Amazon requires each upload's `versionCode` to be higher than the last; the release workflow's `major*10000 + minor*100 + patch` scheme already does that.

## Code style

- TypeScript strict mode. No `any` unless there's no alternative, with a comment saying why.
- Prefer small functions in `src/lib/` that are easy to test over logic inside components.
- Comments explain *why* (TV quirks, performance), not what.

### Vega OS

The Vega OS port lives in `vega/` (its own React Native 0.83 project with its own `package.json`; see `vega/NextSteps.md` for what differs from the Expo app). Root typecheck, tests and the Docker image ignore it. **`vega/src` started as a copy of `src`**, so a fix to shared logic (Jellyfin, Xtream, EPG, storage) has to be made in both places for now.

- **Vega build** (`.github/workflows/vega.yml`) compiles the release VPKG on pull requests that touch `vega/`. It installs the pinned Vega SDK (`VEGA_SDK_VERSION`) with Amazon's non-interactive installer; bump it in `vega.yml` and `release.yml` together.
- The **Release APK** workflow also builds a VPKG per architecture (`orbit-tv-vX.Y.Z-armv7.vpkg`, `-aarch64`, `-x86_64`) and attaches them to the release. The tag sets the manifest `version` and `build-number` (same `major*10000 + minor*100 + patch` scheme as the APK); the Appstore needs each build number higher than the last.
- **Submitting the VPKG is experimental.** Amazon's App Submission API docs describe APKs only, and Amazon staff have said VPKGs aren't supported yet (a VPKG already on a listing does show up in the API's `apks` list). The **Amazon Appstore** workflow has an `upload_vpkg` option that adds the release's `-armv7.vpkg` to the same edit; run it with **dry_run** on first, which validates the upload and discards it. If Amazon rejects it, upload the `.vpkg` by hand in the Developer Console on the Vega OS release track (same package name, `com.orbit.tv`). Set the repository variable `AMAZON_UPLOAD_VPKG` to `true` to include it in automatic submissions once a dry run has succeeded.
