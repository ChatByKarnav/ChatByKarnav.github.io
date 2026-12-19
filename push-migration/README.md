# ChatByKarnav Web Push migration (staged)

**Status: Web Push is live in Main and Beta as an opt-in profile toggle (`push-client.js`, `push-sw.js`). Child accounts are excluded client-side. The Cloudflare Worker source and the server-side parent-consent gate described below are not in this repository, so they must be confirmed separately.**

This migration replaces OneSignal with the browser Web Push API and a Cloudflare Worker. It does not introduce Firebase/FCM, Firestore, a new database, or a new push SaaS.

## Target design

1. Main and Beta request notification permission only after the user explicitly taps the existing Notifications control.
2. The browser creates a Push API subscription using one stable VAPID public key.
3. The subscription is sent over HTTPS to the Cloudflare Worker with a short-lived Appwrite JWT. The Worker verifies that JWT against Appwrite `/account` and stores the subscription in a private Cloudflare KV namespace keyed by an opaque account/device key.
4. When a message is sent, the app asks the Worker to notify the conversation. The Worker must independently verify the sender's Appwrite JWT, fetch the conversation using that JWT, verify membership, and look up recipient subscriptions. The client must never choose arbitrary recipient IDs or supply notification text.
5. Push payloads contain only generic text (for example, "You have a new message.") and a safe same-origin URL. No message preview, sender name, group name, message ID, or conversation ID is sent.
6. The service worker displays the notification and opens the app. The push service selected by the browser receives encrypted Web Push payloads; the browser's Push API requires this transport. See RFC 8291 and RFC 8292.

## Required Cloudflare configuration (not created by this PR)

- A Cloudflare Worker deployment at a CBK-controlled hostname.
- A private KV namespace binding named `PUSH_SUBSCRIPTIONS`.
- Secrets: `VAPID_PRIVATE_KEY`, `APPWRITE_PROJECT_ID`, and any server-side verification configuration.
- Non-secret settings: `APPWRITE_ENDPOINT`, `APPWRITE_DATABASE_ID`, `VAPID_PUBLIC_KEY`, `ALLOWED_ORIGIN`.
- Strict CORS allowlist for `https://chatbykarnav.github.io`; do not use wildcard origins with credentials.
- Rate limits and abuse controls for registration, deletion and send routes.
- A documented retention/deletion process for expired subscriptions and account deletion.

## Child privacy gate — mandatory before sending

Push subscription endpoints and their encryption keys are contact/delivery identifiers. Treat them as personal information. Do not assume a child can self-consent simply by clicking Enable.

Before accepting or sending push for a child account, the Worker must verify a server-side parent/guardian authorization record for the specific `push_notifications` purpose, or another legally reviewed lawful route. The check must fail closed. Do not rely on a client-provided `parentVerified: true` flag. The consent gate must be implemented against the authoritative CBK parent-verification record and tested against account switching and revocation.

The US FTC's COPPA FAQ specifically treats push notification device information as online contact information/personal information. Its multiple-contact exception has conditions, and combining push contact data with other personal information can require verifiable parental consent before sending. Review the current rule for CBK's actual collection and use. UK ICO Children's Code requires high privacy by default and accessible parental controls. Other launch countries require their own review.

## Security requirements

- Never store VAPID private keys, Appwrite API keys, JWTs or Cloudflare credentials in GitHub or frontend JavaScript.
- Use a maintained Web Push implementation that supports Cloudflare Workers and the RFC 8291/8292 protocols. Do not ship cryptographic code copied from an unreviewed example. Audit the exact package version, license, dependencies, test vectors and maintenance before pinning it.
- Treat subscription endpoints as secrets. Validate HTTPS endpoints, size limits and JSON shape. Do not log endpoints, auth secrets, p256dh values, JWTs or notification payloads.
- Bind each subscription to the authenticated Appwrite account and support multiple devices per account.
- On 404/410 from a push service, delete only the matching expired subscription.
- Delete subscriptions on explicit opt-out and account deletion; support account switching without delivering one account's notifications to another.
- Verify conversation membership and mute state on the server for every send. Never trust a client-supplied recipient list.
- Apply rate limits, TTL, generic notification content, and duplicate/collapse behavior.
- Do not send a notification when the consent gate is unavailable or returns an unknown result.

## Migration / rollback plan

1. OneSignal has been removed from the Main and Beta frontend in this PR. Push remains explicitly disabled until the new Worker and service worker are implemented and tested on a separate test origin or test account.
2. Test opt-in, opt-out, multiple devices, account switching, parent-consent denial/revocation, muted conversations, closed-tab delivery, expired subscriptions, and notification clicks on Chrome, Firefox, Edge, Safari macOS and iOS home-screen web apps.
3. Verify no message content or user names appear in push payloads, Worker logs or browser notification previews.
4. Only after all tests pass, switch Main and Beta together in a separate cutover PR. Keep the OneSignal worker and configuration available for rollback until cutover is verified.
5. Do not restore or depend on the deleted OneSignal account. After the Web Push cutover is verified, remove obsolete OneSignal browser registrations/subscriptions using a reviewed cleanup step that does not revoke unrelated browser notification permissions.

## Current blockers before cutover

- Existing Worker source for `chatbykarnav-push.karnavgandhi21.workers.dev` is not in this repository and was not accessible for read-only inspection. Its current OneSignal behavior cannot safely be replaced by assumption.
- The authoritative parent-consent data model/action is not yet connected to a Worker-verifiable consent endpoint.
- A WebCrypto-based Web Push package must pass dependency/license/security review before inclusion.
- Cloudflare KV namespace, Worker secrets and VAPID keys have not been created; no deployment has occurred.

## References

- Push API / PushSubscription: https://developer.mozilla.org/en-US/docs/Web/API/PushSubscription
- Web Push encryption: https://www.rfc-editor.org/rfc/rfc8291.html
- VAPID: https://www.rfc-editor.org/rfc/rfc8292.html
- Cloudflare Workers KV limits: https://developers.cloudflare.com/kv/platform/limits/
- FTC COPPA FAQ: https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions
- UK ICO Children's Code: https://ico.org.uk/for-the-public/the-childrens-code-and-childrens-online-privacy/
