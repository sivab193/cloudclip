# CloudClip Android release APK

The official Android app includes CloudClip Keyboard and encrypted file transfer in a single universal APK. It pairs directly with CloudClip Desktop on macOS or Windows. Clipboard text is kept in the desktop app's local history. The phone and computer must be on a network where they can reach each other. No CloudClip cloud API, Play Console, or Play service-account key is needed.

## Build

For each release, bump the app and desktop versions, push the commit and a new version tag, and create a draft GitHub Release for that tag. Dispatch `Build Release Apps` with that tag and `apk_only=false`. The workflow builds one signed universal APK alongside the Windows and macOS installers and attaches `CloudClip-LAN-android.apk` to the draft. Install and verify that APK before publishing the draft as the latest release. The workflow refuses to overwrite an existing asset. No Expo account or token is needed.

For a test prerelease without Windows signing credentials, set `unsigned_windows_test=true`. The workflow verifies that the target release is explicitly a prerelease before allowing unsigned Windows binaries. Label the Windows builds as unsigned in the release notes. Normal releases continue to require Windows signing. A test prerelease does not replace the latest stable release or claim completion of physical-device acceptance testing.

[Download the latest Android app](https://github.com/sivab193/cloudclip/releases/latest/download/CloudClip-LAN-android.apk).

The repository Actions secrets are configured: `LAN_ANDROID_KEYSTORE_BASE64` (base64 of a JKS signing keystore), `LAN_ANDROID_KEYSTORE_PASSWORD`, `LAN_ANDROID_KEY_ALIAS`, and `LAN_ANDROID_KEY_PASSWORD`. Keep the keystore and passwords backed up securely. All LAN APK releases use the same signing key and a version code based on the workflow run number so they can update an installed LAN app.

For a local build, install dependencies with `npm ci`, Android SDK and JDK 17, then run Expo prebuild and Gradle from `app/` with the same signing environment variables:

```sh
EXPO_PUBLIC_LOCAL_ONLY=true npx expo prebuild --platform android --no-install --clean
ANDROID_BUILD_NUMBER=1 node scripts/configure-lan-signing.mjs
ANDROID_KEYSTORE_FILE=../../lan-release.jks ANDROID_KEYSTORE_PASSWORD=... ANDROID_KEY_ALIAS=... ANDROID_KEY_PASSWORD=... \
  ./android/gradlew -p android :app:assembleRelease
```

The APK is at `app/android/app/build/outputs/apk/release/app-release.apk`. Its Android package is `com.cloudclip`, so uninstall an existing CloudClip Android install first if it uses a different signing key. The LAN app does not require a CloudClip cloud backend for clipboard sync. The APK permits cleartext HTTP for the desktop LAN connection. Do not use this build on untrusted Wi-Fi.

## Connect

1. Open CloudClip Desktop on the Mac or Windows PC. Under **Local network sync**, select **Start local server**.
2. Keep the desktop app running. Allow its chosen port through the macOS or Windows firewall if prompted.
3. Install the APK, scan the desktop QR with your camera and open CloudClip to confirm pairing. Alternatively, enter the **Server URL**, **Pairing token**, and optional **File history code** in Android **Settings**.
4. Home focuses on clipboard and history. Change connections, enable automatic foreground clipboard sync, or configure the optional keyboard in **Settings**. LAN history refreshes every two seconds while CloudClip is open. With automatic sync enabled, new desktop text is copied into the Android clipboard; on returning from another app, the latest local copy takes precedence. Android blocks arbitrary background clipboard capture.

## Use CloudClip Keyboard

1. In the Android app, tap **Enable keyboard**, enable CloudClip Keyboard in Android Settings, then tap **Select keyboard** in CloudClip.
2. Open a compatible text field. The suggestion row offers up to three recent shared clips and locally ranks prefix matches as you type. Tap a suggestion to paste the full clip or complete a matching prefix in compatible editors.
3. Tap **Clips** to open the full grid, hold **Clips** to browse the scrolling strip, or use the refresh button in either history view. History refreshes automatically every 15 seconds while shown.
4. Tap **×** (or **Hide** in the grid) to disable automatic suggestions. Tap **Clipboard** to re-enable them. Password, private and locked-device fields suppress history; the keyboard does not store or sync typed text. Hold Space to switch back to another keyboard.

The keyboard includes a full QWERTY layout, number row with alternate symbols, accented-letter long presses, symbol and emoji pages, numeric/phone layouts, shift and caps lock, cursor movement and repeat backspace.

## Transfer encrypted files

Use the Android share sheet in a file manager, gallery, or text selection to send to **CloudClip**. Android keeps a private copy until it uploads successfully; disconnected items stay in **Files & shared items** for retry or discard. You can also use **Add file** in CloudClip. Files up to 10 MiB remain on the desktop host across restarts until deleted or retention expires, and any paired device can save a copy repeatedly. Desktop **Add file to history** shares a desktop file. File history is capped at 100 files / 200 MiB. File contents and names are encrypted in transit; local files are not separately encrypted by CloudClip. Re-scan the desktop QR to update an old pairing with the new file history code.

The local server uses HTTP with a bearer pairing token. Text is not end-to-end encrypted over this LAN connection. Only use a trusted private network. The Android app keeps the server URL and token in its app storage; clearing the Android app's data removes them. Stop the desktop server when pairing is no longer needed.
