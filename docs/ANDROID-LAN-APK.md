# Android LAN APK

This build pairs directly with CloudClip Desktop on macOS or Windows. Clipboard text is kept in the desktop app's local history. The phone and computer must be on a network where they can reach each other. No CloudClip cloud API, Play Console, or Play service-account key is needed.

## Build

From `app/`, install dependencies with `npm ci`, install Android SDK and JDK 17, then build the `lan` profile on your computer:

```sh
JAVA_HOME=/path/to/jdk17 eas build --platform android --profile lan --local --output ./CloudClip-LAN.apk
```

If the system drive is short on space, set `EAS_LOCAL_BUILD_WORKINGDIR` and `TMPDIR` to folders **outside the repository** on a drive with several gigabytes free before running the build.

The profile generates an installable APK. Its Android package is `com.cloudclip`, so uninstall an existing CloudClip Android install first if it uses a different signing key. EAS retrieves the project's existing Android signing credential and preview Firebase public configuration during setup, but the LAN app does not require a CloudClip cloud backend for clipboard sync. The APK permits cleartext HTTP for the desktop LAN connection. Do not use this build on untrusted Wi-Fi.

## Connect

1. Open CloudClip Desktop on the Mac or Windows PC. Under **Local network sync**, select **Start local server**.
2. Keep the desktop app running. Allow its chosen port through the macOS or Windows firewall if prompted.
3. Install and open the APK on Android. Enter the **Server URL** and **Pairing token** shown by the desktop app, then select **Connect locally**.
4. Reopen Android CloudClip once after pairing. The history screen can save, copy, and delete desktop clips. The **Desktop connection** card lets you change computers later.

The local server uses HTTP with a bearer pairing token. Text is not end-to-end encrypted over this LAN connection. Only use a trusted private network. The Android app keeps the server URL and token in its app storage; clearing the Android app's data removes them. Stop the desktop server when pairing is no longer needed.
