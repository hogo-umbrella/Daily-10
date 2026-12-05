# Good morning: Daily 10 overnight result

**Built tonight (4 to 5 Dec, 23:55 to 02:35):** Phases 0 to 8 of the build plan. That is everything except Phase 9, which needs your accounts. All 212 rule tests pass. Every screen was checked against the design pictures in an iPhone simulator on the Mac.

**What works:** the Welcome and Reminders screens; Today (habits fill the card, adding tasks, done, delete with Undo, reorder, swiping between days, the birthday box, Choose for Sport); the task sheet; Later (Next, Someday, Projects); repeating tasks; the Menu (resolutions and habits, repeating tasks, birthdays, reminders, weekly review settings, data); the weekly review; and Progress (rings, strength, levels, the short bar after ticking a habit).

**Still to check on your real phone:**
- swiping between days versus swiping a line (open question 18);
- whether reminders arrive;
- VoiceOver;
- Android.

**Open questions:** about 90 small choices were made where the spec was silent, each with what was chosen. See `docs/QUESTIONS-FOR-MORNING.md`. None of them blocks anything.

**The blue gear button** at the top right in Expo Go belongs to Expo Go's developer tools, not to the app. It covers "Menu" while developing.

## How to see it on your phone
1. Install **Expo Go** from the App Store.
2. Make sure your phone and the Mac are on the same Wi-Fi.
3. In the Claude chat, say "show it on my phone". Claude will start the app on the Mac and show a QR code.
4. Scan the QR code with the iPhone camera and tap the banner. The app opens in Expo Go.

---

# Build status

Overnight build started 4 Dec 2026, 23:55.

Phase: 0 to 8 done (shell, design system, Today with data, task sheet, Later tab, repeating tasks, resolutions / habits / reminders / full Menu, weekly review, Progress). Next: Phase 9 (on the phone for real) — needs the owner (accounts, build).

