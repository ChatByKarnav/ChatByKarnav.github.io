# Safety moderation and admin alerts (candidate)

This branch contains the ChatByKarnav message-report UI, a basic bad-language filter, and an admin safety-report review panel. The matching Appwrite Function source is supplied as a separate candidate archive.

## Appwrite setup
- The private `safetyReports` table has been created in database `default`. It has no client permissions and row security enabled.
- Keep the existing SMTP variables configured.
- Set `ADMIN_NOTIFY_EMAIL` to `karnavgandhi21@gmail.com` (optional; the candidate function uses that as its fallback).
- Set `ADMIN_DEPLOYMENT_WEBHOOK_SECRET` to a long random secret in the Appwrite Function environment.

## GitHub Actions
Create repository Actions secret `CBK_DEPLOYMENT_WEBHOOK_SECRET` with the exact same value as `ADMIN_DEPLOYMENT_WEBHOOK_SECRET` in Appwrite. The workflow sends an alert after successful GitHub deployment status events. It will only work after the candidate Appwrite Function is deployed and the two secrets match.

## Admin email alerts
The candidate backend sends alerts for safety reports, bug reports, public support requests, beta applications, account/child-account creation, sign-ins, password/email changes, and successful GitHub deployments. Messages contain event metadata and IDs, not message bodies or credentials. Email delivery is best-effort so a mail failure does not discard a submitted report.

## Important limitation
The bad-language filter currently runs in the browser because the app creates message rows directly from the client. It is a first-line deterrent, not tamper-proof moderation. Server-enforced filtering requires moving message creation behind an authenticated backend endpoint while preserving current permissions, attachments, receipts, edits, reactions and realtime behavior. Review flagged reports manually; word matching can miss coded abuse and can incorrectly flag benign text.
