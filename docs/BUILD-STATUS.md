# Build status

Overnight build started 4 Dec 2026, 23:55.

Phase: 0 and 1 done (shell and design system). Next: Phase 2 (Today with data).

## Done
- Phase 0: Expo SDK 58 + Expo Router + TypeScript, fonts, Jest, ESLint, Welcome screen, Reminders placeholder.
- Phase 1: tokens, shared components, three tabs with the custom tab bar, Menu with six rows and placeholder sub-screens, placeholder content on each tab.

## Verified (iOS Simulator, iPhone 17, Expo Go)
- Welcome matches Flow-01-Welcome (wordmark, card stack with Caveat handwriting, Start, "I already have an account").
- Start → Reminders placeholder (matches Flow-03 layout) → Today.
- Today matches App-Home first phone (birthday box, ten lines, bold highlight, Choose, faint "Add a task"); tapping a circle marks the line done (struck, green circle).
- Later (Next list), Progress (Week rings, resolutions) and Menu (six rows, Close) match their pictures; a Menu row opens its placeholder screen and "‹ Menu" goes back.
- Tabs switch; Menu opens from every tab.
- Component page `/kit`: full card with "+ Add a task" under it, repeat rhythm text, green Segments, Sheet (dimmed, slides up), Undo bar (disappears after 5 s).
- `npx tsc --noEmit`, `npx expo lint`, `npx jest` (5 tests) all pass.

## Not verified / not done
- Field focused state (2 px green border) not seen in a screenshot.
- Android not tested. VoiceOver labels are set but not tested with VoiceOver on.
- The app opens on Welcome every time (nothing is stored yet; onboarding-done flag comes with the data layer in Phase 2).
- SQLite not set up yet (Phase 2).
- **Disk space is low: about 2.5 GB free** after installing node_modules (~740 MB) and Expo Go in the simulator. Do not install large extras.

## Dev server
Metro was started in the background from the project folder with:
`nohup npx expo start --ios --port 8081 > .expo/metro.log 2>&1 &`
(log in `.expo/metro.log`). To start it again yourself: `npx expo start` in the project folder, then press `i` for the simulator or scan the QR code with Expo Go on your phone.

Last heartbeat: Sat 05 Dec 00:04
