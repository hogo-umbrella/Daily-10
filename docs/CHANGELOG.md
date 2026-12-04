# Changelog


## Phase 0 and 1 — 5 Dec 2026 (overnight)
- Expo SDK 58 project with Expo Router (routes in `src/app/`), TypeScript, app name "Daily 10" (slug `daily-10`), light mode, background #F6F2EA.
- Fonts from @expo-google-fonts: Instrument Sans 400/500/600, Newsreader 400/500, Caveat 500/600 (welcome card only).
- Jest (jest-expo) with tests for date formatting and the Menu rows; ESLint (eslint-config-expo).
- Welcome screen (Flow-01-Welcome) with the tilted paper card stack; Start → Reminders placeholder (Flow-03 look, no notifications yet) → Today.
- Design tokens in `src/theme` (read from `design/tokens.json`).
- Shared components: DayCard / CardLine (ten 52-high lines; done, highlight, "Add a task", repeat rhythm, Choose, "+ Add a task" under a full card), PrimaryButton / SecondaryButton / TextButton, Field, Segments (buttons and switch), Sheet, UndoBar, BirthdayBox, TopBar (Menu / Close / Back), ListCard, ProgressRing.
- Three tabs Today · Later · Progress with a custom tab bar (56 high, active tab 600 with a 2 px ink line on top).
- Menu (six rows) from the top bar on every tab, with placeholder screens for each row.
- Placeholder content: Today shows the App-Home sample card; Later shows sample Next / Someday / Projects lists; Progress shows the Week rings and resolutions.
- Developer-only component page at `/kit` (not linked in the app).
