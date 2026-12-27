# CloudClip Android release APK

The official Android app includes CloudClip Keyboard and encrypted file transfer in a single universal APK. It pairs directly with CloudClip Desktop on macOS or Windows. Clipboard text is kept in the desktop app's local history. The phone and computer must be on a network where they can reach each other. No CloudClip cloud API, Play Console, or Play service-account key is needed.

## Build

For each release, bump the app and desktop versions, push the commit and a new version tag, and create a draft GitHub Release for that tag. Dispatch `Build Release Apps` with that tag and `apk_only=false`. The workflow builds one signed universal APK alongside the Windows and macOS installers and attaches `CloudClip-LAN-android.apk` to the draft. Install and verify that APK before publishing the draft as the latest release. The workflow refuses to overwrite an existing asset. No Expo account or token is needed.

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
3. Install and open the APK on Android. Enter the **Server URL** and **Pairing token** shown by the desktop app, then select **Connect locally**.
4. Reopen Android CloudClip once after pairing. The history screen can save, copy, and delete desktop clips. The **Desktop connection** card lets you change computers later.

## Use CloudClip Keyboard

1. In the Android app, tap **Enable keyboard**, enable CloudClip Keyboard in Android Settings, then tap **Select keyboard** in CloudClip.
2. Open a compatible text field. The suggestion row offers up to three recent shared clips and locally ranks prefix matches as you type. Tap a suggestion to paste the full clip or complete a matching prefix in compatible editors.
3. Tap **Clips** to open the full grid, hold **Clips** to browse the scrolling strip, or use the refresh button in either history view. History refreshes automatically every 15 seconds while shown.
4. Tap **×** (or **Hide** in the grid) to disable automatic suggestions. Tap **Clipboard** to re-enable them. Password, private and locked-device fields suppress history; the keyboard does not store or sync typed text. Hold Space to switch back to another keyboard.

The keyboard includes a full QWERTY layout, number row with alternate symbols, accented-letter long presses, symbol and emoji pages, numeric/phone layouts, shift and caps lock, cursor movement and repeat backspace.

## Transfer encrypted files

In desktop Settings, find **Encrypted file transfer** and enter its separate transfer code in the Android file transfer card. To send from Android, choose a file and save the pending incoming file in desktop Settings. To send from desktop, choose a file in Settings, then tap **Receive desktop file** on Android and select Documents or another writable folder. The file is cleared from the outgoing queue after Android saves it and confirms receipt. The limit is 10 MiB (10,485,760 bytes) per file.

The local server uses HTTP with a bearer pairing token. Text is not end-to-end encrypted over this LAN connection. Only use a trusted private network. The Android app keeps the server URL and token in its app storage; clearing the Android app's data removes them. Stop the desktop server when pairing is no longer needed.
