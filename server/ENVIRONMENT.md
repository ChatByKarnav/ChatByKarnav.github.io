# CBK backend variables

All values below are configuration names and instructions, not live values. Set Appwrite variables in each existing Function's Variables settings and Cloudflare values in the Worker settings. Do not put secrets in GitHub or frontend code.

## Appwrite beta-api

| Variable | Classification | Guidance |
|---|---|---|
| APPWRITE_FUNCTION_API_ENDPOINT | Runtime-provided | Appwrite injects this; don't set manually. |
| APPWRITE_FUNCTION_PROJECT_ID | Runtime-provided | Appwrite injects this; don't set manually. |
| ADMIN_USER_IDS | Secret | Comma-separated Appwrite user IDs for permanently protected owner accounts. |
| ADMIN_OTP_SECRET | Secret | Long random secret for admin OTP signing/verification. |
| ADMIN_DEPLOYMENT_WEBHOOK_SECRET | Secret | Random bearer secret for the deployment webhook action. |
| CHILD_RECOVERY_ENCRYPTION_KEY | Secret | Exactly 32 random bytes encoded as 64 hex characters. Keep stable: rotating it can make stored encrypted parent email values unreadable. |
| CBK_PUSH_INTERNAL_SECRET | Secret | Must exactly match Cloudflare Worker INTERNAL_SECRET. Set both sides securely. |
| AI_API_KEY | Secret, optional | Provider API key; required for CBK AI. |
| AI_MODEL | Plain, optional | Defaults to openai/gpt-oss-20b. |
| AI_VISION_MODEL | Plain, optional | Defaults to meta-llama/llama-4-scout-17b-16e-instruct. |
| SMTP_HOST | Plain, optional | Existing host is smtp.gmail.com. |
| SMTP_PORT | Plain, optional | Existing port is 587. |
| SMTP_USER | Plain, optional | SMTP sender mailbox. |
| SMTP_PASS | Secret, optional | SMTP app password/provider password, not normal mailbox password. |
| SMTP_FROM | Plain, optional | Sender address; defaults to SMTP_USER. |
| SMTP_FROM_NAME | Plain, optional | Defaults to ChatByKarnav. |
| ADMIN_NOTIFY_EMAIL | Plain, optional | Optional admin notification recipient. |
| ADMIN_NOTIFY_USER_ID | Plain, optional | Optional notification target Appwrite user ID. |
| SMTP_TEST_TOKEN | Secret, optional | Required only for protected SMTP test action. |
| ADMIN_PASSCODE_SHA256 | Legacy/unused | Present in live variable inventory but not referenced by recovered beta-api source. Do not rely on it for current admin protection. |

## Appwrite create-private-chat

| Variable | Classification | Guidance |
|---|---|---|
| APPWRITE_FUNCTION_API_ENDPOINT | Runtime-provided | Appwrite injects this. |
| APPWRITE_FUNCTION_PROJECT_ID | Runtime-provided | Appwrite injects this. |
| CBK_INVITE_SIGNING_SECRET | Secret | Long random secret for expiring group invite tokens; keep stable while tokens remain valid. |

## Cloudflare Worker chatbykarnav-push

| Binding / variable | Classification | Guidance |
|---|---|---|
| PUSH_SUBSCRIPTIONS | KV binding | Must bind to the existing CBK_PUSH_SUBSCRIPTIONS namespace. |
| INTERNAL_SECRET | Secret | Must equal beta-api CBK_PUSH_INTERNAL_SECRET. |
| VAPID_PRIVATE_KEY | Secret | Private P-256 VAPID key; never publish. |
| VAPID_PUBLIC_KEY | Plain | Public VAPID key used by browser push subscription. |
| VAPID_PUBLIC_X | Plain | Public P-256 JWK x coordinate. |
| VAPID_PUBLIC_Y | Plain | Public P-256 JWK y coordinate. |

### Set Cloudflare secrets

Run from the Worker directory after Wrangler login; enter each value at the prompt:

```sh
npx wrangler secret put INTERNAL_SECRET
npx wrangler secret put VAPID_PRIVATE_KEY
```

Set the three public VAPID values as Worker plaintext variables. Never paste values into command history, PRs, or logs.

### Generate new random values

```sh
openssl rand -hex 32
```

Use 64 hex characters for CHILD_RECOVERY_ENCRYPTION_KEY. Use a unique 32-byte random value for other shared secrets. Don't rotate a shared secret without updating both sides in a coordinated rollout.
