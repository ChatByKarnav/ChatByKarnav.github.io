# PassByKarnav

PassByKarnav (BKE Pass) is the shared identity home for the BYKarnav ecosystem, served at `/pass/` from the existing ChatByKarnav GitHub Pages repository.

## First milestone

- Uses existing ChatByKarnav Appwrite Auth accounts; no separate Pass account is created.
- Supports the same child-username to deterministic `.invalid` email conversion used by PlayByKarnav.
- Displays the signed-in account name and avatar preference.
- Links to ChatByKarnav and PlayByKarnav.
- Provides responsive dark/light themes.
- Explains which cross-app rewards features are planned but not yet synchronized.

## Current limitations

Achievements, PBK XP and Gems are intentionally not presented as live data. PlayByKarnav progress is currently browser-local, and there is no verified shared rewards service connected to PassByKarnav yet. A secure server-authoritative integration must be designed and reviewed before those balances or rewards are displayed.

## Appwrite safety

This release uses the existing public Appwrite endpoint and project ID for Auth only. It does not create tables, change permissions, read chat content, or call Appwrite database APIs. No API key or server secret is included. Signing out here deletes the current shared Appwrite session in this browser, so it also signs the user out of other BKE apps using that session.
