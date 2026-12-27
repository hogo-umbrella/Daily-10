# Product spec

## The loop
1. First run: welcome and reminders. Then, in Menu → Resolutions and habits: add resolutions and the habits under each.
2. Today: the card opens pre-filled from today's habits and from repeating tasks that fall on this day. Add tasks, mark them done, delete, reorder.
3. Midnight: the day ends by itself. Nothing to press. Unfinished ordinary tasks move to Next (Later tab) with the day they came from.
4. Later: Next, Someday and Projects hold everything that is not on a day.
5. Once a week (default Sunday 10:00): the weekly review. Long-range planning belongs to the later website.
6. Progress shows how the week, month and year are going, and how strong each resolution is.

## Screens (picture in design/screens/)

### Onboarding (`Flow-01-Welcome`, `Flow-03-Rhythm`)
- Two screens, no Menu, no step counter. Welcome: the name "Daily 10" centred (Instrument Sans 600), one paper day card, "Start" and "I already have an account".
- Reminders: morning 07:15 (your card for today), evening check 21:00 (what is still open), weekly review Sunday 10:00. One permission request: "Allow these three reminders", or "No reminders, I will open the app myself". Then Today.
- Resolutions are not asked here. Today starts with the empty card and one quiet line under it: "Add your resolutions in Menu → Resolutions and habits." (gone once there is a resolution).

### Today (`App-Home`, `App-Today-Gestures`, `App-Today-Long`, `App-Today-Order`, `Flow-07c-Task`)
- Top bar: the date and Menu. No "Today / n of 10" header, no buttons under the card, no coach text.
- Swipe the page right for the previous day, left for the next day, without limit. Tapping the date returns to today. A swipe that starts on a filled line belongs to that line.
- Birthday box above the card only on a day with a birthday. Otherwise no box and no empty slot (`App-Home`, fourth phone). One box per birthday (10 apart), each with "×": closes it for that day only; it shows again next year (owner change, 5 Dec 2026).
- Tapping the Today tab always returns to today's card, also when Today is already open on another day (owner change, 5 Dec 2026).
- The card always shows ten lines, each 56 high (owner change, 5 Dec 2026; was 52). Done lines are struck through with a filled green circle. The highlight is bold, no coloured band, on any line.
- Adding: tap any empty line and type in the bar above the keyboard; the task lands on the first free line. The first free line shows a faint "Add a task"; other empty lines are blank. Return key "done" adds the task and keeps the keyboard open; "done" on an empty bar closes it. Only when all ten lines are filled does a small text "+ Add a task" appear under the tenth line (plain muted text, 44 high tap area). Extra tasks become line 11 and further.
- More than ten: the card scrolls between the fixed top bar and tab bar, with a soft fade where content continues and a thin scroll indicator (`App-Today-Long`).
- Tap the circle or swipe right = done. Swipe left = Delete with Undo for 5 seconds. Tap the text = task sheet.
- Order, in three steps (these are instructions for building, not text shown in the app): 1. Press and hold a task; it lifts off the card. 2. Drag it up or down; the other tasks make room. 3. Let go; the order is kept, and the highlight stays bold wherever it sits. Works for every line. Any task can go anywhere, also a one-off task between habits and repeating tasks; that place is for that day only (owner, 24 Dec 2026). When habits and repeating tasks change order among themselves, that order is remembered for every day from then on. A new day starts with them on top in that order, then the other tasks; adding a task puts it on the first free line (`App-Today-Order`).
- A habit that needs a choice ("Sport") shows "Choose" next to it until it has been made concrete, at any time of day. Choose opens "What will it be today?" with the habit's choices (one line each, no explanations) and "Not today"; Add puts the choice on the line ("Padel 18:00"); "Just write Sport" keeps the plain name. Typing your own: What + Time fields with chips. Time is how long or when: "60" becomes "60 min", "1830" becomes "18:30", nothing changes while typing. The text chosen for a day can be changed afterwards with "Rename…" in the task sheet; that is for that day only, the habit keeps its name (owner, 27 Dec 2026).

### Task sheet (`App-Task-Sheet`)
Tapping a task's text opens one bottom sheet. Tapping outside closes it. Rows that open a further step end in "…". Groups are separated by space, not lines. Every row is at least 44 high.

Ordinary task on Today, top to bottom:
1. The task name, with "Rename…" on the right (opens the keyboard with the name selected).
2. "Mark as done" (primary button; "Mark as not done" when it is done).
3. "Today's highlight" switch. If the day already has another highlight, the switch stays off and shows: "<Day> already has a highlight: <name>. One highlight a day." Highlights are for Hogo (owner, 23 Dec 2026): for a task that is not a project's to-do the switch first asks "Is this one for Hogo?" (Yes, it is / No). The other way to set it is "Choose one" under the card: the front burner's open to-dos, the next one first; one tap puts it on today as the highlight. "Something else for Hogo…" lists the loose tasks on the card, never habits. There is no switch above the keyboard.
4. "Repeat…" with the current rhythm on the right ("Never", "Every month on the 1st").
5. "Move to": Tomorrow, Next, Someday. Acts at once, closes the sheet, Undo for 5 seconds.
6. "Delete". A single task: deleted at once with Undo. A repeating task: a question "Delete "<name>"? It repeats <rhythm>." with "Only today's", "Stop repeating", "Cancel".

