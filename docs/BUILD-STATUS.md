# Build status

Overnight build started 4 Dec 2026, 23:55.

Phase: 0, 1 and 2 done (shell, design system, Today with data). Next: Phase 3 (task sheet).

## Done
- Phase 0: Expo SDK 58 + Expo Router + TypeScript, fonts, Jest, ESLint, Welcome screen, Reminders placeholder.
- Phase 1: tokens, shared components, three tabs with the custom tab bar, Menu with six rows and placeholder sub-screens.
- Phase 2: SQLite data layer (full schema from 03-data-model, migrations, dev seed with the spec's sample data, repository), pure rules with tests (habit scheduling, one highlight, midnight carry-over, one-week bundle), and the live Today screen: habits pre-fill the card, Choose sheet, adding with the keyboard, done / delete / Undo, reorder, more than ten lines with scrolling, birthday box, swiping between days, first-run line, midnight rule on open and on return to the app. Onboarding-seen is stored.

## Verified (iOS Simulator, iPhone 17, Expo Go)
- Today matches App-Home first phone (birthday box, bold Kitchen quote, habits, Sport with Choose, faint "Add a task", ten lines).
- Onboarding seen is remembered: after a reload the app opens on Today.
- Tap circle marks done; swipe right marks done (short swipe opens a Done button).
- Swipe left on a task: line goes, Undo bar "… is off the card"; Undo brings it back. Swipe left on a habit = Not today, also with Undo.
- Tap empty line: keyboard opens with the bar above it, typed text shows on the card; Done adds the task, keeps the keyboard open and clears the field; Done on an empty field closes the keyboard.
- Choose sheet: "What will it be today?" with Padel, Bike ride, Walk, Not today, Type your own…; own What + Time with chips 18:00 / 19:30 / 20:00 → line "Swim 18:00".
- 11+ tasks: card grows, list scrolls, top and bottom fades, "+ Add a task" under the card.
- Press and hold, then drag: line moves to a new place and stays there. A slow vertical scroll that starts on a line scrolls and does not move the line.
- Swipe to yesterday (Fri 4 Dec, empty: before the first day) and tomorrow (Sun 6 Dec, habits pre-filled); tap the date returns to today.
- Tapping a task's text opens the placeholder sheet.
- `npx tsc --noEmit`, `npx expo lint`, `npx jest` (31 tests) all pass.

## Not verified / not done
- Accessibility actions Move up / Move down / Remove are set but not tested with VoiceOver. Android not tested.
- Auto-scroll while dragging a line near the top/bottom edge is built but not seen in a screenshot.
- Midnight rule only checked by unit tests (not by changing the simulator clock).
- Reduced motion: code path exists, not tested with the setting on.
- The simulator database has test data from the checks (Swim 18:00, Task five/twelve/thirteen; Eat healthy and In bed at 22:00 skipped today). Delete the Expo Go app data or the app to get the clean seed again.
- **Disk space is low: 2.7 GB free** at the end of Phase 2. Do not install large extras.

## Dev server
Metro is running in the background on port 8081, started from the project folder with:
`nohup npx expo start --port 8081 > .expo/metro.log 2>&1 < /dev/null &`
(log in `.expo/metro.log`; check with `curl http://localhost:8081/status`). Open the app in the simulator with
`xcrun simctl openurl booted "exp://127.0.0.1:8081"`. Note: `npx expo start --ios` crashed after opening the app
(macOS refused its `osascript` call), so start without `--ios` and open the URL instead.
For the owner: `npx expo start` in the project folder, then scan the QR code with Expo Go on your phone.

Last heartbeat: Sat 05 Dec 00:42
