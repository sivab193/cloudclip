# CloudClip for macOS and Windows

CloudClip for macOS and Windows is a local-first clipboard history and screen capture utility. It works without an account, backend, or internet connection. Text, copied images, and captures are written only to Electron's per-user application data directory.

## Features

- Local text and image clipboard history
- Individual window capture with a visual picker (`⌘⌥3`)
- Region snipping across connected displays (`⌘⌥4`)
- Full-screen capture of every connected display (`⌘⌥5`)
- Quick history window (`⌘⇧V`) and a visible `CC` menu-bar item
- Copy any of the five most recent items from anywhere (`⌃⌥1` through `⌃⌥5`)
- Search, copy, pin, reveal in Finder, delete, and retention controls
- Optional launch at login
- Optional Android text sync over the local network, using a pairing token
- Explicit text handoff to the existing encrypted CloudClip web app

“Send to CloudClip” is deliberately manual: it copies the selected text and opens the signed-in web app. The user pastes and saves it there. The desktop app never uploads clipboard history in the background. Image sync is not represented as supported because the CloudClip API is text-only today.

## Keyboard shortcuts

On Windows, `Win+V` opens Quick History and focuses search. Disable **Clipboard history** in Windows Settings → System → Clipboard, then restart CloudClip so it can register the shortcut. If Windows still reserves it, use `Ctrl+Shift+V`; CloudClip shows this status in the app. `Ctrl+Alt+1` through `Ctrl+Alt+5` copy recent clips, and `Ctrl+Shift+3/4/5` capture a window, region, or all screens. `Ctrl+K` focuses search, and `Esc` hides the window to the system tray.

- `⌘⇧V` — open Quick History and focus search
- `⌃⌥1` … `⌃⌥5` — copy one of the five most recent clips without opening the window
- `⌘K` — focus history search while the window is open
- `Esc` — hide the window back to the menu bar
- `⌘⌥3` — choose and capture a window
- `⌘⌥4` — capture a region
- `⌘⌥5` — capture every connected screen as separate local clips

## Develop

Requires Node 22.13 or newer and macOS 12 or newer, or Windows 10/11.

```sh
cd desktop
npm ci
npm test
npm run check
npm start
```

The first screen capture prompts macOS for Screen Recording permission. If permission was denied, enable CloudClip or Electron under **System Settings → Privacy & Security → Screen & System Audio Recording**, then restart the app.

## Build

```sh
cd desktop
npm run build:mac
# On Windows:
npm run build:win
```

Artifacts are written to `desktop/dist/`. Local unsigned builds may require Control-click → Open. Public distribution still needs an Apple Developer ID certificate and notarization.

### Windows release signing

Windows Smart App Control can block unsigned executables, including the Windows v1.3.2 release. Public Windows release builds require trusted Authenticode signing for the installer and portable executable and native libraries. The release workflow verifies the signatures before uploading either Windows asset.

Configure one signing provider in the repository's GitHub Actions settings:

- Trusted code-signing certificate: secrets `WINDOWS_CSC_LINK` (base64-encoded PFX) and `WINDOWS_CSC_KEY_PASSWORD`.
- Microsoft Artifact Signing: secrets `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, and repository variables `WINDOWS_SIGNING_ENDPOINT`, `WINDOWS_SIGNING_ACCOUNT`, `WINDOWS_SIGNING_PROFILE`, `WINDOWS_SIGNING_PUBLISHER`. Use a public-trust certificate profile and grant the signing identity access to it.

Keep credentials in Actions secrets. The workflow fails the Windows release job when signing is unavailable. Android and macOS build jobs run independently. The local `npm run build:win` command remains available for development builds. See [Microsoft Smart App Control](https://learn.microsoft.com/en-us/windows/security/application-security/application-control/smart-app-control).

## Local data

Development data is stored under Electron's `CloudClip` user-data directory. Production data uses the packaged app's corresponding `Application Support` directory. `history.json` and capture PNGs are created with user-only file permissions. Clearing history removes both metadata and locally stored capture files.

## Android LAN connection

Open **Local network sync** in the desktop app, start the server, and enter its displayed URL and pairing token in the [Android LAN APK](../docs/ANDROID-LAN-APK.md). The server runs on macOS and Windows while the desktop app stays open. Android syncs text clips only; screen captures remain on the computer. The connection uses HTTP with a bearer token, so pair only on a trusted private network.

The included Android CloudClip Keyboard shows recent shared history automatically in a suggestion row while typing, with a full history grid and scrolling strip. New and deleted desktop clips appear in the keyboard's next 15-second refresh. A clip can be pasted into the current app with one tap. The Android keyboard never uploads typed text; use the hide control to disable previews.


## Linux development preview

The shared Electron desktop implementation includes Linux packaging (AppImage). On Linux, build with `npm run build:linux` or run the development app with `npm start`. Quick History uses Ctrl+Shift+V, recent clips use Ctrl+Alt+1 through Ctrl+Alt+5, and Linux startup applications are managed by the desktop environment. Global shortcuts, tray integration, and screen capture behavior should be checked under both X11 and Wayland before release.

## Local encrypted file transfer

Start the local server in desktop Settings and scan its pairing QR from the installed mobile app. The QR includes the file history code. Existing pairings need to scan again, or enter the code in mobile Settings. Share files or photos to CloudClip from the Android share sheet, or use **Add file** in history. On desktop, **Add file to history** adds a local file. Files appear alongside text history on desktop and in **Files & shared items** on mobile. Use **Save a copy** to download without removing the file from other devices.

Shared files survive server and app restarts. History retains at most 100 files / 200 MiB, up to 10 MiB each, until deletion or normal retention pruning. The host must be running to access files. File names and contents are encrypted in transit; local storage is not separately encrypted by CloudClip. Android imports shared files into private app storage before the source app's URI grant expires and keeps failed uploads for retry. The old single-file `/files` API remains available for older clients, with its separate rotating code.

### Pair a mobile device by QR

Start **Local network sync** in desktop Settings, then scan the QR using your phone camera or a QR reader that supports app links. Open it in the installed CloudClip app and confirm **Pair device**. Both devices must use the same reachable private Wi-Fi network. The app checks the server before replacing the saved connection. Manual URL/token entry remains available if your scanner does not open custom app links. The QR contains the text-history pairing token; keep it private. File history is enabled by the code included in the QR. iOS/iPadOS can use this route in native builds; an iOS release is not yet shipped.

Mobile hosting is not implemented. It requires a native listening server and a local history store, rather than running the Node regional backend inside Expo. Android can support user-started hosting with the appropriate foreground service and notification, subject to platform limits. iOS/iPadOS hosting should be designed as a foreground transfer session because ordinary apps are suspended in the background. A foreground Android host and an iPad client could transfer without a laptop once those native capabilities are added.
