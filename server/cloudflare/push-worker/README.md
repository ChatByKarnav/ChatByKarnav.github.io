# Cloudflare push Worker

Source recovered from the live Worker on 2026-12-28. The KV binding must be named `PUSH_SUBSCRIPTIONS` and point to the existing `CBK_PUSH_SUBSCRIPTIONS` namespace.

- `POST /subscribe`: validates Appwrite JWT and stores a browser subscription.
- `POST /unsubscribe`: validates Appwrite JWT and removes the subscription.
- `POST /send`: requires `X-CBK-Internal-Secret` matching `INTERNAL_SECRET`.

See [server/ENVIRONMENT.md](../../ENVIRONMENT.md). Never commit `INTERNAL_SECRET` or `VAPID_PRIVATE_KEY`. Adding source to Git does not deploy it.
