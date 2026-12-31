# BYKarnav Play

A standalone, installable game experience in the BYKarnav ecosystem. It is served from `/play/` in the ChatByKarnav GitHub Pages site and keeps its code, UI, and local progress separate from CBK messaging.

## Included

- A catalog of 100 game entries across arcade/action, puzzle/logic, board/strategy, word/educational, creative/building, and local multiplayer party categories.
- Shared JavaScript game engines, category filtering, search, favourites, high scores, local XP, and a persisted light/dark theme.
- A PWA manifest and service worker that precaches the app shell and does not return HTML as a substitute for missing JavaScript/CSS assets.
- Appwrite Auth sign-in for existing ChatByKarnav accounts, including the CBK child-username convention. Game progress remains local to the browser; no game database or new Appwrite resources are created.

## Run locally

Serve this folder over HTTP (for example, `python -m http.server 8000`) and open `http://localhost:8000/`.

## Current limitations

- The 100 catalog entries use a smaller set of shared game engines; the catalog count does not mean 100 independently authored engines.
- Multiplayer entries are local pass-and-play, not online room synchronization.
- Identity and progress are local to this browser. CBK shared sign-in and cloud synchronization are not implemented.
- The in-app game creator, online leaderboards, and cross-device sync are not implemented in this release.
- Offline use is limited to the precached app shell and resources successfully cached while online; it is not a promise that every game feature works offline.

## Appwrite safety

The configuration is explicitly locked to `mode: 'local'`. Do not change this or connect production resources without the project owner's explicit approval. No Appwrite API calls or deployments are part of this project change.


## Existing ChatByKarnav account sign-in

BYKarnav Play uses the existing ChatByKarnav Appwrite project and Auth accounts. It does not create a separate gaming account or create/modify any Appwrite resources. Sign in with your CBK email and password; child accounts can use their CBK username and password. Child usernames are converted locally to the same deterministic `.invalid` email format used by CBK.

The Appwrite project ID is a public client configuration value, not a secret. No API key or server secret is included. The app uses Appwrite Auth only; gaming progress remains local and is namespaced by the authenticated Appwrite user ID. New account registration, password recovery, and gaming database synchronization are not included in this phase.

The site must be served from `https://chatbykarnav.github.io/play/` (same origin as CBK) for shared browser session behavior. Appwrite must already allow the `https://chatbykarnav.github.io` platform origin. No Appwrite console changes are performed by this source integration.
