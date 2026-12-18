# GATVer Native (Android)

Fully native Jetpack Compose app — no WebView. Offline-first.

## Build

Requires JDK 17+ and Android SDK (platform 36, build-tools).

```bash
cd native-android
./gradlew :app:assembleDebug
# APK: app/build/outputs/apk/debug/app-debug.apk
```

CI builds it on every push to `main` and publishes `GATVer-native-debug.apk`
to the GitHub Release alongside the web/Capacitor builds.

## Test

```bash
./gradlew :app:testDebugUnitTest
```

## Features

- 14 modules / 799 questions, 24-Q parts, 48-Q mocks (passage-grouped reading)
- Timed (1 min/Q) + untimed, pause/resume with saved answers, flags, timer
- Auto-pause on app background + 45s idle, motivation quotes on pause
- Reveal-answer mode with AI hint + AI explanation (Gemini/OpenAI, key stored locally)
- Stats (day/week/month, trend/bars/donut), history with retake, mistake notebook
- Adaptive spaced study plan, streaks, single-file JSON export/import
- 3 color palettes x system/light/dark, Material Symbols icons
