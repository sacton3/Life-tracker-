# Android app

A thin Android wrapper (Capacitor) around the live site at
https://sacton3.github.io/Life-tracker-/ . The app shows the website, so every
change pushed to `main` reaches the phone without a new APK.

GitHub Actions (`.github/workflows/android.yml`) builds `LifeTracker.apk` and
attaches it to a GitHub Release. Download:
https://github.com/sacton3/Life-tracker-/releases/latest/download/LifeTracker.apk

## Signing

No signing key is kept in this repo. If these repository secrets exist, the
build signs with them, so new APKs install over old ones:

- `ANDROID_KEYSTORE_BASE64` (base64 of a .jks file)
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Without them, each build makes a new throwaway key. That works, but to install a
newer APK you uninstall the old app first (then sign in again).

## Plugins

- `@capacitor/filesystem` and `@capacitor/share`: the Reports page writes the PDF
  to the app's cache and opens Android's share sheet. The web code calls them
  through `window.Capacitor.nativePromise`, so the website needs no Capacitor
  packages of its own.
