# API contract

## Desktop local API

The desktop local server uses the address and port displayed in Settings. Its default port is 8765, and it must be explicitly started. JSON responses disable caching. The following endpoints belong to the direct Android and desktop flow, independent of the regional API.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | /health | Server availability |
| GET | /clips | Up to 100 recent text clips; bearer pairing token required |
| POST | /clips | Save `{text, deviceName?}`; bearer pairing token required |
| DELETE | /clips/:id | Delete one text clip; bearer pairing token required |
| DELETE | /clips | Clear text history; bearer pairing token required |
| GET | /files | Fetch pending encrypted desktop file and receipt ID; 404 if empty |
| POST | /files | Accept an encrypted mobile file; 409 if an incoming file is pending |
| DELETE | /files | Confirm receipt using `X-File-Id`; 409 for a stale ID |

File routes require `Authorization: Bearer <hex SHA-256 of the decoded file transfer code>`. The JSON envelope contains Base64 `nonce` and `wrapped` fields for AES-256-GCM; the encrypted payload includes `name`, Base64 `data`, and `direction`. A file can be at most 10 MiB, and an upload body at most 19 MiB. Desktop restart clears pending files and replaces the file key. The Android keyboard reads `/clips` on demand and every 15 seconds while its suggestions or history are visible.

## Regional cloud API

Regional bases are `https://api.in.cclip.cc/api` and `https://api-us.cclip.cc/api`. A user selects one region and all of that account session's requests remain in it. Authenticated routes require `Authorization: Bearer <Firebase ID token>`. Error bodies use `{error: string}`; validation errors can include details. Responses are `Cache-Control: no-store`.

| Method | Path | Behavior |
| --- | --- | --- |
| POST | /users/sync | Upsert profile; optional name; email from token |
| GET | /users/me | Current profile |
| GET | /users/me/keys | Wrapped keys; 404 when no keys exist |
| PUT | /users/me/keys | Compare-and-set using next keyVersion; 409 on conflict |
| DELETE | /users/me/keys | Recent login required; delete encrypted data and key envelopes |
| DELETE | /users/me | Recent login required; delete account and its data |
| GET | /devices | User's registered installation labels |
| POST | /devices | Upsert deviceId, deviceName, os scoped to owner |
| DELETE | /devices/:deviceId | Remove a label, not a Firebase session |
| GET | /clipboards?limit=50 | Newest entries; limit clamped to 1–100 |
| POST | /clipboards | deviceId, deviceName, encrypted content, optional UUID requestId |
| DELETE | /clipboards/:id | Owner-scoped deletion |
| DELETE | /clipboards | Delete all user's clipboard entries |
| GET | /shared | User's nonexpired links |
| POST | /shared | Client-encrypted content, 4-character code, share token, optional owner-wrapped token, ttlMinutes 10–43200 |
| POST | /shared/anonymous | Account-free encrypted share, ttlMinutes 10–10080 |
| PATCH | /shared/:id/expiry | Signed-in owner resets an active link expiry, ttlMinutes 10–43200 |
| GET | /shared/:code | Public ciphertext, recovered share token, and dates; no owner metadata |
| DELETE | /shared/:id | Owner-scoped link deletion |
| DELETE | /shared | Remove all user's links |

JSON requests are capped at 256 KB; content at 200,000 characters. Invalid MongoDB IDs return 400, missing owner-scoped records return 404. HTTP throttling is 300 requests/15 minutes/IP; public lookup additionally allows 10/15 minutes/IP. The global limiter uses Redis when configured; the tighter route-specific limits are process-local.

Clipboard/share creation accepts `keyId`: the UUID of the unlocked account key, or explicit null for a legacy key without an ID. A mismatched or removed key returns 412; unlock again instead of retrying old ciphertext. Omission is accepted only for backward compatibility with installed clients. UUID `requestId` provides clipboard-create retry deduplication per owner.

Socket handshake: `auth: {token}`. Notifications: `clipboard:new` (document), `clipboard:deleted` (`{id}`), `clipboard:cleared`, `encryption:reset`. `auth:refresh` precedes server disconnect so the client can reconnect with a fresh token.

Compatibility socket writes: `clipboard:create`, `clipboard:delete`, `clipboard:clearAll`. Acknowledgements use `{ok, error?, clipboard?, id?}`. New clients use REST writes.

`GET /health` is outside the API prefix and reports MongoDB connection readiness. It does not verify DNS, the web app, account creation or signing.
