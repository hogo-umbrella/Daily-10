# Okido on the web (okidooo.be)

The website is the same Expo app built for the browser (`npx expo export --platform web`), not a
separate site. Web-only code lives in files ending in `.web.ts(x)`. Design: the canvas
"Okido on the web — design proposal" (page "Mouse and keyboard" approved 12 Dec 2026).

## Owner's decisions (12 Dec 2026)
- Address: https://okidooo.be (domain at Combell). Hosting: a free Render static site that
  updates on every push; Combell's DNS points okidooo.be to it. Nothing here costs money.
- Same data as the phone, both ways, through the server: sign in with the same Google account.
- Today's line order is the same as the app. Orange text is a little darker on the web.
- Web extras: Close (×) on the task window; ‹ › and Today next to the date; Export downloads a file.
- Tick: short 150 ms animation, none with reduced motion.
- "All done" shows as many lines as the day had. "Week reviewed" has no extra line (as the phone).

## How it works
- **Database:** the same SQLite database as the phone, in the browser (expo-sqlite on the web:
  WebAssembly in a worker, stored in the browser for okidooo.be). It needs two headers on every
  page: `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless`.
  `prepareDb()` waits for the worker before the first screen.
- **Sign-in:** its own client on the server, `okido-web`, which may only return to
  `<web origin>/auth` (server setting `WEB_ORIGINS`, default `https://okidooo.be`). The page goes to the
  sign-in and comes back to `/auth`, which trades the code and waits for the first sync. The phone's
  client (`daily-10-app`, `daily10://auth`) is unchanged. The server answers browsers (CORS) on
  /healthz, /token, /revoke and /api, for the web origins only, without cookies.
- **Passes** are kept in the browser's storage for okidooo.be. **Signing out** on the website also
  removes the browser's copy of the data (the server and the phone keep everything).
- Before signing in, every address shows the sign-in page.
- Local checks: `EXPO_PUBLIC_WEB_PREVIEW=1 npx expo export --platform web` turns on /dev and, with
  `localStorage.okido_dev_open = 1`, opening screens without signing in. Never set it on Render or EAS.

## Render static site (one-time setup, done by the owner)
- New → Static Site → this GitHub repository, branch main.
- Build command: `npm ci && npx expo export --platform web` · Publish directory: `dist`
- Headers (path `/*`): `Cross-Origin-Opener-Policy` = `same-origin`;
  `Cross-Origin-Embedder-Policy` = `credentialless`.
- Redirects/Rewrites: source `/*`, destination `/index.html`, action Rewrite.
- Custom domain: okidooo.be (Render shows the DNS values to enter at Combell → DNS & forwarding).

## Steps
1. Sign-in and the first page with your data (12 Dec 2026).
2. Today with mouse and keys. 3. Later and projects. 4. Progress, Menu, weekly review.
5. Okido on the web. 6. Laptop and tablet layout.
