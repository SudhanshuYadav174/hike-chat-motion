# Hike Messenger

React, Vite, Express and standard PostgreSQL. One Node process serves the compiled UI and the API on the same origin. The application runs without a Supabase account. The original SQL history under `supabase/` is reference material only.

## Run

Use Node 24, npm and an empty PostgreSQL 17+ database. Copy `.env.example` to `.env`, set `DATABASE_URL` to your private database URL, configure email verification below, then run

```sh
npm ci
npm run build
npm start
```

Open http://localhost:3000. For hot reload, keep the API on port 3000 and run `npm run dev` in a second terminal. Open http://localhost:8080. The Vite proxy forwards /api. The server creates tables on startup with `server/schema.sql`. Use a dedicated database and a role allowed to create those tables.

Create accounts in two browser profiles, choose **New chat**, search by username and send a request. Accept under **Friend requests** in the second profile. Enter sends a message and Shift+Enter adds a line break.

## Group chats

Choose **Chats → New group**, enter a name, select at least two friends who have set up encrypted chats and click **Create group**. A group can have up to 32 people including you. Open **Group info** to see members, add friends as the admin or leave. When the admin leaves, the longest-standing remaining member becomes admin. The last person leaving deletes the group.

Group text, emoji and built-in stickers use a separate encrypted copy per member. Group names, membership, sender IDs, timestamps and read positions remain visible to the server. Members can only fetch messages sent since they last joined. Blocking stops future messages between the pair in shared groups, but both remain visible in the member list. Calls, uploads and personal stickers are available in direct chats only.

## Email verification

