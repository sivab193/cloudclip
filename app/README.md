# CloudClip app

Expo SDK 57, React Native 0.86, React 19, Expo Router and Firebase Authentication.

```sh
npm ci
cp .env.example .env
npm start
```

Configure `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WEB_URL` and the Firebase web-app values in `.env.example`. Public Expo variables are included in the client bundle; never put server credentials there.

The official Android download is one signed universal [CloudClip APK](https://github.com/sivab193/cloudclip/releases/latest/download/CloudClip-LAN-android.apk) with the keyboard included. Use Expo Go for JavaScript development and the native Android project for keyboard development. EAS profiles are for internal development and the historical store submission configuration. A custom development-client profile is intentionally absent because this app does not install `expo-dev-client`.

`hooks/useClipboardSync.ts` coordinates foreground sync. `service/apiService.ts` owns REST requests and timeouts. `service/socketService.ts` owns notifications. `service/keyService.ts` owns account-scoped encryption keys. Native keys use SecureStore; web keys use sessionStorage.

```sh
npm run typecheck
npm test -- --runInBand
npx expo-doctor
npm run check:release
npm run build:web
eas build --platform android --profile production
```

See [architecture](../docs/ARCHITECTURE.md) and [Play submission](../docs/store-submission.md).

## iOS development preview

The Expo iOS target shares the mobile UI, encrypted storage, clipboard sync and file transfer code with Android. Run `npm run ios` on a Mac with Xcode and an iOS simulator, or build with `eas build --platform ios --profile ios-simulator` for a simulator artifact. For a physical device development preview use `eas build --platform ios --profile preview` with Apple signing and registered devices. The app requests local network access when connecting to a desktop. Verify local pairing, file picker/save, clipboard permissions and background/foreground transitions on real hardware. Before publishing universal links, configure the Apple team ID in the associated-domain file and deploy it to the regional hosts.

### Android CloudClip Keyboard

The Android app includes an optional system input method. Build a native Android
development or release APK (Expo Go cannot install system keyboards). In the
CloudClip home screen, tap **Enable keyboard**, enable CloudClip Keyboard in
Android settings, return to CloudClip and tap **Select keyboard**.

In supported text fields, the suggestion row automatically displays up to three
recent shared clips. A short prefix near the cursor can rank matching clips, locally
and transiently. Tap a suggestion to paste its full text or complete a matching
prefix when the editor supports composition. Tap **Clips** to open the
full scrollable grid, or hold **Clips** for a scrolling strip. Tap **×** to turn off
automatic suggestions until you tap **Clipboard** again. The keyboard fetches the
signed-in, unlocked regional history or the configured direct desktop history. It
refreshes every 15 seconds while visible and retries transient failures. The full
QWERTY layout includes a number row, punctuation and accent long-press alternatives,
symbol and emoji pages, shift/caps lock, cursor controls, and repeat backspace. Hold
Space to switch keyboards. History is hidden in password and private input fields
and while the device is locked. The keyboard clears previews when its history closes
and never stores or syncs typed text or the local prefix.

### Encrypted file transfer

Pair with Windows or macOS, enter the separate transfer code from desktop Settings,
and choose a file to send or receive. File contents and filenames are AES-256-GCM
encrypted, with a 10 MiB limit. Choose Documents or another writable folder on
Android to save a received file; cancelling preserves the pending desktop file for
retry. The app uses the saved, tested server address for file transfers.

For a native development build, use npm run android from this directory on a
machine with Android Studio and the Android SDK set up.
