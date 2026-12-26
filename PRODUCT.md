# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

## Users

People who move short-lived text—links, commands, notes, credentials, and ideas—between devices or share it with another person without wanting a heavyweight workspace.

Shared clips use a four-character uppercase alphanumeric code. The code or its short URL opens the clip; the client encrypts the text and the backend protects the recovery token with server-side encryption at rest.

## Product Purpose

CloudClip provides a private encrypted clipboard stream and expiring encrypted sharing links. Success means moving a useful fragment between contexts quickly while preserving user control and privacy.

## Positioning

CloudClip combines a lightweight personal clipboard stream with client-side encryption, region selection, and account-free expiring links. It is designed for continuity rather than permanent document storage.

## Operating Context

The public product website links to the regional web app and GitHub releases. The regional web app supports geographic region selection before sign-in or opening a shared clip. Local-first macOS and Windows apps provide text/image history and user-initiated screen capture. Android pairs directly with a desktop and includes shared clipboard access, an optional system keyboard and encrypted file transfer. iOS and Linux releases and self-hosting remain planned capabilities.

## Capabilities and Constraints

- Text clips are supported today, including account-free encrypted sharing.
- Regional clipboard content is encrypted on the client before upload. Local clipboard text uses a token-authenticated HTTP connection on a trusted private network.
- Expiring encrypted links can be opened without an account using a short link or four-character code.
- Expiry choices range from 10 minutes to 7 days anonymously and 30 days for signed-in users; signed-in owners can change an active link's expiry.
- The US region is available today. The independent India deployment is coming soon.
- Both desktop apps can monitor the local clipboard while running and retain captures locally. Their paired Android app provides text sync, and encrypted file transfer in both directions up to 10 MiB per file using a separate code.
- CloudClip Keyboard is included in the single Android APK. Its clipboard suggestion row offers recent and context-matching shared text, a full history grid and scrolling strip. Suggestions are hidden in private/password fields and can be disabled by the user. Text around the cursor is used only locally and transiently for ranking.

## Brand Commitments

The product name is CloudClip. Its visual direction is calm and trustworthy: warm off-white and deep ink surfaces, a restrained violet action color, plain-language copy, and a simplified cloud/clip mark. Light and dark themes receive equal design attention. Product examples must be clearly labeled as examples.

## Evidence on Hand

The working application, regional deployment code, tests, and product logo are present in this repository. There are no customer testimonials, public performance benchmarks, or third-party audit claims to present.

## Product Principles

- Privacy and deployment claims must remain technically honest.
- The fastest useful path should stay visually and operationally obvious.
- Planned features must be distinguishable from working features.
- Regional choice is part of trust, not an infrastructure detail hidden from users.

## Accessibility & Inclusion

Interactive controls require keyboard support, visible focus, meaningful labels, sufficient contrast, and touch targets suitable for mobile use.
