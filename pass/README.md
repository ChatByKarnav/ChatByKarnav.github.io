# PassByKarnav

PassByKarnav (BKE Pass) is the shared identity home for the BYKarnav ecosystem, served at `/pass/` from the existing ChatByKarnav GitHub Pages repository.

## Passport and ecosystem dashboard

- Uses existing ChatByKarnav Appwrite Auth accounts; no separate Pass account is created.
- Supports the same child-username to deterministic `.invalid` email conversion used by PlayByKarnav.
- Displays the signed-in account name, username, avatar preference and account creation month.
- Provides a printable passport card that omits account IDs and email addresses.
- Links to ChatByKarnav, PlayByKarnav and PassByKarnav from one dashboard.
- Provides responsive dark/light themes.
- Loads PBK lifetime XP, spendable XP, level and CBK Gems balance from the existing `beta-api` Function using a short-lived Appwrite user JWT.
- Shows PBK XP milestones (250, 1,250 and 2,500 lifetime XP) derived from the server-verified XP balance.
- Provides refresh and direct links to the existing PBK XP shop and CBK Gems wallet.

## Data and security

- Reward balances are requested from the existing `beta-api` Function; the browser does not read or write reward tables directly.
- No localStorage value is treated as an authoritative reward balance.
- No new Appwrite Function, table, column, permission, API key or server secret is introduced.
- The dashboard does not access chat messages, contacts or private chat content.
- The existing Appwrite Auth session is shared across BKE apps. Signing out here deletes the current shared session in this browser and therefore signs out of CBK/PBK too.

## Limitations

- The achievements shown here are PBK XP milestones, not a cross-app achievement catalogue. They are derived from the verified PBK lifetime XP value.
- XP-to-Gems conversion and XP shop purchases remain in PlayByKarnav; PassByKarnav displays balances and links to those existing controls.
