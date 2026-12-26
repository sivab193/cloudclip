# Repository guide

CloudClip consists of an Expo SDK 57 app (`app/`), a native Android keyboard module, an Electron Windows/macOS app (`desktop/`), a static product website (`app/web/`), and an Express 5 / Socket.io / MongoDB regional API (`backend/`). Firebase Authentication supplies regional user identity. The desktop-paired Android release does not require a cloud account.

Use [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) as the architecture authority. The GitHub Android APK includes text history, an optional system keyboard with shared clipboard suggestions and encrypted LAN file transfer up to 10 MiB. Regional cloud sync supports text with opt-in foreground clipboard access; REST performs durable writes and Socket.io sends notifications. Desktop local storage, clipboard monitoring, direct local sync and file transfer are independent of the regional API.

Run the commands in [README.md](README.md) before a release. The app, desktop and backend package lockfiles are committed. Create a new versioned GitHub release with the single signed universal Android APK and matching desktop installers using the [release workflow](docs/ANDROID-LAN-APK.md). Never commit environment files, signing keys or Play service-account credentials.

Each regional deployment uses one Node process. Redis supports rate limiting and event routing; user mutation serialization remains process-local, so additional replicas require distributed coordination. The Android keyboard fetches shared history only while its previews are open and uses a transient local cursor prefix for ranking; typed text is never stored or synchronized.
