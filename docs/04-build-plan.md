# Build plan

One phase per sitting. After each phase the owner checks on his phone against `design/screens/`.

## Phase 0: set up
Prompt: "Set up the project as described in CLAUDE.md. Confirm the tech choices with me first and tell me what to install. End with the app showing the Daily 10 welcome screen on my phone."
Check: the welcome screen shows with the right fonts.

## Phase 1: the shell and the design system
Prompt: "Build the tokens, fonts and shared components from docs/02-design-system.md, and the three tabs (Today, Later, Progress) with Menu. Use placeholder content."
Check: tabs switch; Menu opens from every tab; a card with ten lines looks like the pictures.

## Phase 2: Today
Prompt: "Build Today with the data model: seed habits on the card, the Choose sheet, adding a task with the system keyboard, tap the circle, swipe right and left with Undo, more than ten tasks with scrolling, press-and-hold reorder, the birthday box, and swiping between days. Include the midnight rule that moves unfinished tasks to Next."
Check: add, finish, delete, undo and reorder tasks; add an 11th and scroll; swipe to yesterday and tomorrow; tests for the rules pass.

## Phase 3: the task sheet
Prompt: "Build the task sheet from the spec and App-Task-Sheet.png: Rename, Mark as done, Today's highlight with the one-per-day error, Move to Tomorrow / Next / Someday, Delete with Undo, and the shorter habit sheet. Leave Repeat… as a row that does nothing yet."
Check: tap a task and do each action; a second highlight on one day is refused with the message.

## Phase 4: Later
Prompt: "Build the Later tab: Next (arrivals with their label, the bundle of tasks older than a week and its review list), Someday and Projects with project cards, the swipe rules, Undo, empty states, and the task sheet's Later version."
Check: leave a task undone and find it on Next the next day with its label; swipe it back to today; delete a project after the confirmation.

## Phase 5: repeating tasks
Prompt: "Build repeating tasks from the spec, the data model and App-Repeat.png: the seven ready choices worked out from the task's day, Custom with every / on / ends and the summary sentence, the short rhythm text on the card, 'Only today's' versus 'Stop repeating', and the midnight rules. Write the tests listed in the data model first."
Check: make "Send invoice" repeat every month on the 1st and see it on 1 May by swiping ahead; delete only today's and see it return next month; stop repeating and see it gone.

## Phase 6: resolutions, habits, onboarding, Menu
Prompt: "Build the two onboarding screens and the Menu from the spec: Resolutions and habits (add, change, Pause, Not this year, Delete…), Repeating tasks, Birthdays, Reminders (morning, evening) with local notifications, Weekly review settings (Remind me, day, time, Past weeks), Account and data. Match App-Menu.png, App-Resolution-Add.png and App-Resolution-Change.png."
Check: add a resolution and a habit and see it on the next card it is due; pause it and see it leave the card; a birthday shows above the card on its day.

## Phase 7: weekly review
Prompt: "Build the weekly review from the spec, docs/07-weekly-review-notes.md and App-Weekly-Review.png: the bar on Today with its timing rules, Habit review, the count circle, one task per screen with days / Already done / Delete, and Week reviewed with the week's ring. Write tests for the bar timing first."
Check: with Remind me on, the bar appears at the set time, disappears when swiped and two days later by itself; a not-done task moved to Wednesday shows on Wednesday.

## Phase 8: Progress
Prompt: "Build Progress exactly as docs/06-progress.md describes: Week, Month and Year, the rings and tree rings, the colour rules, strength and levels, Resolutions and the resolution screen, and the Moments on Today. Write the tests for strength, levels, runs and colours first."
Check: a new week opens green; skipping habits turns the ring orange then red; the resolution screen shows the right week squares and runs.

## Phase 9: on the phone for real
Prompt: "Prepare a build I can install on my own phone, with data export and backup. Tell me what accounts I need."
Later: accounts and sync, then the website.
