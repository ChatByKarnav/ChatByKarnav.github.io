# ChatByKarnav server operations

## Live services identified (2026-12-28)

- Appwrite Function `beta-api` — Node.js 22; main CBK API, child/parent flows, admin, AI, mail and push dispatch.
- Appwrite Function `create-private-chat` — Node.js 22; creates or returns validated private conversations.
- Cloudflare Worker `chatbykarnav-push` — push subscribe/unsubscribe and internal delivery; deployed Worker uses KV binding `PUSH_SUBSCRIPTIONS` mapped to `CBK_PUSH_SUBSCRIPTIONS`.

Appwrite currently reports two enabled Functions. The database schema snapshot documents all 16 TablesDB tables in database `default`. It is a read-only snapshot, not a migration.

## Source completeness

This PR includes the recovered Cloudflare Worker source. The two Appwrite Function source archives were recovered separately and provided as the server-source ZIP; they still need to be committed from that ZIP before this repository can be called the complete backend source-of-truth. Per-function lockfiles also remain to be generated once those Appwrite source folders are committed. The root lockfile covers the documentation/test package only.

## Database

See `appwrite/schema.snapshot.json`. It records table columns, types, required/array flags, enums, indexes, table permissions and row-security settings as inspected live. Private tables should remain private; do not broaden permissions to resolve frontend errors. `publicProfiles.email` is a legacy optional column and must not store contact email addresses.

## Appwrite deployment instructions

1. Console → ChatByKarnav project → Functions → select the existing `beta-api` Function (do not create another main API Function).
2. Confirm Node.js 22 and build command `npm install`.
3. Upload the reviewed source archive as a new deployment only for an intentional release.
4. Configure variables from `ENVIRONMENT.md`; Appwrite injects `APPWRITE_FUNCTION_API_ENDPOINT` and `APPWRITE_FUNCTION_PROJECT_ID`.
5. Deploy `create-private-chat` separately only when its source changes.
6. Inspect build logs and run controlled smoke tests before promoting the deployment.

## Cloudflare deployment instructions

1. Open Workers & Pages → `chatbykarnav-push`.
2. Confirm KV binding name `PUSH_SUBSCRIPTIONS` maps to `CBK_PUSH_SUBSCRIPTIONS`.
3. Set secrets and public VAPID variables using `ENVIRONMENT.md`.
4. Check `INTERNAL_SECRET` matches Appwrite `CBK_PUSH_INTERNAL_SECRET`.
5. Review source and test subscribe, unsubscribe and controlled delivery before deploying.

## Local checks

```sh
cd server
npm ci
npm test
```

The GitHub Actions workflow runs the same schema/environment tests and checks Worker JavaScript syntax. These tests do not call production, test sign-in, send email, or send push notifications.

## Rollback

Keep the last known-good Appwrite deployment and Cloudflare Worker version. Restore those versions if a release fails. Coordinate shared-secret changes across both services.
