# CloudClip

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

## Static product website

The main `cclip.cc` website explains the CloudClip apps, local pairing, existing cloud sync, and planned features. It is plain HTML and CSS with no Firebase, account, database, or API dependency. It does not store clips or perform synchronization itself. Android pairs directly with macOS and Windows on a reachable local network without a cloud account; the older regional cloud sync flow remains account based.

Build and host the contents of `app/dist` on any static host:

```sh
cd app
npm run build:web
```

For local preview, run a static file server from `app/dist` (for example, `python -m http.server 8000`). To publish to the configured Cloudflare Worker, run `npm run cf:deploy` from `app` with Wrangler authentication. The Worker serves static assets and the existing macOS download; no environment variables are needed for the product website.

The Expo app and backend remain in the repository for their separate releases. The paragraphs below describe those application features rather than the static product website.

CloudClip is a quiet place to keep useful text and share it across devices. Android, macOS and Windows apps are available in the [latest GitHub Release](https://github.com/sivab193/cloudclip/releases/latest). The regional web app provides account-based encrypted text sync and expiring sharing links. iOS and Linux releases remain on the roadmap.

The website has an [About page](https://cclip.cc/about), a [privacy policy](https://cclip.cc/privacy), and an account-free sharing flow. CloudClip is built in the open by [siv19.dev](https://siv19.dev/); the site footer also links to [GitHub](https://github.com/sivab193), [LinkedIn](https://www.linkedin.com/in/sivab193/), and [Instagram](https://www.instagram.com/siv19.dev/). The source repository is [sivab193/cloudclip](https://github.com/sivab193/cloudclip).

Anyone can create a client-side encrypted, expiring text link without registering. Anonymous shares are rate-limited, can expire after 10 minutes, 1 hour, 24 hours, or 7 days, and are not attached to an account history. Signed-in owners can also choose 30 days and change an active link's expiry later.

Every new share has a four-character uppercase alphanumeric code (for example, `A7K2`) and a short URL such as `https://us.cclip.cc/s/A7K2`. Either is enough to open the clip. The text is encrypted in the client; the backend stores the decryption token encrypted at rest so it can recover it for tightly rate-limited code lookups. Personal clipboard sync uses a separate end-to-end encryption design whose key is not held by the backend.

Regional clipboard content is encrypted on the client. Automatic clipboard access is opt-in and runs only while the web/mobile app is visible. The macOS and Windows utilities retain text and image history locally, capture screen regions and work offline. They never upload local history automatically. Direct LAN text sync uses HTTP with a pairing token. Use a trusted private network.

## Android and desktop features

- **Shared clipboard history.** Pair Android and desktop by scanning the desktop QR, or enter its URL and pairing token in Settings. History refreshes while the app is open. Enable automatic clipboard sync in Settings to upload the latest local copy and copy new desktop text into Android’s clipboard.
- **CloudClip Keyboard.** The Android app includes an optional system keyboard with a clipboard suggestion row, one-tap paste, a scrolling strip and full history grid. Recent and prefix-matching clips refresh while the keyboard is visible. Suggestions can be hidden; private and password fields suppress them. Long-press alternatives, number and emoji rows, cursor controls, and light/dark themes are built in.
- **Encrypted file transfer.** Share text, photos, and files to CloudClip from the Android share sheet. Files up to 10 MiB stay in shared desktop history for repeated downloads across server restarts, up to 100 files / 200 MiB. File contents and names are AES-256-GCM encrypted in transit. Failed shares remain in a local retryable inbox.
- **Single Android APK.** The keyboard and file transfer are part of the same CloudClip app. [Download the latest Android release](https://github.com/sivab193/cloudclip/releases/latest/download/CloudClip-LAN-android.apk) and see the [Android pairing and keyboard guide](docs/ANDROID-LAN-APK.md).

The web interface supports light and dark appearance. It follows the device theme until a visitor uses the header toggle, then remembers that choice. The current logo, colors, and component guidance are documented in [DESIGN.md](DESIGN.md).

## How the regional deployment works

The regional Expo web flow remembers a visitor's last selected region and lets the visitor select an available region. The static `cclip.cc` product website links to the regional web app and native downloads.

- India: Mumbai deployment — coming soon and not currently selectable
- United States: `us.cclip.cc` → `api-us.cclip.cc` → US backend → N. Virginia MongoDB cluster

Each backend runs as a Docker container beside Redis. Redis backs distributed rate limiting and Socket.IO event delivery. Regional data stays in that region's MongoDB cluster; the clusters are intentionally independent rather than cross-region replicas.

The same Firebase sign-in works in both regions, but regional profiles, encryption keys, clips and shared links are separate. Deleting an account in one region currently removes the shared sign-in and only that region’s database records; contact support before deletion if you used both regions so the other records can also be removed. Cross-region deletion coordination is still pending.

The public API hostnames are connected with Cloudflare Tunnel. A `cloudflared` container creates an outbound encrypted connection to Cloudflare, so the home server does not need an inbound port exposed on the router. Cloudflare terminates HTTPS for `api.<region>.cclip.cc` and forwards requests through that tunnel to `http://backend:3000` on the private Docker network.

MongoDB URLs, tunnel tokens, and `SHARE_TOKEN_ENCRYPTION_KEY` belong only in the ignored `backend/.env` file on the corresponding server. They must never be committed, embedded into an image, or added to the frontend/Vercel environment. Keep the share-token key stable within a region while links are active.

## Run locally

Use Node 22.13 or newer (the repository and CI use Node 22).

```sh
cd backend
npm ci
cp .env.example .env
npm run dev
```

In another terminal:

```sh
cd app
npm ci
cp .env.example .env
npm start
```

Fill in the environment files before starting. A phone needs a reachable LAN API address during development; a release needs a public HTTPS origin.

## Verify

```sh
cd backend
npm run build
npm test -- --runInBand
```

```sh
cd app
npm run typecheck
npm test -- --runInBand
npx expo-doctor
npm run check:release
npm run build:web
```

## Build an installable Android APK

CloudClip for Android is distributed as one signed universal APK with the system keyboard included. [Download the latest Android app](https://github.com/sivab193/cloudclip/releases/latest/download/CloudClip-LAN-android.apk). The GitHub Release workflow builds it alongside the desktop installers for a new versioned release. See [Android release APK](docs/ANDROID-LAN-APK.md) for signing and build instructions.

## Run the desktop app locally

```sh
cd desktop
npm ci
npm test
npm run check
npm start
```

See the [desktop development and packaging guide](desktop/README.md) for local storage, keyboard shortcuts, and macOS and Windows builds.

## Architecture and release

- [Verified release status and remaining blockers](docs/RELEASE-READINESS.md)
- [Architecture decisions and boundaries](docs/ARCHITECTURE.md)
- [API contract](docs/API.md)
- [Development guide](docs/DEVELOPMENT.md)
- [Deployment and rollback](docs/deployment.md)
- [Google Play submission and device checklist](docs/store-submission.md)

The app uses Expo SDK 57 / React Native 0.86. REST owns durable writes; Socket.IO delivers live notifications. Each regional Node backend runs behind Caddy, with MongoDB for persistence, Firebase Authentication for identity, Redis for shared rate limits and events, and an optional Cloudflare Tunnel sidecar for private ingress.

A passing source check is not a Play approval: the signed bundle, production deployment, device tests and Play Console declarations must also be verified.

## License

CloudClip's source code is available under the [MIT License](LICENSE). You may use, modify, and redistribute it, including commercially, provided you retain the copyright and license notices. Third-party dependencies and bundled assets retain their respective licenses.
