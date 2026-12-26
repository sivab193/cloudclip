# CloudClip

## Static product website

The main `cclip.cc` website explains the CloudClip apps, local pairing, existing cloud sync, and planned features. It is plain HTML and CSS with no Firebase, account, database, or API dependency. It does not store clips or perform synchronization itself. The Android and macOS apps can pair directly on a reachable local network without a cloud account; the older regional cloud sync flow remains account based.

Build and host the contents of `app/dist` on any static host:

```sh
cd app
npm run build:web
```

For local preview, run a static file server from `app/dist` (for example, `python -m http.server 8000`). To publish to the configured Cloudflare Worker, run `npm run cf:deploy` from `app` with Wrangler authentication. The Worker serves static assets and the existing macOS download; no environment variables are needed for the product website.

The Expo app and backend remain in the repository for their separate releases. The paragraphs below describe those application features rather than the static product website.

CloudClip is a quiet place to keep useful text and share it through private, expiring links. The [web app](https://cclip.cc) is available now. Local-first macOS and Windows apps are available in [`desktop/`](desktop/README.md); download builds from the [latest GitHub Release](https://github.com/sivab193/cloudclip/releases/latest). iOS and Linux apps remain on the roadmap.

The website has an [About page](https://cclip.cc/about), a [privacy policy](https://cclip.cc/privacy), and an account-free sharing flow. CloudClip is built in the open by [siv19.dev](https://siv19.dev/); the site footer also links to [GitHub](https://github.com/sivab193), [LinkedIn](https://www.linkedin.com/in/sivab193/), and [Instagram](https://www.instagram.com/siv19.dev/). The source repository is [sivab193/cloudclip](https://github.com/sivab193/cloudclip).

Anyone can create a client-side encrypted, expiring text link without registering. Anonymous shares are rate-limited, can expire after 10 minutes, 1 hour, 24 hours, or 7 days, and are not attached to an account history. Signed-in owners can also choose 30 days and change an active link's expiry later.

Every new share has a four-character uppercase alphanumeric code (for example, `A7K2`) and a short URL such as `https://us.cclip.cc/s/A7K2`. Either is enough to open the clip. The text is encrypted in the client; the backend stores the decryption token encrypted at rest so it can recover it for tightly rate-limited code lookups. Personal clipboard sync uses a separate end-to-end encryption design whose key is not held by the backend.

Clipboard content is encrypted on the client. Automatic clipboard access is opt-in and runs only while the web/mobile app is visible. Encrypted file transfer, a custom CloudClip keyboard, other native apps and a user-friendly self-hosted edition are coming soon. The macOS utility can retain text and image clipboard history locally while it runs, capture screen regions, and work fully offline. It never uploads local history automatically; cloud storage remains text-only and user-initiated.

The web interface supports light and dark appearance. It follows the device theme until a visitor uses the header toggle, then remembers that choice. The current logo, colors, and component guidance are documented in [DESIGN.md](DESIGN.md).

## How the regional deployment works

`cclip.cc` is the public gateway. It remembers a visitor's last selected region and returns them there on later visits. For a new visitor, the region selector uses Vercel's approximate IP-location headers to recommend the nearest region that is currently available; the visitor can choose another live region before continuing.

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