Habit line: a shorter sheet. Name, "A habit, from your resolution <name>", "Mark as done", "Not today · Skip" (takes it off today's card only), "Rhythm… · <current rhythm>" (opens the habit's edit screen in the Menu). No Rename, Repeat, Move or Delete.

Task in Later (Next or Someday): name with "Rename…", where it sits ("On Next, from Tue 16"), "To today" (primary), "Repeat…", "Move to" the other list, "Delete".

### Repeating tasks (`App-Repeat`)
A repeating task is an ordinary task with a repeat rule. Example: "Send invoice", every month on the 1st. Opened from "Repeat…" in the task sheet. Two levels.

Level 1, ready choices, worked out from the day the task is on (example Thursday 1 April):
- Does not repeat
- Every day
- Every weekday (Monday to Friday)
- Every week on Thursday
- Every month on the 1st
- Every month on the first Thursday (use "last" when it is the last such weekday of the month)
- Every year on 1 April
- Custom…
One tap selects; "Done" saves; "‹ Back" returns without change.

Level 2, Custom:
- A sentence on top always states the result in plain words ("Every 2 weeks on Monday and Thursday, 10 times").
- "Every" stepper (− n +, minimum 1) and the unit: day, week, month, year.
- "On", depending on the unit. Week: seven round weekday toggles, at least one on. Month: the date / the nth weekday / the last day of the month / another date (date picker). Year: the date.
- "Ends": Never / On a date / After n times.

Rules:
- The task appears on the card on each day the rule gives, by itself.
- A date a month does not have (29th to 31st) falls on that month's last day. 29 February in a non-leap year falls on 28 February.
- Mark as done, Move and "Only today's" delete affect only that day's copy. Rename and a changed Repeat apply from that day on; earlier days keep what they had.
- "Stop repeating" ends the rule the day before and removes today's copy; past days stay.
- On the card and in lists the rhythm shows short, in small grey text on the right: "every day", "weekdays", "every Thursday", "every month, 1st", "every month, 1st Thu", "every year, 1 Apr", custom: the shortest clear form ("every 2 weeks").
- Missed at midnight: a copy of an "every day" or "every weekday" task is simply dropped (the next one is there tomorrow). A copy of any other rhythm moves to Next like an ordinary task, labelled with its day; the rule carries on.
- A repeating task can be the highlight of one day; that does not carry to the next copy.
- Repeating tasks are not habits: no resolution, not in Progress, not in the weekly review figures. The resolutions setup is unchanged.

### Later tab (`App-Later-Next`, `App-Later-Someday`, `App-Project-Card`, `App-Project-Step`, `App-Project-New`)
No week view and no planning of days.
- Three buttons under the title: Next, Someday, Projects (44 high). Next opens first. Title and buttons stay fixed; a long list scrolls like Today.
- One rule for swipes: right moves a task forward, left removes it. Every swipe that acts at once shows Undo for 5 seconds. No divider or stroke around a swiped row. Tapping a row opens the task sheet.
- Next: tasks not finished, and tasks put there by hand. Unfinished ordinary tasks arrive at midnight labelled "from Mon 15"; hand-added tasks carry no label. Swipe right: To today. Swipe left: Someday or Delete; left all the way deletes at once. Last line: faint "Add a task".
- Older than one week: those tasks leave the main list and are bundled in one row on top ("3 tasks waiting over a week · Review"). Review opens the full list with how long each has waited, same swipes, "‹ Back" returns.
- Someday: swipe right: To Next; further right: choose To Next or Project; right all the way: to Next at once. Swipe left: Delete.
- Projects: names only. Tap opens the project card (10 lines; tap a step to change it; press and hold then drag to reorder steps, no buttons; by-when date; only the next open step can go to a day: "To tomorrow's card" or "Pick a day"; max 3 active). Swipe left: Delete after a confirmation naming the project and its number of steps. Last line: "New project".
- Empty states: "Nothing is waiting.", "Nothing here yet."

### Weekly review (`App-Weekly-Review`)
Getting there:
- If Menu → Weekly review → "Remind me" is on: at the set day and time (default Sunday 10:00) a notification, and a bar on Today: "This week is ready to review" + Start. From Monday the same bar says "Last week is ready to review". Swipe the bar away (either direction) to remove it for that week. Left alone, it removes itself two days after it appeared (Tuesday 10:00).
- Remind me off: no notification and no bar. The review is always reachable via Menu → Weekly review.
- The review hides the tab bar. Close on every screen keeps what was decided.

