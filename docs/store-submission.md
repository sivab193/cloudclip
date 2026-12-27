# CloudClip store submission

CloudClip's Android store build uses the same `com.cloudclip` application, LAN pairing, keyboard and encrypted file transfer as the GitHub APK. The Windows store build uses the Electron desktop app in an MSIX package. Both are built without publishing automatically.

## Build artifacts

Run **Build Release Apps** in GitHub Actions on `main`, with `tag=main` and `store_packages=true`. Download the `CloudClip-Google-Play-AAB`, `CloudClip-LAN-android` and `CloudClip-Windows-MSIX` artifacts. The AAB and APK share the same release signing key and version code. The APK is useful for device testing. Play will sign distributed APKs using the app signing key selected during onboarding.

Before the first Play release, verify that `com.cloudclip` is available and decide whether to import the existing GitHub APK signing key into Play App Signing. This preserves the ability to update existing sideload installations. If Play already has an upload key, confirm the bundle certificate matches it before uploading. Keep signing material in secure console or CI secret storage.

For Windows, reserve CloudClip in [Partner Center](https://partner.microsoft.com/dashboard), then copy the exact Product identity values into GitHub Actions repository variables `STORE_IDENTITY_NAME`, `STORE_PUBLISHER` and `STORE_PUBLISHER_DISPLAY_NAME`. If all are absent, the build produces a clearly named test MSIX with an example identity. Only the package with the confirmed Partner Center identity is eligible for submission. Microsoft signs the MSIX after certification at no additional code-signing cost. The local `npm run build:store` command requires Windows SDK MakeAppx.

## Google Play listing draft

App name: **CloudClip — Clipboard Sync**

Short description: **Access shared clipboard history and transfer encrypted files to your desktop.**

CloudClip connects Android to your paired CloudClip desktop on your local network. Save and browse shared text, paste recent clips from the optional CloudClip Keyboard, and send or receive files using a separate encryption code. The keyboard provides recent clipboard history and suggestions while typing. It does not upload your typed text. Pair only on a trusted private network. No account is needed for LAN pairing. The desktop companion is available at https://cclip.cc.

Category: Productivity. Support: sivaganesh1903@gmail.com. Privacy policy: https://cclip.cc/privacy (confirm it describes this release before submission).

## Verification and owner approvals

- Confirm package name, version code, target API, native 16 KB alignment, and upload key certificate in the AAB. Use bundletool to validate and test Play-style split APKs on a device.
- Exercise fresh install, upgrade, LAN pairing, keyboard activation and suggestions, password-field privacy, clipboard history add/delete, and encrypted file transfer in both directions, including canceled saves and size limits.
- Verify Windows MSIX manifest and payload, install a Store-signed test package, and exercise tray, clipboard monitoring, global shortcuts, local server, file transfer and startup behavior.
- Add actual screenshots of the mobile app/keyboard and desktop. Review the listing and privacy policy for LAN clipboard access, local text transport, encrypted files, keyboard behavior and any telemetry. Complete Google Play Data safety, content rating, ads, app access and applicable closed testing requirements based on the actual build. The previous regional cloud app questionnaire must be reviewed for the LAN product.
- In Microsoft Partner Center, complete identity verification, full-trust capability justification, listing, age rating, privacy and certification details.
- Obtain owner approval before sending either app to review or making it public. Play internal testing and Microsoft Store private testing should precede production rollout.

Official references: [Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756), [Android app bundle testing](https://developer.android.com/guide/app-bundle/test), [Microsoft Store readiness](https://learn.microsoft.com/en-us/windows/apps/publish/store-readiness-checklist), [MSIX signing](https://learn.microsoft.com/en-us/windows/msix/package/signing-package-overview).
