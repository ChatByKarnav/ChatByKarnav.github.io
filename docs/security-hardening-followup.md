# CBK security hardening follow-up

## Scope in this change

- Call start, answer, end, and call-history writes are routed through the authenticated `beta-api` function. The server verifies the caller's session, one-to-one conversation membership, call participants, and call state.
- Status posts are routed through `beta-api`, use server-derived account identity, pass the existing fail-closed AI profile text screening, and receive participant-independent public-read / owner-update / owner-delete row permissions.
- Child registration, parent-verification resend, and child recovery endpoints use a durable Appwrite-backed request-event ledger. The ledger stores HMAC-derived request buckets, action labels, and timestamps, not raw IP addresses or parent emails.
- Message moderation normalization now covers additional Unicode lookalikes and obfuscation. Explicit sexual solicitation is blocked; grooming-style secrecy and personal-information requests are flagged for administrator review.
- Focused Node tests cover normalization, grooming flags, sexual solicitation, bullying/threats, and benign conversation.
- Attachment sends are capped at 20 MB in both the client and message function, matching the Appwrite antivirus scanning threshold; the bucket's configured maximum must also be reduced from 50 MB to 20 MB during rollout.

## Appwrite schema created

- Table: `securityRateLimits` in database `default`
- Table permissions: none; row security enabled.
- Columns: `bucket` (string 64), `action` (string 32), `createdAt` (datetime).
- Index: `bucket, action, createdAt`.
- Table: `calls`; optional `logId` string column (36) links each call to its server-created call-history row.

The event ledger is private to server-key operations. Its rows should be retained only as long as operationally necessary; the implementation prunes expired events gradually as new requests arrive.

## Required rollout order

1. Run the focused moderation tests and the repository's browser tests.
2. Deploy the updated existing `beta-api` and `create-private-chat` function sources; do not create replacement functions.
3. Verify status posting and two-account voice/video call flows, including invalid participant attempts and child-account parent-verification gates.
4. Reduce the Chat Media bucket maximum from 50 MB to 20 MB (the client and server already enforce 20 MB in this change), keeping the existing extension allowlist, file security, and antivirus scanning enabled.
5. Only after the new function versions are live, remove table-level `create("users")` from `statuses`, `calls`, and `call_logs`. Preserve row security and all existing row permissions. Do not remove those grants before deployment, because the currently deployed frontend still uses direct writes.
6. Review existing `calls`, `call_logs`, and `statuses` rows and remove direct `update(...)` grants only after confirming the new server-side write paths are live. Preserve each row's read access and any explicitly required owner delete access.
7. Confirm normal status, call, call-history, and message flows before considering the rollout complete.

## Parent/guardian portal requirements already selected

The next parent-control implementation must preserve the owner's previous product decisions:

- One parent may manage multiple child accounts.
- Guardians receive nearly all parent permissions, but cannot take ownership actions reserved for the primary parent.
- Parents/authorized guardians may see the full conversation associated with a flagged safety report; ordinary private conversations remain private.
- Public profiles are discoverable only to signed-in ChatByKarnav users.
- Public profiles are discoverable only to signed-in ChatByKarnav users.
- Username changes are unlimited.
- A guardian becomes primary only after the required parent-contact verification flow.
- Moderation evidence is retained for one year after account deletion.
- Parent controls should include preset daily usage limits, immediate suspension, viewing/blocking contacts, safety alerts, login/activity history, PDF export, and a 24-hour consent link for registration.
- Do not add bedtime blocking, extension requests, child notifications for Guardian changes, or a child-to-Guardian reporting channel; these were excluded in the earlier decisions.

This portal is not implemented by the current PR. Its authorization model must support multiple children per parent and must not expose ordinary private messages.

## Still required before unrestricted child use

- Parent/guardian portal: a separately authenticated guardian session, child account overview, account pause/recovery controls, contact and notification settings, and auditable consent/authorization. A verified email address alone proves inbox access, not adult identity or legal authority.
- Moderation: human review operations, safe escalation/appeals, attachment/image/video review, and a tested response process. Text heuristics and AI screening are not complete grooming or exploitation detection.
- Independent assessment: an external security tester and child-safety/privacy reviewer must assess the deployed system and provide written findings. This repository change is not an independent audit or certification.
- Privacy/legal review: verify retention, deletion, guardian rights, and child-consent requirements in every jurisdiction where CBK is offered.

## Deployment status

This document describes a staged source change. Do not merge or deploy the frontend until the matching `beta-api` version is deployed. Production table-level create permissions remain unchanged until the new server-side paths are live and verified.
