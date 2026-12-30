# ChatByKarnav Appwrite Function source

This folder contains recovered source for the two existing Appwrite Functions.

- `beta-api/` — existing primary CBK API function.
- `create-private-chat/` — existing private conversation creation function.

Do not deploy these files as part of this source archive. They are a source-control copy of the recovered deployed code. Review changes and configure the corresponding Appwrite runtime variables in Appwrite Console before any deployment.

No production secret values are included. Keep all runtime secrets in the Appwrite/Cloudflare secret stores.

Each function has its own `package.json`. Generate its lockfile from that folder using `npm install --package-lock-only` in an environment with npm registry access before treating the repository copy as fully reproducible.