Screens:
1. Habit review: title "Habit review" (Monday to Sunday is this week on Sunday), the dates under it, one line per habit with its seven days as small dots (filled done, ring missed, faint not planned) and "6/7". The number is coloured by the on-schedule rule (green ≥ 70%, orange 50–69%, red < 50%). Next.
2. Count: a big green circle (like the app icon) with the number of tasks not done this week, "tasks not done", "Ready to review, one at a time.", Start. No list.
3. One task per screen: the task as a card with "Was on Wednesday", "When this week?" with Mon … Sun and Next (leave it in Next). Tapping a day moves it there and shows the next task. "Already done" marks it done (it happened or is no longer needed). "Delete this task" in small text. Counter "Not done · 1 of 3".
4. Week reviewed: only this week's ring in its colour (habit lines of the week, on-schedule rule), centred, "Week reviewed", Back to Today.
Which tasks: open tasks whose came_from_date falls in the reviewed week (they are on Next). No written questions, no suggestions, no Later or projects step.

### Progress tab (`Progress-Tab`, `Progress-Moments`)
Full rules, colours and calculations: `docs/06-progress.md`. Short version:
- Switch on top: Week · Month · Year (current week Mon–Sun, current month, 1 January to today). Same layout in all three; the switch remembers its place.
- Week: two rings, habit lines (12 of 29) and tasks (18 of 46). Month and Year: tree rings = habit lines, one ring per week, and a tasks ring.
- Under it "Resolutions": one row per resolution with a small strength circle, level and arrow, and how often it was done in the period. Tap a resolution: level bar, 2027 week by week (one square per week), Done in 2027 / Current run / Best run.
- Moments on Today: when a habit line is ticked, a dark bar for two seconds: "Move · 87 times this year" and "Strength 70 → 71". A real milestone (new level, best run, first full week) shows once as a green card at the top of Today with "Nice".

### Menu (`App-Menu`, `App-Menu-Explain`, `App-Resolution-Add`, `App-Resolution-Change`)
Six rows; "‹ Menu" goes back; rows 52 high.
1. Resolutions and habits: one screen, the resolution as heading with its habits beneath; tap a habit to change its name and how often (every day / times a week / set days, optional "Choose what it is each day" with choices); "Add a habit" faint last line under each resolution, "Add a resolution" at the bottom. Empty state "No resolutions yet." Change… on a resolution opens a sheet: Rename…, Pause (stops for now, resume any time: habits leave the card, nothing deleted, Resume in the list), Not this year (kept aside; found under a last line "Not this year ›", Bring back), Delete… (asks first: its habits and history go too). A habit screen has "Pause this habit" and "Delete…".
2. Repeating tasks (owner change, 22 Dec 2026): grouped under how often, from most to least often ("Every day", "Every week", "Every month", "Every year"); a custom rhythm has its own heading ("Every 2 weeks"), all seven days counts as every day. One line per task: a long name ends in "…", on the right only the day ("Friday", "the 1st", "16 Oct"), rows in calendar order. Tap a task: a sheet with the full name (can be changed) and "Repeat…"; Done saves from today, Cancel saves nothing. Swipe left to stop; faint line "Add a repeating task" at the top and at the bottom: type the task (done saves), then the Repeat sheet; the rule starts today (owner change, 5 Dec 2026).
3. Birthdays: name and date; tap to change; swipe left to delete; "Add a birthday" last line.
4. Reminders: Morning and Evening check, each with a time and a switch ("2 on").
5. Weekly review: Remind me switch, Day (M … S), Time, Past weeks ›. The only place the review time is set. Past weeks: see docs/05, item 14.
6. Account and data: signed in as, Export my data…, Sign out, Delete everything… (asks first).

### Typing (`Kit-Input`, `App-Typing`)
Keyboard per field is listed in the design system. The Choose sheet for a habit with choices: "What will it be today?", the choices as one-line options, Add, and "Just write "Sport"".

## Habit scheduling rules
- Every day: on every card. Set days: on those weekdays.
- Times a week: on the card each day until the week's count is reached; "Not today" takes it off today and it returns tomorrow.
- Habits never move to Next. A habit not done at midnight counts as missed for that day (or as not planned, if "Not today" was used and the week's target is still reachable).

## Sample data used in the designs (development only; never loaded automatically: the app starts empty, owner change 5 Dec 2026)
Resolutions and habits: Move (7-minute workout every morning; Sport 3 x a week, needs a choice), Eat healthy (Eat healthy, daily), Sleep (In bed at 22:00, daily), Reading (Read 20 min, daily).
Repeating task: Send invoice, every month on the 1st.
Reminders: morning 07:15, evening check 21:00. Weekly review: Sunday 10:00, Remind me on.
Today sample: Highlight: Kitchen quote, 7-minute workout, Sport (Choose), Eat healthy, Read 20 min, In bed at 22:00. Projects: Renovation, New York trip, Garden.

## Not in the app
Scanning paper cards. A button to close the day. Suggestions under the card (the app itself never suggests). A week view. Written review questions. Points, badges, confetti, streak alarms. The website (long planning) comes after the app. No social features, no widgets for now.
