# Development

Use Node 22.13+ and install each package with `npm ci`. CI uses Node 22 with npm 10; regenerate lockfiles with that npm major and verify a clean install, not only an existing node_modules tree. There is no root npm workspace: keeping app and API lockfiles separate keeps deployment dependencies independent.

Copy each `.env.example` to an ignored `.env` and supply your own Firebase/MongoDB configuration. The API origin must be reachable from the physical phone. Release origins must use HTTPS.

App: `npm start`, `npm run typecheck`, `npm test -- --runInBand`, `npm run build:web`.

Desktop: `npm ci`, `npm test`, `npm run check`, `npm start` in `desktop/`.
Backend: `npm run dev`, `npm run build`, `npm test -- --runInBand`.

Backend tests run an ephemeral MongoDB and mock Firebase Authentication; they never access production data. The first run may download MongoDB binaries and requires permission to listen on local ports. App tests cover crypto, key lifecycle and sync decisions. Browser and Android device verification are separate from these unit/integration suites.

Expo generates native projects from app.json during EAS Build or Expo prebuild. Do not commit generated android/ios directories. Keep `app/app.json`, the app package and lockfile, and the desktop package and lockfile versions aligned for versioned GitHub releases. The GitHub Android build uses a stable release signing key and monotonically increasing workflow-based version code; EAS maintains its separate store build version codes.

The keyboard is implemented in `app/modules/cloudclip-keyboard/android/` and auto-linked during prebuild. Use `npx expo prebuild --platform android --no-install` and `npm run android` for native development. With Android SDK and JDK 17 configured, `./gradlew :cloudclip-keyboard:compileDebugKotlin` from `app/android` performs a focused native compilation. Expo Go cannot install the input method. For a signed emulator or physical device build dispatch the APK-only GitHub workflow from `main`.

Device verification for the LAN app should connect an emulator or phone to a desktop server using synthetic data. Check clipboard writes/deletes in both app and desktop, automatic keyboard refresh while focused, a matching suggestion and full-history paste, hide/re-enable persistence, private fields, number and symbol/emoji input, gesture and three-button navigation, and network recovery. Transfer a binary file in each direction and compare SHA-256 before and after, including cancellation/retry and the 10 MiB boundary. Use `adb reverse` for a laptop-hosted emulator fixture if the local address is otherwise unreachable.

The two narrowly scoped app dependency overrides patch transitive URL-decoding and Xcode UUID libraries. The backend UUID override patches transitive Google libraries. Remove overrides once upstream dependencies require patched versions, then rerun audits, Expo Doctor and both exports.

Never test destructive operations with a real account unless its owner explicitly designated it for testing.
