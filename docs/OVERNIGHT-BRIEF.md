# Overnight build brief (for Claude agents, not the owner)

The owner (not a developer) is asleep. They confirmed on 4 Dec 2026:
- Tech exactly as proposed in CLAUDE.md: Expo + TypeScript + Expo Router, local SQLite (expo-sqlite), no accounts/server.
- Build "as far as possible" through docs/04-build-plan.md tonight.
- Instead of stopping for the owner's phone check after each phase, verify yourself in the iOS Simulator (iPhone 17, iOS 26.5, already allowed) against design/screens/*.png, then continue.

## Hard constraints
- Project root: /Users/rindertdalstra/Desktop/Daily-10. Never touch files outside it. Disk is tight (~12 GB free): don't download simulator runtimes or large extras; if space runs low, stop and write it in docs/BUILD-STATUS.md.
- **Must run in Expo Go** (the owner will open it in Expo Go on their phone in the morning). Only use libraries bundled in Expo Go for this SDK (expo-sqlite, react-native-gesture-handler, react-native-reanimated, expo-haptics, expo-font / @expo-google-fonts, expo-notifications local scheduling, react-native-safe-area-context, react-native-screens, react-native-svg …). No libraries that need a development build. Add packages only with `npx expo install`.
- Expo SDK is 58. Do not trust memory: check https://docs.expo.dev/versions/v58.0.0/ and https://docs.expo.dev/llms.txt (append `.md` to doc pages) before using an API. Routes live in `src/app/`; non-route code in `src/` outside `app/`.
- Follow CLAUDE.md product rules and docs/ exactly. No features beyond the spec.
- Do not ask the owner anything tonight. When something is unclear, pick the option that best matches the spec/designs, and log it as one line in `docs/QUESTIONS-FOR-MORNING.md` (question + what you chose).
- Pure logic (dates, scheduling, repeat rules, midnight carry-over, highlight rule, progress maths) goes in `src/lib/` as plain TypeScript with Jest tests (jest-expo preset). Run `npx tsc --noEmit`, `npx expo lint` (if configured) and `npx jest` before finishing a phase.
- Verify visually: run the app in the iOS Simulator (Expo Go via `npx expo start --ios`, port 8081; reuse a running Metro server if there is one) and compare screenshots with design/screens. Fix clear differences. Record anything you couldn't verify.
- After each phase: append to `docs/CHANGELOG.md`, update `docs/BUILD-STATUS.md` (phase, done, verified, not verified, "Last heartbeat: <local time>"), and `git add -A && git commit` with a clear message ending with the line:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
- Don't push anywhere; there is no remote.

## Known open point
- Designs show the highlight line as "Highlight: Kitchen quote" in bold. Treat the text as the task text "Kitchen quote" with is_highlight on, rendered bold; whether to also show a "Highlight: " prefix is logged in QUESTIONS-FOR-MORNING.md (default: render bold only, no prefix — the spec says the highlight is "an ordinary task with one switch on, shown in bold").
