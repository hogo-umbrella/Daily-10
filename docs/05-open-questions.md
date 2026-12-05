# Decisions (all answered by the owner on 4 December 2026)

Build these exactly. Only item 18 still needs a check on a real phone.

## Progress and counting
1. **Planned habit lines for "times a week" habits:** spread over the week. Planned so far = goal × days passed ÷ 7, rounded down (Sport 3×/week on Wednesday = 1 planned).
2. **Planned tasks:** a line counts as planned for the day it was on the card at midnight, done or not. Deleted lines and lines moved away before midnight do not count; a moved task counts on the day it ends up.
3. **Strength of a resolution with several habits** (Move = workout + Sport): the average of its habits' strengths, weighted by how many habit lines each has per week.
4. **Week squares for such a resolution:** green when every habit met its weekly goal; light green when at least one line was done; empty when none.
5. **Which month a week belongs to:** the month that holds the week's Thursday (ISO rule). Weeks run Monday to Sunday; the year's weeks follow ISO numbering.
6. **"Second nature in about n weeks":** from the strength trend of the last 4 weeks; hidden when more than 3 months away or when strength is going down.
7. **Runs:** only green weeks count; a light green (partly) week ends the current run. Best run never goes down.
8. **Moment bar after ticking:** only for habit lines, not ordinary tasks; not shown again if the same habit was unticked and ticked within a minute.
9. **Milestones (green card on Today, shown once each):** a new level reached, a new best run, the first fully green week of a resolution. Never for going down.
15. **Progress with no data yet:** rings start empty and green ("0 of 29").
16. **Paused resolution in Progress:** last in the list, greyed, "Paused", no colour.

## Weekly review
10. **Tasks not done:** open tasks on Next whose came_from_date falls in the reviewed week, oldest first. Tasks already put on a day are left out.
11. **Review not done:** the week stays "Not reviewed" in Past weeks. No second reminder.
12. **Habit review numbers for a habit added or paused during the week:** only the days the habit was active count.
14. **Past weeks** (Menu → Weekly review → Past weeks): the earlier design, plus the week's ring colour. A list grouped by month; each row shows the week's ring in green / orange / red, the dates as title, a small line ("19 of 29 habit lines done"), "Week 11 ›" on the right, and a check (reviewed) or an empty ring (not reviewed). No lines above or below the month groups. Opening a week: status line ("Reviewed on Sunday 21 March" / "Not reviewed"), a Habits card with M–S day dots and "6 of 7" per habit, and a Tasks card (done / moved to Next). Empty state: "No weeks yet." Ask the owner for the screen if anything is unclear; it is not in design/screens.

## Today
13. **First-run Today** (no resolutions, no tasks): the empty card with the faint "Add a task", and under the card one quiet line: "Add your resolutions in Menu → Resolutions and habits." The line disappears once there is a resolution.

## Platform
17. **iPhone and Android**, one codebase with Expo, tested first on the owner's own phone.
18. **Still to check on a real phone in Phase 2:** swiping between days versus swiping a line. A swipe that starts on a filled line belongs to the line; anywhere else it changes the day.
19. **Time zones:** the phone's local time decides midnight and notification times.

## Decided earlier
- Day ends by itself at midnight. Unfinished ordinary tasks go to Next; habits do not.
- One highlight per day, set only in the task sheet.
- Repeating tasks are not habits.
- Weekly review: habit review → count → one task at a time → the week's ring. No written questions, no suggestions.
- Progress: Week · Month · Year; colours green / orange / red by the on-schedule rule; strength and levels per resolution.
- Words: resolutions (Move, Eat healthy, Sleep, Reading), habits under them, habit lines, tasks.
- English only for now.

## Owner changes, 5 Dec 2026
These override the spec where they differ.
- 5 Dec 2026 — Today tab: tapping it always jumps back to today's card, also when Today is already the active tab and another day is shown.
- 5 Dec 2026 — More room on the card: Today card lines are 56 high (was 52; 60 was tried and left too little room for "+ Add a task" under a full card); circle and text stay vertically centred, tap areas at least 44. Other rows (Menu, Later) stay 52.
- 5 Dec 2026 — No sample data: the app starts completely empty. The development seeds no longer run on start (only from the dev-only `/dev` route). A one-time migration (database version 4) empties everything already on the phone (resolutions, habits, tasks, repeating tasks, birthdays, projects, history, reminders and review settings back to defaults) and shows onboarding again (Welcome → Reminders). It runs once per phone; sign-in/sync state is left alone.
- 5 Dec 2026 — Birthday boxes: one box per birthday, stacked 10 apart, each with a "×" (44 pt tap area, VoiceOver "Close <Name>'s birthday"). "×" = taken care of: gone for that day only, stored per birthday per date (table birthday_dismissal); it shows again next year. No Undo (nothing is deleted).
- 5 Dec 2026 — Menu → Repeating tasks gets a faint last line "Add a repeating task": type the task (done saves), then the Repeat sheet; the rule starts today and lands on today's card when today matches. Choosing "Does not repeat" adds nothing.
