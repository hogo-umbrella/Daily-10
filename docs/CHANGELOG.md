# Changelog

## Phase 3 — 5 Dec 2026 (overnight)
- The task sheet (App-Task-Sheet) replaces the placeholder: name with "Rename…" (keyboard opens with the name selected; done saves), "Mark as done" / "Mark as not done", "Today's highlight" switch (a second highlight on the same day is refused: the switch stays off and the sheet says "<Day> already has a highlight: <name>. One highlight a day."), "Repeat…" showing "Never" (does nothing until Phase 5), "Move to" Tomorrow / Next / Someday (acts at once, closes the sheet, 5-second Undo), "Delete" with Undo.
- The shorter habit sheet: name, "A habit, from your resolution <name>", Mark as done, "Not today · Skip" (with Undo), "Rhythm… · <rhythm>" (no action until Phase 6).
- Undo now puts back the whole task exactly as it was (day, list, position, highlight, done, deleted).
- A sheet that closes no longer stays mounted invisibly (it could swallow the next tap).
- Pure move/Undo rules in `src/lib/tasks.ts` with tests.


## Phase 2 — 5 Dec 2026 (overnight)
- Packages (with `npx expo install`): expo-sqlite, expo-haptics, react-native-gesture-handler, react-native-reanimated (+ react-native-worklets).
- Data layer in `src/data`: SQLite schema for every table in 03-data-model (with id / created_at / updated_at), migrations by `user_version`, a dev-only seed with the spec's sample data (four resolutions, five habits, Sport with choices, projects, birthdays, reminders, review settings, Kitchen quote as highlight), and a small repository.
- Pure rules in `src/lib` with Jest tests: habit scheduling (daily, set days, times a week), one highlight a day, the midnight rule (open tasks to Next, daily/weekday repeats dropped, missed habits), one-week bundle, default day order.
- Today with real data: habits pre-fill the card; Choose sheet (choices, Not today, Just write, type your own What + Time with usual-time chips); adding with the system keyboard (Done adds and keeps the keyboard open); tap circle or swipe right = done; swipe left = Delete (habits: Not today) with a 5-second Undo; press and hold to reorder (with Move up / Move down for VoiceOver); more than ten lines scroll with fades; birthday box; swipe between days and tap the date for today; first-run line when there are no resolutions; midnight rule on open and when the app comes back.
- Onboarding seen is stored, so the app opens on Today after the first run.
- Tapping a task's text opens a placeholder until the task sheet (Phase 3).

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
