---
layout: default
title: Development
nav_order: 11
---

# Development
{: .no_toc }

```sh
npm install
npm run typecheck     # strict TypeScript
npm test              # Jest unit tests
npx expo start --web  # the app in a browser; keyboard stands in for the remote
```

| Path | |
|---|---|
| `src/App.tsx` | Shell: stage scaling, navigation, focus hand-off, Back handling |
| `src/screens/` | Home, Guide, Library, Detail, Player, Recordings, Search, Settings |
| `src/components/` | Shared UI organised as Atomic Design (`atoms/`, `molecules/`, `organisms/`), each with Storybook stories and tests; see [CONTRIBUTING]({{ site.baseurl }}/contributing/#ui-guidelines-atomic-design) |
| `src/lib/` | UI-free logic: M3U and XMLTV parsers, Jellyfin/Emby and Plex clients, artwork lookup, picks scoring, storage, blurhash |
| `src/state/` | App-wide state |
| `android/` | The Android TV project, committed because it carries TV-specific changes |
| `docs/assets/` | Logo and screenshots |

The layout is authored at 1280 by 720 and scaled to the screen. Files named `*.web.ts(x)` are the browser versions of native-only modules.

### Tests and CI

Unit tests cover the logic that doesn't depend on the TV's focus engine: the playlist and guide parsers (including a performance guard for large guides), the picks scoring, recording-state matching, artwork categories, the colour-contrast maths, settings storage, when the playlist and guide are due a refresh, live-stream retries and resume positions. `src/state/AppState.test.tsx` loads and refreshes a playlist and guide end to end against a fake network.

| Workflow | When | What |
|---|---|---|
| [**Tests**](https://github.com/Nikorag/OrbitTV/blob/main/.github/workflows/test.yml) | Every pull request and push to `main` | `npm ci`, typecheck, Jest |
| [**Security**](https://github.com/Nikorag/OrbitTV/blob/main/.github/workflows/security.yml) | Every pull request, push to `main` and weekly | `npm audit`, dependency review, secret scan (CodeQL runs via GitHub's default setup) |
| [**Storybook**](https://github.com/Nikorag/OrbitTV/blob/main/.github/workflows/storybook.yml) | Every pull request and push to `main` | Builds Storybook, runs every story's interaction test and compares screenshots with the approved baselines |
| [**Android build**](https://github.com/Nikorag/OrbitTV/blob/main/.github/workflows/android.yml) | Pull requests that touch `android/`, `package.json`, the lockfile, `app.json` or `babel.config.js` | Compiles the release APK (32-bit ARM only) so a broken native build is caught before a release; publishes nothing |
| [**Release APK**](https://github.com/Nikorag/OrbitTV/blob/main/.github/workflows/release.yml) | Pushing a tag like `v1.2.0` | Runs the tests, builds the Fire TV / Android TV APK (32 and 64-bit ARM), attaches `orbit-tv-v1.2.0.apk` and its SHA-256 checksum to a GitHub release, and publishes the web image once the APK has built |

Every action is pinned to a commit SHA and each job gets only the token permissions it needs; Dependabot raises the pins.

To cut a release:

```sh
git tag v1.2.0 && git push origin v1.2.0
```

The tag sets the version name (`1.2.0`) and the build number (`major*10000 + minor*100 + patch`). Release builds are signed with the debug key unless a release keystore is configured; see [Release signing]({{ site.baseurl }}/contributing/#release-signing).
