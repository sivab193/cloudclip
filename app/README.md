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

In any compatible text field, tap **Clipboard** above the keys to browse recent
shared clips while typing, or **All clips** to open the full scrollable history.
It fetches the signed-in, unlocked cloud history or the configured direct desktop
history and refreshes every 15 seconds while open. Tap a clip to insert its full
text. The keyboard includes a number row, symbol and emoji pages, shift and caps
lock, cursor controls, and long-press backspace. The keyboard picker switches to
another installed input method. History is hidden in password and private input
fields, and displayed history is held only in memory while its panel is open.
The keyboard does not collect or sync keystrokes.

For a native development build, use npm run android from this directory on a
machine with Android Studio and the Android SDK set up.
