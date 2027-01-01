# PassByKarnav

PassByKarnav (BKE Pass) is the shared identity home for the BYKarnav ecosystem, served at `/pass/` from the existing ChatByKarnav GitHub Pages repository.

## Passport and ecosystem dashboard

- Uses existing ChatByKarnav Appwrite Auth accounts; no separate Pass account is created.
- Supports the same child-username to deterministic `.invalid` email conversion used by PlayByKarnav.
- Displays the signed-in account name, username, avatar preference and account creation month.
- Provides a printable passport card that omits account IDs and email addresses.
- Links to ChatByKarnav, PlayByKarnav and PassByKarnav from one dashboard.
- Provides responsive dark/light themes.
- Explains which cross-app rewards features are planned but not yet synchronized.

## Current limitations

Achievements, PBK XP and Gems are intentionally not presented as live data. PlayByKarnav progress is currently browser-local, and there is no verified shared rewards service connected to PassByKarnav yet. A secure server-authoritative integration must be designed and reviewed before those balances or rewards are displayed. A scannable public QR identity is not enabled because the ecosystem does not yet have a verified public member identifier and profile-sharing policy.

## Appwrite safety

This release uses the existing public Appwrite endpoint and project ID for Auth only. It does not create tables, change permissions, read chat content, or call Appwrite database APIs. No API key or server secret is included. The existing GitHub Pages origin is already used by the CBK and PBK clients, so no additional Appwrite platform or domain setting is required for this same-origin app. Signing out here deletes the current shared Appwrite session in this browser, so it also signs the user out of other BKE apps using the same session.
