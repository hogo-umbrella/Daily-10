# Questions for the morning

- Highlight shown as "Highlight: Kitchen quote" in the designs: should the app show a "Highlight: " prefix? Chose: bold text only, no prefix (the welcome card's handwriting keeps the prefix because it is a drawing).
- "I already have an account" on Welcome: there are no accounts until the last phase. Chose: it goes straight to Today for now.
- Reminders screen "Back" (Flow-03) shows plain "Back" without ‹. Kept it exactly as drawn.
- Menu row values ("4 resolutions", "5 saved", …) are sample data until the data layer exists (Phase 2/6).
- Added a developer-only page `/kit` that shows the shared components; it is not reachable from the app's own screens. Keep or remove later?
- Choose sheet: added a "Type your own…" row so What + Time can be reached (the design shows both the choices and the own fields). Chose: the row switches the sheet to What + Time.
- Usual-time chips: no stored "usual times" in the data model. Chose: times from the habit's choices first, then 18:00 / 19:30 / 20:00, at most three.
- Swipe left on a habit line: Delete makes no sense for a habit. Chose: it means "Not today" for that day, with the same Undo bar.
- Seed birthday: Lotte's birthday is put on the day the seed runs, so the birthday box shows on first open (dev seed only).
- Habit order on the card: chose one global habit order (position across resolutions) for the habit block.
- Added two small bookkeeping tables not in 03-data-model: app_meta (onboarding seen, first day, last midnight run) and opened_day (which days were filled already).
- Past days: adding a task on yesterday is allowed; it moves to Next at the next midnight run like any open task. OK?
- A highlight that moves to Next loses its highlight (it is a per-day thing). OK?
- Reorder assumes 52 pt lines; with very large Dynamic Type the drop place may be off by a line.
- Long press needs the finger to stay still for 0.3 s; moving earlier scrolls the list instead.
- Repeat copies (Send invoice on the 1st) are not generated yet: that is Phase 5 (repeat rules).
- Placeholder sheet text when tapping a task: "The task sheet comes in the next build."
- Android and VoiceOver not tested yet.
