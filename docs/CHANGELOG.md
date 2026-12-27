# Changelog

## Typing your own option for a habit — 27 Dec 2026
- The Time field takes minutes as well as a clock time: "60" becomes "60 min", "18:30" stays. No colon is added while typing any more. A habit without clock times shows 30, 45 and 60 min as chips.
- The option chosen for a day can be changed with "Rename…" in its window, for that day only.

## Any task anywhere on the day — 24 Dec 2026
- A one-off task can be dragged between habits and repeating tasks and stays there, for that day only. It no longer jumps back below them.
- Habits and repeating tasks still start each day on top, in their remembered order.
- The order is kept when another device opens the same day or a new recurring line arrives.

## The highlight is for Hogo — 23 Dec 2026
- "Choose one" under the card shows the front burner's open to-dos (next one first) instead of every line. One tap puts the to-do on today and makes it the highlight.
- "Something else for Hogo…" picks a loose task from the card. Habits can no longer be picked.
- The highlight switch asks "Is this one for Hogo?" for a task that is not a project's to-do.
- With an empty front burner the sheet leads to Projects.

## Repeating tasks grouped by how often — 22 Dec 2026
- Menu › Repeating tasks: headings from most to least often, custom rhythms under their own heading ("Every 2 weeks"). One line per task, long names end in "…", only the day on the right.
- "Add a repeating task" is at the top as well as at the bottom.
- Tap a task for its full name, which can now be changed there, and its rhythm. The new name goes to today's, later and waiting lines; earlier days and done lines keep theirs.

## Rename a project in its own window — 22 Dec 2026
- Later › Projects: tap a project's name, or "Rename…" beside it, and type. Enter, leaving the field, another row or closing the window saves; an empty name keeps the old one. The same for a back-burner title. "Rename or Done by…" is now "Done by…".

## Clean-up of old lines — 22 Dec 2026
- Lines left behind by habits that no longer exist ("7min workout + wegen", "Sport") are removed from 23 Dec 2026 on; the new habits take their place. "Daily Prep" becomes a repeating task, every day, and keeps its lines.
- Runs once on the server (`server/src/oldLines.ts`). It only writes a preview in the log until `OLD_LINES_CLEANUP=run` is set, after the owner has seen the list. Ticked lines and highlights stay.

## First update over the air — 18 Dec 2026
- The bottom of the Menu on the phone shows which version is running: "Updated 18 Dec, 21:05".
- With three or more projects in front, Okido says the right number ("Three projects are in front.").

## Ready for the next TestFlight build — 18 Dec 2026
- Updates over the air (`expo-updates`): from the next build on, most changes reach the phone without a new TestFlight build. How: docs/13-phone-updates.md.
- The one-time move of projects to the back burner: the cut-off is now 18 Dec 2026, 19:30 UTC (it was 14 Dec, before the release). A moved project gets its own change time plus one millisecond instead of the cut-off, so the move can never undo a project renamed, closed or deleted on another device.
- A project to-do that was carried over to Next (or waits in Someday) is moved when you pick it again, never added a second time.
- Two devices that start the same day before seeing each other no longer keep double habit lines and repeating tasks: after a sync one of each stays, the ticked one first. This also tidies doubles that are already there.
- Starting a day on one device no longer makes its old copies look new, so it cannot undo a tick or a move made on another device.
- A change made while a sync is under way is sent straight after it, not up to two minutes later.
- Seven packages brought to the versions Expo recommends (Expo Router 58.1, React Native 0.88.2 and others).

## Projects on the website, in the weekly review and through Claude — 14 Dec 2026
- Website, laptop: the front burner's path in a calm column with the back burner in its own column beside it (a closed card; open, it runs down its own column and never covers the path). Hover a to-do for Put on today, Tomorrow and a grip to drag it. Keys: ↑↓ point, Space done, Enter put on a day…, ⌥↑/⌥↓ move, N add, B back burner (also in the ? list). With nothing in front: Okido beside the open shelf with Start buttons. Dialogs are centred; Esc or a click outside closes them.
- Website, tablet: one column with the shelf as a card at its foot. Phone width: the iPhone page, with Move up / Move down in the to-do sheet. Typing a to-do or a title and pressing Enter keeps the field open on the web too.
- Someday → Project on the website: a Project chip in the task sheet.
- Weekly review: after the tasks it asks once "Is this still your front burner?" — Keep it, or Swap… to choose another (the old one keeps its to-dos). Skipped when nothing is in front.
- Claude connector 1.5.0: `list_projects` (the front burner with its to-dos, the back-burner titles) and `add_project` (a title on the back burner, not twice). Claude cannot start, swap, finish, edit or delete projects.
- The one-time move also runs after every sync, so a new browser or a reinstall gets the same result; it never undoes a choice made after the cut-off. The cut-off is set to this release (see docs/11-burners.md, "The cut-off").

