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
- "All done" shows ten lines, like the app. "Week reviewed" has no extra line: the made-up
  "19 of 29" line from the pictures is dropped (as the phone).
- Hosting stays as it is (free Render static site).
- The open points above were settled by these defaults on 12 Dec 2026, when the owner asked to
  build all remaining steps without stopping.

## Layouts (canvas page "Laptop and tablet (all screens)")
- **Phone** (website under 760 wide, and always in the iPhone app): exactly the app, tab bar at the
  bottom.
- **Tablet** (760–1119 wide): a 200 wide sidebar (Okido, Today, Later, Progress, Menu, and
  "Press ? for keys" at the bottom) and one 440 wide column, centred, 44 from the top. The Menu
  is a page in that column, with "‹ Menu" on its screens.
- **Laptop** (1120 and wider): the same sidebar; beside the column there is room for a second one:
  Today shows Later › Next on the right (same rows and actions, "All of Later ›"); the Menu keeps
  its rows on the left and opens each screen on the right (no "‹ Menu").
  Later › Projects opens a project card on the right (Close or Esc closes it).
  Progress opens a resolution on the right (× or Esc closes it). The weekly review is one
  centred column without the sidebar; on "Not done" 1–7, N and D pick a day, Next, Already done.
- Sheets are a centred dialog from 700 wide (same rows, Esc or a click outside closes them);
  below that the bottom sheet, as on the iPhone. ? opens the list of keys.
- The day on screen is in the address: `/today?day=YYYY-MM-DD` (plain `/today` for today),
  `src/lib/webDay.ts`. Orange text uses `scoreTextColours` (darker on the web only); the circle's
  0.15 s tick is in `CardLine.tsx` (web only, none with reduced motion).
- Code: `src/components/useWebLayout.ts` (sizes), `WideShell.tsx` (sidebar), `Screen.tsx`
  (column and side column), `src/app/menu/_layout.tsx` (Menu beside its screens).

## How it works
- **Database:** the same SQLite database as the phone, in the browser (expo-sqlite on the web:
  WebAssembly in a worker, stored in the browser for okidooo.be). It needs two headers on every
  page: `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless`.
  `prepareDb()` waits for the worker before the first screen.
  Only one tab at a time can have it open: a second tab waits with "Okido is open in another tab"
  and opens by itself when the first closes (browser tab lock, `src/data/tabLock.ts`).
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

## Render static site (set up 12 Dec 2026)
- Service `okido-web` (srv-dceo40on74is7391np3g), free static site in "Rindert's workspace",
  auto-deploys on every push to main. Also reachable at https://okido-web.onrender.com.
- This GitHub repository, branch main.
- Build command: `npm ci && npx expo export --platform web` · Publish directory: `dist`
- Headers (path `/*`): `Cross-Origin-Opener-Policy` = `same-origin`;
  `Cross-Origin-Embedder-Policy` = `credentialless`.
- Redirects/Rewrites: source `/*`, destination `/index.html`, action Rewrite.
- Custom domains: okidooo.be (main) and www.okidooo.be (redirects to okidooo.be).
- DNS at Combell → DNS & forwarding → A-records: `okidooo.be` and `www.okidooo.be` both
  point to `216.24.57.1` (Render's address; Combell has no CNAME at the root). `ftp`, the
  CNAME, MX and TXT records stay as they were: they belong to the email at Combell.
- Sign-in works only on https://okidooo.be: the server's `WEB_ORIGINS` (default
  https://okidooo.be) decides which web addresses may sign in. The onrender.com address
  shows the page but can't sign in, on purpose.

## Steps
1. Sign-in and the first page with your data (12 Dec 2026).
2. Today with mouse and keys (12 Dec 2026): src/lib/webKeys.ts, src/components/useWebKeys.ts.
3. Laptop and tablet layout, the ? list of keys and sheets as dialogs (12 Dec 2026), built first
   because the owner saw the stretched phone layout on a laptop.
4. Later and projects (12 Dec 2026). 5. Progress, Menu, weekly review (12 Dec 2026). 6. Okido on the web (12 Dec 2026):
   the app's moments in the website's column; tips and "tap" texts say click and keys
   (`WEB_TIPS` in src/lib/okidoToday.ts, src/lib/webWords.ts).
