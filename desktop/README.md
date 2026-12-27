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

Start the desktop local server in Settings. Pair the Android app (or iOS development app) using its URL and clipboard pairing token. In the mobile file transfer card, enter the separate file transfer code. Choose a file to send to the desktop, then save it in desktop Settings. To send the other way, choose a file in desktop Settings and use Receive desktop file on the phone. On Android, choose Documents or another writable folder. If you cancel the destination picker, the pending file stays on the desktop so you can retry. Each pending file is limited to 10 MiB (10,485,760 bytes) and is cleared when the server stops.