## Projects: one front burner, the rest on the back burner — 14 Dec 2026
- Later › Projects is now one page for the project you are working on (the "front burner"): its title, "2 of 7 done · next: …", "Park or finish…", and its to-dos as a path (ticks for done, a ring for the next one, dots for the rest, the day on the right). Hold a to-do and drag it to change the order; tap it for Put on today / Tomorrow / Pick a day… / Make it next / Delete. Any to-do can go on any day.
- The other projects wait on the "back burner": a plain card at the foot of the page. Tap it to see the titles, start one (Okido asks once whether to swap) or add a title. A back-burner project is just a title until it comes to the front.
- When every to-do is ticked: "Renovation is done." with Close this project, then "Choose your next front burner" or Not now. If two projects end up in front (an older build or another device), Okido asks once which one stays.
- Today: a task from the front burner shows a small "Renovation ›" mark (tap: the project). When nothing from the front burner is on today, Okido says so quietly at the bottom with Pick one and × (hidden for the rest of the day).
- The update moves every existing project to the back burner once, with one line on Today, "Projects are on the back burner." with Choose. Nothing is deleted; the to-dos come back when a project comes to the front. The move is safe with sync: any choice made after it wins (database version 11).
- Someday → Project now makes a back-burner title from the task.
- Gone: the old project list, the "new project" screen and the three-projects limit.
- Website: works as before, with the phone layout in the middle of the screen (the laptop layout came the same day, above).
- Rules with tests in `src/lib/burners.ts` and `src/data/__tests__/burnersRepo.test.ts`.

## Website: "+ Add a task" under a full card stays open — 13 Dec 2026
- On the website, clicking "+ Add a task" under a full card opened the typing bar and closed it again at once. The page scrolls a little to keep that row above the bar, and on the web every scroll of Today's page closed the field (the phone's "close the keyboard on a drag" setting). The website now never closes the field on a scroll; Esc or a click beside the card still closes it. The iPhone and Android behaviour is unchanged. Rule with a test in `src/lib/keyboardDismiss.ts`.

## Swipe from the left edge on Today: the previous day — 12 Dec 2026
- After onboarding (Start → reminders → Today) the Welcome screen stayed underneath Today, so the iPhone's back swipe from the left edge brought it back instead of the previous day. Onboarding now clears its history before Today opens (also "I already have an account"), and the tabs can no longer be swiped back. Checked in the simulator: a swipe from the very edge shows the previous day.

