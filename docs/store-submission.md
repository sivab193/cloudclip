# CloudClip store submission

CloudClip's Android store build uses the same `com.cloudclip` application, LAN pairing, keyboard and encrypted file transfer as the GitHub APK. The Windows store build uses the Electron desktop app in an MSIX package. Both are built without publishing automatically.

## Submission status (2026-12-27)

**Google Play** (package `com.cloudclip`, personal developer account): the Play build is LAN-pairing only — no Firebase account sign-in, no server-side share links. "Finish setting up your app" is complete: privacy policy, sign-in details, ads, content rating (IARC, All Other App Types, rated Everyone/3+/all ages), target audience (13-15, 16-17, 18+), Data safety (collects "Files and docs" and "Other user-generated content" only, not shared with third parties, not encrypted in transit — LAN HTTP, no account creation), and the default store listing (name, descriptions, app icon, feature graphic and four phone screenshots from `app/.expo/store-test/`) are all saved. Closed testing has countries/regions and testers selected and a release created; confirming and sending that release to Google for review, then accumulating 12 opted-in testers over 14 days, remain before production access can be requested. The developer account also has an outstanding "Declare your trader status" action item (due February 2027).

**Microsoft Store**: the Windows MSIX build uses the reserved Partner Center product identity (not the placeholder test identity). The listing was submitted to Partner Center on 2026-12-27 using the authentic captured screenshots in `desktop/dist/store/`; it is awaiting Microsoft certification.

## Build artifacts

Run **Build Release Apps** in GitHub Actions on `main`, with `tag=main` and `store_packages=true`. Download the `CloudClip-Google-Play-AAB`, `CloudClip-LAN-android` and `CloudClip-Windows-MSIX` artifacts. The AAB and APK share the same release signing key and version code. The APK is useful for device testing. Play will sign distributed APKs using the app signing key selected during onboarding.

Before the first Play release, verify that `com.cloudclip` is available and decide whether to import the existing GitHub APK signing key into Play App Signing. This preserves the ability to update existing sideload installations. If Play already has an upload key, confirm the bundle certificate matches it before uploading. Keep signing material in secure console or CI secret storage.

For Windows, CloudClip - Clipboard Sync is reserved in [Partner Center](https://partner.microsoft.com/en-us/dashboard/products/9NM61J76HDS7/overview). Copy the exact Product identity values into GitHub Actions repository variables `STORE_IDENTITY_NAME`, `STORE_PUBLISHER` and `STORE_PUBLISHER_DISPLAY_NAME`, and set `STORE_DISPLAY_NAME` to the reserved name. If all identity values are absent, the build produces a clearly named test MSIX with an example identity. Only the package with the confirmed Partner Center identity is eligible for submission. Microsoft signs the MSIX after certification at no additional code-signing cost. The local `npm run build:store` command requires Windows SDK MakeAppx.

## Google Play listing draft

App name: **CloudClip — Clipboard Sync**

Short description: **Access shared clipboard history and transfer encrypted files to your desktop.**

CloudClip connects Android to your paired CloudClip desktop on your local network. Save and browse shared text, paste recent clips from the optional CloudClip Keyboard, and send or receive files using a separate encryption code. The keyboard provides recent clipboard history and suggestions while typing. It does not upload your typed text. Pair only on a trusted private network. No account is needed for LAN pairing. The desktop companion is available at https://cclip.cc.

Category: Productivity. Support: sivaganesh1903@gmail.com. Privacy policy: https://cclip.cc/privacy (confirm it describes this release before submission).

## Verification and owner approvals

Build [52137796779](https://github.com/sivab193/cloudclip/actions/runs/52137796779) produced CloudClip 1.3.2 / Android versionCode 100014. Android CI passed 79 tests and desktop CI passed 7. The AAB passed bundletool validation, JAR signature verification, 16 KB package alignment and inspection of all 44 64-bit ELF libraries. The APK passed signature and zip alignment checks and upgraded the existing emulator installation. Device-specific AAB splits installed on a fresh API 35 x86_64 emulator with a local test signing key. LAN pairing, shared keyboard suggestions, pasting a shared clip in another app and private-field suppression were verified against the desktop local-server test fixture. The actual Windows MSIX built and extracted successfully, but Windows rejected the unsigned test identity package (0x800B0100). A later build used the reserved Partner Center product identity, and that listing was submitted for certification on 2026-12-27 (see Submission status above).

- Confirm package name, version code, target API, native 16 KB alignment, and upload key certificate in the AAB. Use bundletool to validate and test Play-style split APKs on a device.
- Exercise fresh install, upgrade, LAN pairing, keyboard activation and suggestions, password-field privacy, clipboard history add/delete, and encrypted file transfer in both directions, including canceled saves and size limits.
- Verify Windows MSIX manifest and payload, install a Store-signed test package, and exercise tray, clipboard monitoring, global shortcuts, local server, file transfer and startup behavior.
- Google Play's content rating, Data safety, target audience and default store listing (including real phone screenshots) are complete for the LAN-only build — see Submission status above. Still pending: confirming and sending the closed-testing release for review, reaching 12 opted-in closed testers for 14 days, and applying for production access.
- Microsoft Partner Center submission is in for certification; watch for certification feedback and respond to any requested changes.
- Obtain owner approval before making either app public. Play closed testing and the Microsoft Store certification review should both complete before production rollout.

Official references: [Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756), [Android app bundle testing](https://developer.android.com/guide/app-bundle/test), [Microsoft Store readiness](https://learn.microsoft.com/en-us/windows/apps/publish/store-readiness-checklist), [MSIX signing](https://learn.microsoft.com/en-us/windows/msix/package/signing-package-overview).
