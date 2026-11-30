# ChatByKarnav

ChatByKarnav is a static website hosted on GitHub Pages. The main website and beta build use **Appwrite** for authentication, database records, file storage, and server-side functions.

## Backend

- **Appwrite project:** `ChatByKarnav`
- **Project ID:** `6af69d7f00178e3e64c2`
- **Region endpoint:** `https://nyc.cloud.appwrite.io/v1`
- **Database:** TablesDB database `default`
- **Storage:** Chat Media bucket `6af69e6400039d8f5222`
- **Server functions:** `create-private-chat` and `beta-api`
- **Client SDK:** Appwrite Web SDK `29.2.0`

The frontend initializes Appwrite directly and calls the Appwrite Functions execution endpoint for trusted server-side actions. Do not put an Appwrite API key or other server secret in browser code. Keep private child-account recovery records and other privileged data server-only, with no public table permissions.

## Deploying the website

1. Make and review changes on the `main` branch.
2. Confirm the Appwrite project ID and regional endpoint in the frontend match the intended project.
3. Confirm the required TablesDB tables, columns, indexes, row permissions, Storage bucket permissions, and Function deployments exist in Appwrite.
4. Deploy the website through GitHub Pages.
5. Test sign-up, sign-in, email verification, password recovery, profile editing, global chat, private chats, file uploads, and beta-only actions with test accounts.
6. Check Appwrite Function execution logs and browser console errors after testing.

The main and beta pages are separate frontend builds. Keep their Appwrite configuration and server-function contracts compatible when changing either one.

## Data and privacy notes

- Public profile data belongs in `publicProfiles`; do not expose account email addresses in public profile records.
- Child account registry and recovery information is private and must only be accessed by trusted server-side functions.
- Conversation, message, report, support, call, and other application records are stored in Appwrite TablesDB with row-level permissions.
- Uploaded chat media is stored in the Appwrite Chat Media bucket.
- Never loosen table, row, or bucket permissions to fix a client error without checking the authorization model first.
- Do not delete user accounts, chat history, or legacy backend data as part of a provider migration unless a separately reviewed migration and backup plan explicitly requires it.

## Firebase migration status

The current main and beta frontend source files use Appwrite; no Firebase SDK or Firestore client references remain in those files. Firebase references previously left in this README described an older backend and have been replaced with the current Appwrite setup.

This documentation update does **not** delete or shut down any old Firebase project, export/import legacy Firebase data, or prove that every historical Firebase record has been migrated. Keep any legacy Firebase project and its data intact until the owner has independently confirmed that all required records and backups are accounted for.

## Troubleshooting

- **401 / permission errors:** inspect the signed-in Appwrite user, table or row permissions, and Function authorization. Do not make private data public as a workaround.
- **400 / invalid headers:** send only valid string header values; do not pass arrays or objects as headers.
- **Function errors:** inspect the latest Appwrite Function execution and deployment logs. Confirm the active deployment is the intended one.
- **Email delivery:** verify Appwrite project email settings and the configured SMTP provider before testing. Avoid sending unsolicited messages during connectivity checks.