## Moves reach the other devices more reliably — 12 Dec 2026
- The phone sends its changes at once when it leaves the screen (Home, app switcher, lock), instead of only 3 seconds after a change; the website does the same when the page is closed, and also syncs when its window gets the focus back.
- The server sleeps on the free plan and needs 30–60 seconds to wake. The app now wakes it as soon as it opens or comes back (a call to `/healthz`), waits up to 90 seconds for an answer when the server may be asleep (30 seconds otherwise), and after a failed sync tries again after 5, 15 and 45 seconds before the normal two-minute loop.
- A new day, when signed in: the app first brings in what the other devices changed (at most 4 seconds), then runs the midnight rule (carry-over to Next and the day's lines). Before, a device could carry a task to Next with a newer time than the move made on the other device, so the move was lost. If the server does not answer in time, the day starts as before.
- Pure rules with tests in `src/lib/syncTiming.ts`.

## The server follows the phone's time zone — 12 Dec 2026
- The phone and the website send their time zone (e.g. "Europe/Amsterdam") with every sync. The server keeps the latest one per kind of device (table `client_time_zone`, added by itself on start) and uses it for "today", "tomorrow", the passed-day check and the one-year limit in every connector tool. The phone's zone wins over the website's; until either has synced, the server uses `OWNER_TZ` (default Europe/Amsterdam). Names that are not a real time zone are ignored.
- Connector version 1.4.0: its description says dates are in the owner's current local time (and names the zone); `list_day` says "Today is … (zone)" and returns `time_zone`.

## Repeating tasks through the Claude connector — 12 Dec 2026
- Claude can add a task that repeats: `add_task` takes an optional `repeat` (weekly, monthly or yearly). The date is the first time (today or later, within a year); after that it comes back every week, month or year with no end. It is stored once, as a repeating task (the app's own repeat rule), and the app makes each day's line when the day comes. A task that already repeats with the same text, or the same open task on that first day or in Next, is not added again.
- New connector tool `list_repeating` (every repeating task still running: how often, first day, next day, from Claude or not). `list_day` shows repeating tasks on the days they fall on, labelled "repeats every …", also before the app has made that day's line. Connector version 1.3.0; its description tells Claude to add a repeating task once, never once per year, and to check `list_repeating` first. Claude still cannot change, stop or delete anything.
- App: lines of a repeating task Claude added say "from Claude" (database version 10: `repeat_rule.source`; nothing else changes). The server marks those lines "from Claude" too when the app sends them.
- App, all weekly, monthly and yearly repeats (owner, 12 Dec 2026): no pile-up. When the next date comes and the last one is still open (in Next, Someday or on an earlier card), that same line moves to the new day instead of a second line. Every day / every weekday repeats are unchanged.
- App: "Stop repeating" keeps today. Menu → Repeating tasks → Stop: today's line and the past stay, later ones go (before, today's went too). In the Delete question on a line, "Stop repeating" still deletes that line, and the rule ends on that line's day.
- The repeat mark on a card line was already there: the short rhythm in small grey text on the right ("every year, 1 Dec"), as in the design system. No new mark added.

## Projects: no step limit, Done by from a calendar — 12 Dec 2026
- A project can have any number of steps (owner, 12 Dec 2026). Gone: the ten-step limit, "A card holds ten." on a new project and "4 lines free. Tap a step to change it." under the card.
- "Done by (optional)" on a new project and in "Rename or change the date" is now a date field: tap it for a month calendar, tap a day; Clear removes it. Stored as YYYY-MM-DD and shown as "by Thu 31 Dec"; a date typed before (e.g. "July") still shows as typed until a day is picked (src/components/DateField.tsx).

## Okido 8: a finished project — 12 Dec 2026
- When every step of a project is ticked, the project card shows the happy Okido: "All six steps done." / "Close the project, or add a step?" with **Close project** (owner's wording, 12 Dec 2026; adding a step is the card's own "+ Add a step" row). Phone and website.
- Close project hides the project from Projects (status `done`, which also frees one of the three active places). It is not deleted: it stays in the data and syncs. Undo shows on the Projects list for 5 seconds.

## No tips or resolutions hint under Today — 12 Dec 2026
- Removed on the phone and the website (owner, 12 Dec 2026): the first-days tips under Today ("Tap a task to move or repeat it." and the others, line 5) and the grey "Add your resolutions in Menu → Resolutions and habits." line.

## Website: Sign out at the bottom of the Menu — 12 Dec 2026
- On the website, "Sign out" sits in the sidebar just above "Press ? for keys" (owner, 12 Dec 2026: better there than at the bottom of the Menu), so leaving a shared computer is easy. On a phone-sized window, which has no sidebar, it ends the Menu in red with your Google address. It asks first ("Sign out?"); the browser's copy goes, everything stays online and on the phone, and the sign-in page opens.
- "Are you sure" questions on the website are a 400 wide box instead of a band across a laptop screen.
- Web: changed. Phone: same (the phone signs out in Account and data, as before).

## Website, step 6: Okido on the web — 12 Dec 2026
- Okido's moments show on the website as in the app, under the card in the website's column (design page "Okido on the web": no highlight yet, Claude added tasks, back after days away, all done, toasts, Next and Someday empty, project done and the rest). All done shows ten lines, like the app.
- The three first-days tips speak of the mouse and keys on the website: "Click a task to move or repeat it.", "Press ? to see every key.", "Drag the grip to reorder." Help texts that say "tap" say "click" there (Menu descriptions, the date picker, a project's "Click a step to change it").
- Web: changed. Phone: same.

## Website, step 5: Progress, Menu and the weekly review — 12 Dec 2026
- Progress on a laptop: clicking a resolution opens it beside the list (level, the year week by week, runs), with × or Esc to close (design "Laptop — one resolution beside the list").
- The Menu on a laptop keeps its rows on the left with the open one marked, and every Menu screen opens on the right (built in step 3; checked against the designs for Resolutions and habits, Birthdays and the rest).
- Weekly review on the website: one centred column without the sidebar, as in the design. On "Not done", 1–7 pick a day, N leaves the task on Next and D is Already done; the keys are shown under the day buttons.
- Website: Close and Back on a page opened straight from its address (a bookmark or a reload) go to Today instead of doing nothing.
- Web: changed. Phone: same.

## Website, step 4: Later and projects — 12 Dec 2026
- On a laptop, clicking a project opens its card beside the list (design "Laptop — project card beside the list"): the open project's row is tinted, Close or Esc closes the card, and the card's footer says "Click a step to change it". On a tablet or phone the card opens as its own page, as in the app.
- Later's lists themselves are the app's (Next, Someday, Projects, the review row), in the website's column.
- Web: changed. Phone: same.

## Website, step 3: laptop and tablet layout — 12 Dec 2026
- On a laptop or tablet the website no longer shows the phone layout stretched wide (owner, 12 Dec 2026). From 760 wide: a sidebar with Okido, Today, Later, Progress, Menu and "Press ? for keys", and one 440 wide column in the middle. From 1120 wide: Later › Next beside Today, and the Menu rows beside the open Menu screen. Design: canvas page "Laptop and tablet (all screens)"; details in docs/10-web.md.
- Sheets (the task window and others) show as a centred dialog from 700 wide; ? (or "Press ? for keys") opens the list of keys.
- Website on a phone: a long day scrolls inside the card again instead of pushing the tab bar below the window.
- Open points settled by default: All done shows ten lines like the app; the made-up "19 of 29" line is dropped; hosting stays.
- Small web touches: orange text (weekly review counts, trend arrows) is a little darker on the website (#95591C) for contrast; ticking a circle grows it in 0.15 s (none with reduced motion); the day on screen is in the address (/today?day=2026-12-14), so it can be reloaded or bookmarked.
- Web: changed. Phone: same (the iPhone app always uses the phone layout).

## Website, step 2: Today with mouse and keys — 12 Dec 2026
- Keys on Today (design page "Mouse and keyboard"): ← → day before / after, T today, ↑ ↓ point at a line (green 2 px ring), Space done / not done, Enter opens the task sheet, Alt ↑ ↓ moves the line, ⌫ deletes it (Undo for 5 seconds), N types a new task (Enter adds it, Esc stops typing), ⌘Z (Ctrl+Z) undoes while the bar shows, Esc forgets the pointed line. 1 2 3 go to Today, Later, Progress; M opens the Menu. Keys only work outside text fields and while no sheet is open. Rules in src/lib/webKeys.ts, with tests.
- Mouse: pointing at a line tints it faintly and shows Done, Open and a grip that drags the line up or down straight away. ‹ › next to the date go a day back or forward; Today appears on any other day. The task sheet has a Close (×) button; Esc closes it too.
- Not yet: the ? list of keys, day addresses (/day/…), the 0.15 s tick, the darker orange and the laptop layout (step 6).
- Website first page: "Continue with Google" now sits right under the card at any window height, instead of at the bottom of the window (owner, 12 Dec 2026).
- A second tab of okidooo.be no longer stays blank: it says "Okido is open in another tab" and opens by itself once that tab is closed (the browser lets one tab at a time use the database; src/data/tabLock.ts).
- Web: changed. Phone: same (all of it shows on the website only).

## Website, step 1: sign-in and your data in the browser — 12 Dec 2026
- The app now also builds as a website (react-native-web; `npx expo export --platform web`), for https://okidooo.be. Details and the owner's web decisions: docs/10-web.md.
- Website first page: the Okido title, the card stack and "Continue with Google"; every other address shows it until signed in. After signing in, /auth fetches everything from the server, then opens Today.
- The website uses the same database as the phone, in the browser (expo-sqlite web), and syncs both ways through the server. Signing out on the website also clears the browser's copy.
- Server: a separate sign-in client for the website (`okido-web`) that may only return to https://okidooo.be/auth (setting `WEB_ORIGINS`), with tests; browsers from that address only may call /healthz, /token, /revoke and /api. The phone's sign-in is unchanged.
- Development screens (/dev, /kit) also open in a local website check built with EXPO_PUBLIC_WEB_PREVIEW=1.
- Web: changed (new). Phone: same.

## Everything syncs — 12 Dec 2026
- Besides tasks, birthdays and good-to-knows, the phone now keeps everything else on the server: resolutions and habits (with their changes), repeating tasks, projects and steps, reminder and weekly-review settings, finished reviews, milestones and closed birthday boxes. Deleting the app and signing in again brings it all back. Migration 9 on the phone (queues everything once when signed in); new server table `sync_record`.
- Settings rows have fixed ids and 1970-dated defaults, so saved settings win over a new install's defaults.
- A full sync keeps a task's link to its habit, repeating task or project step even if that arrives later in the same sync (foreign keys are off while applying; links still missing at the end are cleared). Today does not remove a habit line whose habit is not on the phone yet.

## Sign-in fix — 12 Dec 2026
- Sign-in (phone app and Claude) stopped after Allow: the browser protection `form-action 'self'` from the security update also blocked the redirect back to the app (daily10://auth) or Claude, so the first tap did nothing and a second said "This sign-in has expired". That rule is removed; the other protections stay.

## Okido, steps 2 to 6: Okido across the app — 12 Dec 2026
- First page: the owner's chosen title (tilted Okido with a black underline), drawn from SVG.
- Today: one Okido line under the card, by priority: yesterday's highlight is open (To today), not synced (Retry), Claude added tasks (Show), back after three or more days (Open Next), no highlight yet (Choose one: lists every open line on the card, habits and repeating tasks included, scrolls), first-days tips. Nothing else to say means no line.
- A1 ("{n} lines are still free today.") is dropped by the owner: Okido never shows it. A3 ("due tomorrow") is skipped.
- Toasts: Okido in the tick toast, "Highlight done", "<task> repeats · Back …" after setting a repeat (the task sheet now closes then). All done: the 3D Okido under the card.
- Later: fed-up Okido on the waiting-over-a-week row, "Nothing has waited over a week." after clearing it, empty Next and Someday with the 3D Okido, an idea parked six months or more (Pick up). Project card: "No step ticked in three weeks." Later switches tab when Today asks.
- Task sheet: "One highlight a day. Swap it?" (Swap / Keep) instead of the error; "Fourth time to tomorrow." (Make it smaller / Move anyway) from the fourth move. Repeating-task delete dialog: Okido and "Stopping removes every future one."
- Weekly review: Okido replaces the ring on Week reviewed (happy, calm or sad); habit review suggests fewer days for a habit done on under half its days (Adjust pre-fills, saves only on Save). Milestone card: the 3D Okido.
- Data (migration 8, local only, never sent to the server): when a project step was ticked, when a task went into Someday, how often a task moved to tomorrow. Items 13, 14 and 15 count from this version on.
- Item 8 ("project is done" / Close this project) is on hold until the owner decides.

## Okido, step 1: name, icon and first page — 12 Dec 2026
- The app is now called Okido: name under the icon, notifications, Account and data, export file, and the server's pages and Claude connector ("Okido (formerly Daily 10)"). The places where "Daily 10" stays on purpose are listed at the top of docs/09-okido.md.
- New app icon (Okido, calm) and launch screen (Okido in 3D).
- First page: the handwritten Okido wordmark replaces the "Daily 10" title; Okido (calm, 3D, 150 pt) stands at the bottom right of the card stack.
- Okido's four building blocks in `src/components/Okido.tsx` (line, toast icon, panel, large 3D) and rules in `src/lib/okido.ts` (flat below 96 pt, 3D from 96; one line with an ellipsis on the task name) with tests. Not used on other screens yet: that is step 2 onwards.

## Server security — 12 Dec 2026
- Sign-in: a refresh token whose answer was lost (phone signed out while the free server woke up) can be used again when its replacement was never used.
- The phone app may only return to daily10://auth (Expo Go's exp:// addresses no longer accepted).
- Speed limits per address on the sign-in pages, /token and /revoke (60 per 10 minutes) and on registering a client (10 per hour); at most 200 unfinished sign-ins; a full client list never pushes out a client that holds a live pass.
- Browser protections on every page: no framing, HTTPS only (HSTS), nosniff, no referrer.
- Expired passes, codes and unfinished sign-ins are removed at start-up and every hour.

## Claude adds birthdays and good-to-knows — 11 Dec 2026
- Claude connector: new `add_birthday` (name, day, month, optional birth year; repeats every year, shows in the birthday box), `add_good_to_know` (text, a day today or later, optional every year) and `list_birthdays`. `list_day` also lists the day's birthdays (with the age) and good-to-knows. No duplicates (same name and day/month; same text on the same day). The connector's description explains when to use a task, a birthday or a good-to-know. Claude still cannot tick off, change or delete anything.
- Birthdays and Good to know notes now sync with the server like tasks (migration 7 on the phone; new server tables). Older app builds keep syncing tasks.
- Birthday box: "Lotte turns 41 today" when the birth year is known, worked out each year. New birthday form: optional Year (1900 up to this year; 29 Feb only in a leap year).
- "from Claude" under birthdays and good-to-knows Claude added, in Menu → Birthdays / Good to know and in the note sheet (not on the day boxes).
- A yearly good-to-know also shows when you look at that day in a later year.

## Feedback round 1 — 11 Dec 2026
- Item 1: Rename… puts the cursor after the task name; nothing is selected.
- Item 2: "Add a task" (Today, Next, Someday): one ✓ saves and closes the keyboard; ✓ on an empty field only closes it; a quick second ✓ is ignored; text left by tapping outside stays for next time.
- Item 3: Later (Next, Someday, Projects) uses one spacing set, `LATER_SPACING` in `src/theme`: title → tabs 24, tabs 44 high with 8 between, tabs → field 24, field 52 high, field → list or empty state 32, empty heading → text 8. The add field now sits on top of each tab as its own field (Projects: "Add a project", opens the New project card); the list card shows only when it has rows.
- Item 4: Habit lines and repeating tasks ("recurring lines") always sit at the top of a day, in one order. Dragging them into a new order on any day remembers it (new `card_order` on habits and repeat rules, migration 5); today and later days already made follow it, and so does every new day. A one-off task dropped above them snaps back below; a recurring line dropped among the one-offs goes back to the group. Before the first drag the order is the old one (habits in Menu order, then repeating tasks); something new goes last. Rules in `src/lib/recurring.ts` with tests.
- Item 5: In the Today task sheet, Move to is now Tomorrow · Next · Date… (Someday left this row only; the Someday tab stays). Date… opens "Move to a date": a month calendar (Monday first, ‹ › across years), past days dimmed, today ringed, the picked day a dark-green circle, a dot under days that have tasks. The button stays off until a day is picked and reads "Move to Tue 15 Dec"; confirming closes the sheet, moves the task (last on that day, no highlight) and shows "Moved to Tue 15 Dec · Undo". The day the task is on can't be picked; today can for a task on another day. Full days are not blocked (ten is the standard, not a limit), like Tomorrow.
- Item 6: "Good to know" notes. A dated note (not a task) shows in a soft green box with an (i) above the card on every day from its From date until its Until date, under the birthdays; one line, cut off with "…", with a countdown to the last day ("19 days", "tomorrow", "today") and ×, which hides it for that day only. Tapping it opens the note sheet: Rename…, "In 19 days · Sat 6 Feb", Hide for today (with "It shows again tomorrow, until …" / "It's gone after today."), Show it… (range picker), Repeat… (Never / Every year), Delete (with Undo). Menu gets "Good to know · N saved" under Birthdays; its page is built like Birthdays, with "Add a good to know" opening "New good to know" (text, Show it…, Every year, summary line, Save off until there is text and a range). The range picker "When should it show?" has From and Until boxes and a scrolling calendar, two months in view: tap the first day, then the last (swapped if earlier); a third tap starts again. Every year: once the last day has passed, both dates move on a year (29 Feb → 28 Feb). One-time notes that ended stay in the list, greyed, under "Ended", until deleted. Stored on the phone like birthdays (new table `good_to_know`, migration 6; in Export and Delete everything). Birthday boxes now use soft clay #F3DED4 with a cake icon (no age: birth years are not stored). Rules in `src/lib/goodToKnow.ts` with tests.

## Owner changes — 5 Dec 2026
- Tapping the Today tab always returns to today's card (also from another day on Today).
- Today card lines are 56 high (was 52; briefly 60); scroll, reorder and "+ Add a task" maths follow (`layout.cardRow`).
- The app starts empty: no development seeds on start. One-time migration (database version 4) wipes everything already on the phone and shows Welcome → Reminders again.
- Birthdays: one box per birthday with "×" to close it for that day (new table `birthday_dismissal`, migration 3); rule `birthdaysToShow` with tests.
- Menu → Repeating tasks: "Add a repeating task" (name, then the Repeat sheet; starts today); rule `ruleFromMenu` with tests.

## Phase 8 — 5 Dec 2026 (overnight)
- Progress tab (Progress-Tab.png): Week · Month · Year switch that stays where it was left (also after closing the app). Week: habit-lines ring and tasks ring ("18 of 31"); Month and Year: tree rings (one ring per week, Thursday rule; Month equal bands with weeks to come dashed; Year bands growing outwards, circle growing with the year) and a tasks ring. Colours by the on-schedule rule, up to now only; every ring has a screen-reader label ("Habit lines, 18 of 31, on track").
- Resolutions list: small strength circle in the trend colour (orange one week down, red two weeks down), level · strength with arrow, times in the chosen period; paused last, greyed, "Paused".
- Resolution screen: level bar (Starting · Building · Steady · Second nature) with a marker, "Strength 70. Second nature in about 3 weeks." (hidden beyond 3 months or when going down), the year's week squares by quarter (green / light green / empty / dashed / left out), Done in the year, Current run, Best run (never goes down).
- Empty state: no habits → only the tasks ring and "Add a habit in Menu → Resolutions and habits."
- Moments on Today (Progress-Moments.png): two-second dark bar after ticking a habit line ("Move · 87 times this year", "Strength 70 → 71"), not again for the same line within a minute, no fade with reduced motion, announced to screen readers; green milestone card once (new level, new best run, first fully green week) with "Nice". Milestones are stored in the milestone table; what was already reached the first time is stored as seen.
- Pure rules in `src/lib/progress.ts` with 60 tests written first (strength, levels, second nature, trend, runs, week squares, colours, planned habit lines and tasks, ISO weeks, tree-ring bands, moments, milestones). Data in `src/data/progressRepo.ts`.
- Progress is now a small stack (`src/app/(tabs)/progress/`), so the tab bar stays on the resolution screen.
- Development only: eleven weeks of sample habit history before the review samples; dev links `untick=n` and `freshweek=1`.

## Phase 7 — 5 Dec 2026 (overnight)
- Weekly review bar on Today: "This week is ready to review" on the review day ("Last week is ready to review" from Monday) with a green Start button. Shows only with Remind me on, from the set day and time for two days; a swipe either way removes it for that week; a reviewed week has no bar.
- The review flow (no tab bar, Close keeps the decisions made so far): Habit review (dots filled / ring / faint, "6/7" coloured by the on-schedule rule), the count circle + Start, one task per screen ("Was on Wednesday", Mon…Sun + Next, Already done, Delete this task with Undo, "Not done · 1 of 3", Back to change a decision), Week reviewed (the week's ring in its colour, Back to Today). Finishing stores completed_at and week_score.
- Menu → Weekly review has a "Review this week / Review last week" row. Past weeks shows Reviewed / Not reviewed and a ring in the week's colour.
- Habit numbers count only the days a habit was active; times-a-week goals are pro-rated over active days.
- Pure rules in `src/lib/review.ts` with 28 tests (bar timing, which tasks, habit numbers, week score and colour).
- Fix: the Weekly review time now saves as soon as a full time is typed (it was lost when leaving the screen with the keyboard open).
- Development only: sample habit history and tasks for last week and this week; links `dev?reset=1` (back to the sample data) and `dev?reviews=reset` (forget reviews and bars).

## Phase 6 — 5 Dec 2026 (overnight)
- Package (with `npx expo install`): expo-notifications (local scheduled notifications only; works in Expo Go on iOS).
- Real Reminders onboarding: shows the morning and evening times; "Allow reminders" asks the system and plans the messages; "No reminders" turns them off.
- Reminders: morning card and evening check are planned 7 days ahead as local notifications and re-planned when data changes or the app comes back. The evening check is skipped on a day with nothing open; the weekly review message is skipped for a week already reviewed.
- Menu with real values (resolution count, repeating count, "N saved", "N on", review day and time).
- Resolutions and habits (App-Menu, App-Resolution-Add, App-Resolution-Change): list of resolutions with their habits, Add a habit / Add a resolution, Change… sheet (Rename…, Pause / Resume, Not this year, Delete… with a confirmation), paused resolutions greyed at the bottom, "Not this year ›" list with Bring back.
- Habit screen: name, How often (every day / times a week with a stepper / set days), Choose what it is each day with choices, card preview, Save / Add habit, Pause this habit, Delete… . Every change writes a habit_change row. A new habit starts tomorrow; edits, pause and resume apply from today, and today's and later opened cards are updated (untouched habit lines leave; returning habits come back in their place).
- The habit sheet's "Rhythm…" on Today opens the habit screen.
- Repeating tasks list: rhythm on the right, tap to change the rhythm (from today), swipe left to Stop with Undo.
- Birthdays: list by date, add / change (name, day, month chips), swipe left to delete with Undo. 29 February shows on 28 February in other years.
- Reminders, Weekly review (Remind me, day, time, Past weeks), Past weeks with a week detail, Account and data (Export my data as JSON through the share sheet, Delete everything… back to Welcome).
- Pure rules with tests: `src/lib/resolutions.ts`, `src/lib/reminders.ts` (124 tests in all).

## Phase 5 — 5 Dec 2026 (overnight)
- Repeating tasks. The rule maths is written in plain TypeScript in `src/lib/repeat.ts` (no new package), with 47 tests written first: every ready choice for two years, the 29th–31st on the month's last day, 29 February → 28 February, "last Friday", nth weekday, never / on a date / after n times, every 2 weeks / 3 days / 3 months / 2 years, Stop repeating, Only today's (exception), rename and changed rule from a day on (old rule ended, new rule), copies made only for the day that is opened or reached, and the midnight rule (every-day / weekday copies dropped, other rhythms to Next with their day).
- Copies of a repeating task appear by themselves when a day is opened or reached (never ahead); they are never the highlight, so a highlight does not carry to the next copy.
- The Repeat sheet inside the task sheet (App-Repeat): level 1 with the seven ready choices worked out from the day (+ Custom…), Done / ‹ Back; level 2 Custom with the summary sentence, the Every stepper and unit (days / weeks / months / years), On (weekday toggles, at least one on; the 1st / the first Thursday / the last day of the month / another date; for a year the date or another date) and Ends (Never / On a date / After n times). Small pickers for "Another date" and the end date (day grid and month calendar, no new package).
- "Repeat…" shows the rule ("Every month on the 1st"); the card line and Later rows show the short rhythm ("every month, 1st").
- Delete on a repeating task asks "Delete "Send invoice"? It repeats every month on the 1st." with Only today's / Stop repeating / Cancel. Rename and a changed Repeat apply from that day on; earlier days keep what they had. Moving a copy moves only that copy.
- The development "a day passes" link also moves repeat rule dates.

## Phase 4 — 5 Dec 2026 (overnight)
- The Later tab with real data, as a small stack inside the tab (the tab bar stays): Next, Someday and Projects under the title.
- Next: tasks that were not finished arrive at midnight labelled "from Mon 15" (oldest first, at the end of the list); tasks added by hand have no label. Tasks waiting over a week leave the list for one row on top, "3 tasks waiting over a week · Review"; Review shows them with how long each has waited ("2 weeks"), same swipes. Empty: "Nothing is waiting." with its line.
- One swipe rule on every Later row: right moves forward (Next: To today; Someday: To Next, further: To Next or Project), left removes (Next: Someday or Delete; Someday and Projects: Delete). A swipe all the way acts at once; every action that acts at once shows Undo for 5 seconds. Faint "Add a task" last line adds by typing (done adds and keeps the keyboard open).
- The Later task sheet: Rename…, "On Next, from Tue 16", To today, Repeat… (Never), Move to the other list, Delete.
- Projects: names only, "New project" last; swipe left asks "Delete this project?" naming the project and its number of steps. The project card: up to ten steps, done steps struck through, the next open step tinted with "next"; tap a step to change or delete it (step sheet); press and hold then drag to reorder; "+ Add a step"; "Next step to tomorrow" and "Pick a day" (only the next open step can go to a day; it lands on that day's card and stays linked); rename / change the date; park the card or make it active (max three active).
- New project card screen (no tab bar): What is it?, Done by (optional), first steps, and the note when three cards are already active (the new card then starts parked).
- Pure rules in `src/lib/later.ts` with tests: labels, bundle, wait times, first open step, ten steps, three active cards, the delete question.
- Development only: sample Later content, and a test link that pretends days have passed (`exp://127.0.0.1:8081/--/dev?pass=1&go=/later`).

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
