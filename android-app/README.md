# Android app

A thin Android wrapper (Capacitor) around the live site at
https://sacton3.github.io/Life-tracker-/ . The app shows the website, so every
change pushed to `main` reaches the phone without a new APK.

GitHub Actions (`.github/workflows/android.yml`) builds `LifeTracker.apk` and
attaches it to a GitHub Release. Download:
https://github.com/sacton3/Life-tracker-/releases/latest/download/LifeTracker.apk

## Signing

No signing key is kept in this repo (it is public). Every APK is signed with one
permanent key, kept as two repository secrets
(Settings > Secrets and variables > Actions):

- `ANDROID_KEYSTORE_BASE64`: the keystore file, base64
- `ANDROID_KEYSTORE_PASSWORD`: its password (the key alias is `lifetracker`,
  the key password is the same; `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`
  override them if set)

Because the key never changes, a new APK installs over the old app. Without the
secrets the build stops before publishing, so no APK with a different key goes out.

## Screen insets

`native/MainActivity.java` replaces Capacitor's generated activity. It pads the
page clear of the status bar, navigation bar, camera cutout and keyboard, in
portrait and landscape, so `adjustMarginsForEdgeToEdge` is off.

## Plugins

- `@capacitor/filesystem` and `@capacitor/share`: the Reports page writes the PDF
  to the app's cache and opens Android's share sheet. The web code calls them
  through `window.Capacitor.nativePromise`, so the website needs no Capacitor
  packages of its own.
