# Hike Messenger

React, Vite, Express and standard PostgreSQL. One Node process serves the compiled UI and the API on the same origin. The application runs without a Supabase account. The original SQL history under `supabase/` is reference material only.

## Run

Use Node 24, npm and an empty PostgreSQL 17+ database. Copy `.env.example` to `.env`, set `DATABASE_URL` to your private database URL, then run

```sh
npm ci
npm run build
npm start
```

Open http://localhost:3000. For hot reload, keep the API on port 3000 and run `npm run dev` in a second terminal. Open http://localhost:8080. The Vite proxy forwards /api. The server creates tables on startup with `server/schema.sql`. Use a dedicated database and a role allowed to create those tables.

Create accounts in two browser profiles, choose **New chat**, search by username and send a request. Accept under **Friend requests** in the second profile. Enter sends a message and Shift+Enter adds a line break.

## Hosting

Use a Node web service, with the repository branch containing this server. A static hosting service cannot run the API. Keep the old static site on its original commit until you have planned a cutover. Merging to an auto-deployed static site without changing its hosting will break login.

- Build with `npm ci --include=dev && npm run build`. Start with `npm start`. Set `NODE_VERSION=24`, `NODE_ENV=production` and the secret `DATABASE_URL` on the server. Use HTTPS, a TLS-verified PostgreSQL URL and health check `/healthz`. This liveness endpoint does not query the database on idle health checks.
- On Render and Neon free plans the web service and database may sleep. Visitors trigger startup automatically within plan limits. Watch shared monthly usage, network and storage quotas.
- The app stores sessions in PostgreSQL. Live presence and SSE notifications use a single process. For multiple instances, add shared pub/sub, presence and rate limiting. Session cookies are HttpOnly and expire in 30 days. Signups currently allow immediate access without email verification. No password recovery or outbound email service is configured.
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