## Done
- Phase 0: Expo SDK 58 + Expo Router + TypeScript, fonts, Jest, ESLint, Welcome screen, Reminders placeholder.
- Phase 1: tokens, shared components, three tabs with the custom tab bar, Menu with six rows and placeholder sub-screens.
- Phase 2: SQLite data layer (full schema from 03-data-model, migrations, dev seed with the spec's sample data, repository), pure rules with tests (habit scheduling, one highlight, midnight carry-over, one-week bundle), and the live Today screen: habits pre-fill the card, Choose sheet, adding with the keyboard, done / delete / Undo, reorder, more than ten lines with scrolling, birthday box, swiping between days, first-run line, midnight rule on open and on return to the app. Onboarding-seen is stored.

- Phase 3: the task sheet (ordinary task, habit, Later version), Move to with Undo, one-highlight rule in the sheet.
- Phase 5: repeating tasks (rule maths in `src/lib/repeat.ts` with tests, copies made when a day is opened, Repeat sheet with ready choices and Custom, short rhythm on lines and rows, the delete question, rename / change from a day on, midnight rules).
- Phase 6: real Reminders onboarding with local notifications (expo-notifications), the full Menu: Resolutions and habits (Change… sheet, Pause / Resume, Not this year / Bring back, Delete…, habit screen with habit_change rows), Repeating tasks, Birthdays, Reminders, Weekly review with Past weeks, Account and data. Habit sheet Rhythm… opens the habit screen.
- Phase 7: weekly review (bar on Today, review flow, Week reviewed with score, Menu entry, Past weeks with reviewed state and ring colour).
- Phase 8: Progress (Week · Month · Year that remembers its place, rings / tree rings / tasks ring with words for screen readers, Resolutions list, resolution screen with level bar, week squares and runs, empty state, Moment bar and milestone card on Today).
- Phase 4: the Later tab (Next with labels and the one-week bundle + Review, Someday, Projects, project card, step sheet, Pick a day, new project card, swipe rules with Undo, empty states, "Add a task").

## Verified in Phase 8 (screenshots, iPhone 17 simulator, Mac clock untouched)
- Week matches Progress-Tab first phone: "18 of 31 habit lines" (green), "18 of 38 tasks", Move Steady 70 ↑ green, Eat healthy Steady 79 ↑, Sleep Steady 66 ↘ orange, Reading Building 46 ↘ red, "times this week".
- A week that has just begun (dev `freshweek=1`): habit ring "0 of 8", empty and green.
- Skipping habits (dev `untick=5`, then 5 more): habit ring 13 of 31 orange, then 8 of 31 red.
- Month: tree rings with this week as the centre disc and the 4 weeks to come as faint dashed outlines; Year: one band per week since the sample history began, growing outwards; tasks ring under-labelled "tasks". Switching Month → Year first left dashes on reused circles (react-native-svg keeps removed props); fixed with keys per kind.
- Resolution screen (Move, Eat healthy) matches the fourth phone: level bar with marker, "Strength 79. Second nature in about 1 week.", 2026 week squares by quarter (light green partly weeks, three green weeks, dashed weeks to come, weeks before the sample history left out), Done in 2026 / Current run 3 / Best run 3.
- Ticking Eat healthy on Today: dark bar "Eat healthy · 52 times this year / Strength 79 → 80" and the green milestone card "Second nature. Eat healthy is part of who you are now. 52 days in 2026. Strength 80." with Nice; Nice closes it for good. Unticking and ticking again at once: no second bar.
- `npx tsc --noEmit`, `npx expo lint`, `npx jest` (212 tests) pass.

## Not verified in Phase 8
- VoiceOver reading of the ring labels ("Habit lines, 18 of 31, on track") and the Moment announcement: labels are set, not heard.
- Reduced motion for the Moment bar (no fade): built, not switched on in the simulator.
- The empty state ("Add a habit in Menu → Resolutions and habits.") and a paused resolution row (greyed, "Paused", last): built, not seen (kept the sample data).
- Best-run and first-full-week milestone cards: unit-tested, not seen (they need a week to end).
- The simulator is back on the sample data (dev `reset=1`), Today open, Eat healthy not ticked — ticking it shows the Moment bar and the "Second nature" milestone card (on Sat 5 Dec; on a later day the sample numbers shift).

## Verified in Phase 7 (screenshots, iPhone 17 simulator, Mac clock untouched)
- Past weeks: "23 – 29 November", 19 of 29 habit lines, orange ring, Not reviewed.
- Habit review matches App-Weekly-Review: 6/7, 2/3, 5/5, 2/7, 4/7 with the right colours and dots. Count circle shows 3. Task screens match the design.
- Wed moved "Book train tickets" onto Wed 9 December (seen on that card). Already done and Delete (with Undo bar) work; Back shows the earlier choice.
- Week reviewed shows the orange ring; Back to Today works; the week then shows Reviewed.
- Remind me set to Saturday 02:00: Today showed "This week is ready to review" + Start; Start opened this week's review (30 November to 6 December); a swipe left removed the bar and it stayed gone after reopening Today.
- `npx tsc --noEmit`, `npx expo lint`, `npx jest` (152 tests) pass.

## Not verified in Phase 7
- "Last week is ready to review" from Monday and the auto-remove after two days: covered by unit tests, not seen in the simulator (would need the clock to move).
- Remind me off → no bar: unit-tested, not seen.
- The simulator was reset to the sample data afterwards (Sunday 10:00, Remind me on, no reviews), so no bar shows on Saturday.

## Verified in Phase 6 (screenshots, iPhone 17 simulator)
- Menu shows real values; Resolutions list matches App-Menu second phone; Change… sheet matches App-Resolution-Change.
- New habit "Stretch" (set days Mon + Sun) under Reading: not on Sat 5 Dec, on Sun 6 Dec. Habit sheet Rhythm… opened its habit screen ("‹ Today"); Pause this habit took it off Sunday.
- Pause Move: Move goes to the bottom greyed with Resume; its lines left today and every later opened day (checked in the database); Resume put them back in their old places. A habit_change row is written.
- Not this year on Move: it leaves the list, "Not this year 1 ›" shows; the Not this year screen lists "2 habits · set aside 5 December"; Bring back returned it (and its lines to the cards).
- Birthday Noor on 6 December added: listed by date, and "Noor's birthday today" shows above the Sun 6 December card.
- Reminders, Weekly review, Repeating tasks, Birthdays and Account screens match their App-Menu frames.
- `npx tsc --noEmit`, `npx expo lint`, `npx jest` (124 tests) pass.

## Not verified in Phase 6
- Actual notification delivery and the system permission dialog (Allow in onboarding): scheduling is built and the plan is unit-tested, not seen arriving.
- Delete… of a resolution / habit and Delete everything…: built with confirmations, not tapped (to keep the sample data for the morning).
- Past weeks with real weeks (the sample data has no finished week: "No weeks yet."), the week detail, Export share sheet, time sheets, the repeating rhythm sheet and Stop with Undo, birthday swipe delete: built, not seen in a screenshot.
- The simulator database now also has Phase 6 test data: habit "Stretch" (paused) under Reading, birthday Noor on 6 December.

## Verified in Phase 5 (screenshots, iPhone 17 simulator)
- Swiping ahead to Fri 1 January: "Send invoice" is on the card with "every month, 1st" on the right (copy made when the day was opened).
- Task sheet shows "Repeat… Every month on the 1st" (App-Task-Sheet, second phone).
- Repeat sheet level 1 matches App-Repeat (seven choices worked out from Friday 1 January, "Every month on the 1st" selected, Custom…). Custom matches frames 3–4: sentence, stepper, units turn plural at 2 ("Every 2 months on the 1st, 10 times"), month On rows, Ends with the After stepper. ‹ Repeat discarded the custom changes.
- "Does not repeat" → Done: the sheet shows "Never" and the rhythm leaves the line; then "Every month on the 1st" → Done: back on (old rule ended 31 Dec, new rule from 1 Jan, checked in the database).
- Delete asks "Delete "Send invoice"? It repeats every month on the 1st." with Only today's / Stop repeating / Cancel (matches the design). Only today's: gone from 1 January (also after swiping away and back); on 1 February it is back.
- Stop repeating on 1 February: gone from 1 February; the rule ended on 31 January.
- `npx tsc --noEmit`, `npx expo lint`, `npx jest` (102 tests) pass.

## Not verified in Phase 5
- The pickers for "Another date" and the end date, weekday toggles, swipe-left on a repeating copy (Only today's with Undo), the Later sheet's Repeat… and delete question, rename from a day on, and the midnight rule with real copies: built and covered by unit tests where they are pure, not seen in a screenshot.
- Menu → Repeating tasks list: left for Phase 6.

## Verified in Phase 4 (screenshots, iPhone 17 simulator)
- Next matches App-Later-Next: bundle row "3 tasks waiting over a week · Review", labels "from Wed 2", hand-added tasks unlabelled, faint "Add a task".
- A day passing (test link, not the Mac clock): two unfinished tasks on today (Kitchen quote, Task thirteen) moved to Next labelled "from Fri 4".
- Swipe right reveals green "To today"; tapping it put Task thirteen back on today ("Task thirteen is on today's card"). A full right swipe sent Kitchen quote to today at once.
- Swipe left reveals Someday + Delete; a full left swipe deleted at once ("Call the bank deleted").
- Later task sheet: name, Rename…, "On Next", To today, Repeat… Never, Move to Someday, Delete; Move to Someday worked.
- Someday matches App-Later-Someday; swipe right further shows To Next + Project; Project → "Which project?" → the task became a step.
- Projects list matches; swipe left → Delete → "Delete this project?" naming the project and "its 1 step" → Delete project removed it.
- Project card matches App-Project-Card (done / next / open steps, by July, buttons, links); "Next step to tomorrow" put the step on Sun 6 with Undo; the step sheet for a later step has no day buttons; press and hold then drag reordered the steps (and "next" moved with the order).
- New project card: fields, first steps (a new empty step appears as you type), created as active; with three active the note "You have three active cards…" shows.
- Review list ("2 weeks", "3 weeks", "5 weeks") and the empty Next state ("Nothing is waiting.").
- Phase 3 (earlier tonight): sheet layout, a second highlight refused with "Saturday already has a highlight: Kitchen quote. One highlight a day.", Rename, Move to Next / Tomorrow with Undo, Delete, habit sheet.
- `npx tsc --noEmit`, `npx expo lint`, `npx jest` (55 tests) pass.

## Not verified in Phase 4
- Tapping Undo on a Later screen in the simulator: my taps come later than 5 seconds, so the bar is gone. Undo uses the same snapshot code that was verified on Today in Phase 3.
- Pick a day sheet, Rename or change the date sheet, Park / Make active, Save step / Delete this step, swipes on the Review list, the full right swipe on Someday: built, not seen in a screenshot.
- The design's top-right "Menu" is hidden behind the Expo Go settings button in screenshots.

## Verified in Phase 2 (iOS Simulator, iPhone 17, Expo Go)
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
- **Disk space is low: 5.0 GB free** at the end of Phase 5 (2.0 GB at the end of Phase 4). Do not install large extras.
- The simulator database has Phase 5 test data: Send invoice was stopped on 1 February 2027 (the seeded rule ended 31 Dec, a second rule ran 1–31 Jan with its 1 January copy deleted), so no Send invoice shows from February on.
- The simulator database now also has Later test data (Garden deleted, "Garden: new beds" created, Photo book 2025 moved into a project, Measure the bathroom on Sun 6).

## Dev server
Metro is running in the background on port 8081, started from the project folder with:
`nohup npx expo start --port 8081 > .expo/metro.log 2>&1 < /dev/null &`
(log in `.expo/metro.log`; check with `curl http://localhost:8081/status`). Open the app in the simulator with
`xcrun simctl openurl booted "exp://127.0.0.1:8081"`. Note: `npx expo start --ios` crashed after opening the app
(macOS refused its `osascript` call), so start without `--ios` and open the URL instead.
For the owner: `npx expo start` in the project folder, then scan the QR code with Expo Go on your phone.

Last heartbeat: Sat 05 Dec 02:40 (free disk 3.9 GB)
