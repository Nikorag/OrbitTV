# Orbit

A Sky Q-inspired home screen for Android TV and Fire TV, built with Expo and React Native (react-native-tvos). It brings your Jellyfin server and a live IPTV playlist together in one remote-friendly interface.

## Features

- **Live TV:** M3U playlist and XMLTV guide support, with a Sky-style guide (Up and Down change channel, Left and Right move through time) and channel filters in the side menu.
- **Channel overlay:** browse channels and the schedule while a channel plays.
- **Preview window:** the picture and sound keep playing in the menu's preview, and Back returns to full screen.
- **Resume last channel:** an optional setting restores your last channel on startup.
- **Jellyfin:** movies, TV shows and kids content, with season tabs, resume and a playback overlay.
- **Recording:** record a programme or a whole series from the guide, and browse recordings grouped by show.
- **Programme artwork:** looked up from TMDB (optional API key) and TVMaze, with category placeholders as a fallback.
- **Home hero:** a rotating banner of random Jellyfin titles and what's on now, with text colour chosen for contrast against the artwork. Today's top picks ranks what's on now using favourites and what has just started.
- **Platforms:** runs on Fire TV and Android TV, and in a web browser, where the keyboard arrows stand in for the remote.

## Getting started

1. Install dependencies with `npm install`.
2. Run in a browser with `npx expo start --web`.
3. In the app, sign in to Jellyfin and add your M3U and XMLTV URLs under **Sources**.
4. Build the TV app from `android/` with `EXPO_TV=1 ./gradlew assembleRelease` (JDK 17 and the Android SDK are required), then sideload the APK with `adb install`.

## Notes

- On a sideloaded Fire TV, the home tile uses the square app icon, so it appears on a grey tile.
- Holding Back quits the app (handled in `android/app/src/main/java/com/orbit/tv/MainActivity.kt`).
- Orbit only streams what your Jellyfin server and playlist provide.