Set `NEON_AUTH_URL` to the Managed Better Auth base URL ending in `/auth`. Set `APP_ORIGIN` to the app origin without a trailing slash and allow it under trusted domains. Enable email signup and sign-in with OTP verification. See the [Neon email OTP guide](https://neon.com/docs/auth/guides/plugins/email-otp). Shared email delivery has limits. Configure your own SMTP provider with Neon for larger deployments.

Hike checks the password first on sign-in. A pending request binds the account or pending signup to a temporary HttpOnly cookie. The server asks Neon to email a six-digit code. Verification requires a matching verified email from the provider. Hike never returns provider tokens to the client. Pending requests expire in five minutes, allow five attempts and have a one-minute resend cooldown. No account is created in Hike until verification succeeds. Existing sessions remain valid. Google OAuth uses Google's verified email separately.

## Private chats and recovery

Open Hike over HTTPS or localhost. Refresh older tabs after updating. Both friends must open the new version once before sending. The browser creates a chat identity on first use. Save **My profile → Privacy → Show recovery code** in a password manager right away. Never share this code. On a new browser, sign in and enter it to unlock the same chats. Losing all linked browsers and the code permanently locks you out of these chats. Email verification cannot restore the encryption key.

Use trusted browser profiles only. Signing out clears the session but leaves the recovery code, saved stickers and contact key pins in browser storage. To remove them, first back up the recovery code somewhere safe, sign out, then clear site data. Personal stickers do not sync between devices.

- New one-to-one messages, sticker choices, reaction values, attachment names, file bytes and voice notes are encrypted and decrypted in the browser. Previews and chat search run locally. Load earlier pages to search more history. Messages predating the change and historical imports remain readable on the server and are labelled **Unencrypted**. Old reactions also remain readable.
- The server still handles profiles, contacts, public keys, sender and recipient IDs, times, message sizes, attachment presence, reply references, reaction events, presence, read state and call signaling. Calls use WebRTC separately.
- Compare the **Chat safety code** in contact details with your friend in person or via a trusted channel before sharing anything sensitive. Do not proceed if the codes differ. Each browser pins a contact's key on first use. A mismatch blocks sending. A new browser must establish trust again.
- The browser uses Web Crypto with P-256 ECDH, HKDF-SHA-256 and AES-256-GCM. The key derivation and authenticated context bind the participants, direction, message ID, payload purpose and applicable reply reference. A random 256-bit recovery code encrypts the private key backup locally before upload. The server stores the encrypted backup and public key. There is no automatic key rotation or forward secrecy. A compromised private key can expose past chats. This implementation relies on trusted app delivery and devices and has not had an independent security audit.

## Chat and calls

- Select the smile icon for searchable native emoji or the **Stickers** tab for 36 original stickers in Classic, Desi and Buddies. Use **Mine → Add stickers** for saved WebP, PNG or GIF images up to 1 MiB and 2048 × 2048 each. **Save sticker** adds a received custom sticker to Mine. Keep up to 48 in this browser.
- **My profile → Privacy** lets you hide online, last seen and typing from friends together. Last seen reflects the last connection, so abrupt disconnects can delay updates. A separate switch controls read receipts for newly read messages. Both settings start enabled.
- Select the arrow beside a message to react. Repeat the same reaction to clear it.
- Use the microphone next to an empty composer to record up to one minute. Stop, then send or discard. Audio formats depend on browser support. Voice notes share the attachment size limit.
- Both friends need Hike open. Select the phone or camera in the conversation header. Only the first tab to answer receives the offer. Ringing expires after 35 seconds. Browser permissions and autoplay policies apply. Blocking or removing a friend ends the call. No background push notifications are configured.
- WebRTC uses Google STUN for direct connections. Participants may learn each other's network addresses. Signaling uses authenticated, tab-specific events in one server process. Media is not recorded by Hike. For restrictive networks, configure a TURN relay supporting shared-secret credentials. Set `TURN_URLS` to comma-separated TURN URLs and `TURN_SECRET` to the server-only shared secret. Clients receive temporary credentials. Test on separate Wi-Fi and mobile networks.

## Hosting

Use a Node web service, with the repository branch containing this server. A static hosting service cannot run the API. Keep the old static site on its original commit until you have planned a cutover. Merging to an auto-deployed static site without changing its hosting will break login.

- Build with `npm ci --include=dev && npm run build`. Start with `npm start`. Set `NODE_VERSION=24`, `NODE_ENV=production` and the secret `DATABASE_URL` on the server. Use HTTPS, a TLS-verified PostgreSQL URL and health check `/healthz`. This liveness endpoint does not query the database on idle health checks.
- On Render and Neon free plans the web service and database may sleep. Visitors trigger startup automatically within plan limits. Watch shared monthly usage, network and storage quotas.
- The app stores sessions in PostgreSQL. Live presence and SSE notifications use a single process. For multiple instances, add shared pub/sub, presence and rate limiting. Session cookies are HttpOnly and expire in 30 days. Email signup and password login require verification before a new session is issued. Password recovery is not configured.
- Attachments (5 MiB each) and avatars (2 MiB) live in PostgreSQL, never on ephemeral disk. New uploads stop at an approximate database size of 350 MiB by default. Adjust `MAX_DATABASE_MB` to your plan. Add object storage and per-account quotas before large-scale use.
- Optional Google sign-in requires `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `APP_ORIGIN` with no trailing slash. Register `APP_ORIGIN/api/auth/google/callback` as a redirect URI in the Google console, replacing APP_ORIGIN with the public origin. Existing Google identities are matched by provider subject. Accounts are never silently linked by email.
- Do not put server credentials in Vite variables, the repository or chat.

## Import an existing Supabase project

Run the importer from a trusted machine. It needs the original Postgres connection (direct or session pooler) with read access to auth.users, auth.identities and public tables. A browser anon key is insufficient. Use a temporary, private environment file or shell variables. Do not set the source URL on the web service.

1. Back up both databases and storage. Use a fresh destination for the first rehearsal. Set `SOURCE_DATABASE_URL` to the old connection and `DATABASE_URL` to the new connection. The repository's original project reference is the default for storage. For a different source set `SOURCE_PROJECT_REF`.
2. Run `npm run import`. The default dry run reads a consistent, read-only source snapshot, downloads referenced media from the original public buckets, checks constraints on the target and rolls back. Review counts, disabled accounts, any errors, and available storage.
3. Before the final pass, stop writes on both versions and repeat the dry run. Resolve any conflicting account IDs, usernames or emails manually. The importer will abort instead of overwriting existing accounts. Run `npm run import -- --apply` once to commit. A repeated import of the same accounts will fail and roll back.
4. Verify account and message totals, sign-in, history, downloads and replies with consenting test users. Remove source credentials. Keep the old project and backups until validation is complete. If validation fails, keep the previous app active and restore the destination backup before retrying.

The import preserves user IDs, compatible bcrypt hashes, Google IDs, profiles, blocks, active friendships, pending invitations, message IDs, dates, replies and available attachments. Banned, deleted, unconfirmed and unsupported-login accounts remain disabled pending review. Old sessions must sign in again. Direct conversations between the same pair share one timeline. Historical messages are marked seen. Deleted content is omitted. Empty conversations, rejected requests, obsolete invitations, unrelated storage objects and Supabase-specific policies are not imported. Unsupported group histories, inaccessible media and identity conflicts stop the transaction. The script is for this project's schema and modest data volumes.

## Checks

Run `npm run typecheck`, `npm run lint`, `npm audit` and `npm run build`. For `npm test`, set `TEST_DATABASE_URL` to a **new disposable local database**. The integration tests create sample users and a synthetic legacy schema. They skip if the variable is absent. Never point tests at a live project. Use a fresh disposable database on each run.
