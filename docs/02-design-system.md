# Design system

Calm, tactile, paper and warm neutrals. The day card is the most prominent thing on Today.

## Colour
| Token | Hex | Use |
|---|---|---|
| bg | #F6F2EA | screen background |
| ink | #25221D | text, primary button |
| muted | #655E53 | secondary text (min 12 pt) |
| muted-strong | #4B453C | labels, notes |
| green | #3F5B45 | the one accent: done, selected, add |
| green-tint | #E6ECDF | selected blocks |
| card | #FFFDF8 | Today card, fields |
| hairline | #DAD3C5 / #E5DFD3 | dividers / lines on the card |
| field-border | #A39B8C | text fields at rest |
| next | #EFE6D2 | Next card |
| someday | #C9A77E | Someday card |
| project | #E4E7DA | project card |
| birthday | #F3DED4 | birthday box (soft clay, cake icon; feedback round 1) |
| goodToKnow | #DDE6DD | "Good to know" box, band between two picked days in the range picker |
| pickGreen | #2F4A3A | picked day in a calendar, (i) icon of a "Good to know" |
| delete | #9B4B3B | swipe-left Delete only |
| progress-orange | #C27A2C | Progress: a bit behind / strength down one week |
| progress-red | #A63D32 | Progress: behind / strength down two weeks |
| light-green | #A9BBA8 | week square partly done |
| ring-track | #D6DECF | empty part of a progress ring |
| keyboard-bar | #EAE4D8 | bar above the keyboard |

No pure black, no gradients. Orange and red are used only in Progress and the weekly review, always next to a number or word.

## Type
- UI: Instrument Sans 400 / 500 / 600.
- Titles: Newsreader 400 / 500 (screen title 24). Welcome wordmark: "Daily 10" in Instrument Sans 600, 54, letter-spacing −0.04em, centred.
- Handwriting preview only: Caveat 500.
- Sizes: body 15 to 16, labels 13, small 12, card label 11 uppercase with 0.14em tracking.

## Layout
- Design frame 390 x 844. Screen padding 20 left and right, 56 top.
- Top bar 44 high: title or Back on the left, Menu on the right.
- Tab bar 56 high: Today, Later, Progress; the active tab is weight 600 with a 2 px ink line on top.
- Primary button: 52 high, radius 8, ink background, card-coloured text. Secondary: same with 1 px ink border.
- Cards: radius 4, soft shadow (0 12 28 rgba(60,40,20,0.14)), rows 56 high on the Today card (owner change, 5 Dec 2026; was 52), circle 11 with 1.5 border.
- Highlight row: same as any line, text weight 600. No coloured band.
- Give cards room: at least 10 to 14 between blocks.

## Components
- Card line (56 high; circle and text vertically centred, tap areas at least 44): rest / done (struck, filled green circle) / highlight (bold) / typing (caret) / first empty line with faint "Add a task" (#787063) / repeating (short rhythm in 12 px muted text on the right).
- Field: label 13 above; box 48 high, radius 8; focused = 2 px green border and green caret.
- Segments: equal buttons 44 high, radius 8, selected = ink (navigation) or green (choices).
- Switch-style choice: pill with Yes / No.
- Sheet: slides up, radius 16 top, dimmed screen behind.
- Undo bar: ink background, card-coloured text, "Undo" on the right, 5 seconds.
- Birthday box (only rendered when there is a birthday that day; otherwise nothing, no reserved space): birthday colour, radius 8, 40 high, "<Name>'s birthday today". One box per birthday, stacked 10 apart, each with a small "×" on the right (44 pt tap area, VoiceOver "Close <Name>'s birthday"): taken care of, gone for that day only (owner change, 5 Dec 2026).

## Keyboards
Use the phone's own system keyboard everywhere. Do not build a custom keyboard. The drawn keyboards in the designs only show which type opens; their colours are not a spec.

| Field | Keyboard type | Return key | Bar above the keyboard |
|---|---|---|---|
| Today / Later: add a task | default text | done: adds the task and keeps the keyboard open; on an empty field it closes the keyboard | only the text being typed |
| Habit, resolution, project names and steps | default text | done: saves | none, or one line of context |
| Next and Someday: new line | default text | done: adds | none |
| Habit choice: time | digits with punctuation (iPhone) | done: adds | Done button, plus the habit's times or minutes as chips |
| Reminders: time | number pad or the system time picker | number pads have no return key | Done button |
| Habit: times a week | number pad | none | Done button |
| Birthdays: day; pick a date | number pad for the day plus month chips, or the system date picker | none | Done button |

Rules:
- The return key can only carry a system label (done, go, next, search, send). There is no "Add" key and its colour cannot be set; do not try to imitate one.
- No separate Add button next to the text field: the return key is the one way to add.
- Tapping outside the field or dragging the keyboard down also closes it.
- Capitalise sentences. Content scrolls so the focused field stays above the keyboard.
- Check the current React Native / Expo documentation for returnKeyType, submitBehavior, keyboardType and InputAccessoryView before building.

## Gestures on a card line
- Swipe right: reveals green "Done"; a full swipe commits. Swipe right again on a done line: "Not done".
- Swipe left: reveals "Delete"; tap or full swipe commits; Undo bar for 5 seconds.
- Tap the circle: done / not done.
- Press and hold (about 0.3 s): the line lifts (rounded, shadow, a two-line grip on the right) with a light haptic. Drag vertically; a tinted slot shows where it will land and the other lines slide. Let go to drop. The list auto-scrolls near the top and bottom edge when there are more than ten tasks.
- Telling the gestures apart: a horizontal move that starts at once is a swipe (done / Delete, or change day outside a line); holding still first starts a reorder; a vertical move that starts at once scrolls.
- Accessible alternative for reordering: VoiceOver / TalkBack actions "Move up" and "Move down" on each line.
- Every gesture has a non-gesture alternative: the circle tap and the task sheet (tap the text) offer done, move and Delete.
- Tap the text of a task: the task sheet (bottom sheet, 16 radius top corners, background bg, 20 side padding, 12 between groups; primary button 52 high ink; rows 48 high; "Move to" chips 44 high with 1 px ink border; Delete in the delete colour; switch 52 x 32, green when on). Repeat uses the same sheet with radio rows 48 high, a − n + stepper and round weekday toggles, all 44 or more.
- Light haptic on commit. With reduced motion, no slide animation.

## Swiping between days (Today tab)
- Swipe right on the Today page: go to yesterday. Swipe left: go to the next day (tomorrow, and further).
- The date in the top bar changes with it; tapping the date returns to today.
- A swipe that starts on a filled card line belongs to that line (right = done, left = Delete). A swipe that starts anywhere else on the page (top bar, birthday box, empty lines, the space under the card) changes the day. Confirm this split with the owner on a real phone before finalising.
- Past days can be read and corrected; future days can be planned.

## Motion
Short and functional only: sheet up/down, line strike-through, swipe, a ring filling (200–400 ms), the two-second bar after ticking a habit. No confetti. Respect reduced motion.

## Progress components
- Progress ring: 160 (Week, Month/Year tasks) or 108; track ring-track, stroke 18 (12 when small), round cap, starts at 12 o'clock; centre text "12 of 29" and a small label.
- Tree rings: see docs/06-progress.md (filled bands, 1.5 px gaps, centre = first week).
- Strength circle: 40, stroke 5, coloured by strength trend.
- Level bar: four segments light → dark green, marker 18 with ink outline.
- Week squares: 18 x 18, radius 4, gap 4, 13 per row, quarter label left.

## Voice
Plain, short, never guilt. Buttons say what happens: "Add", "Start", "Back to Today", "Already done". Words used in the app: resolutions (Move, Eat healthy, …), habits (what you do for them), habit lines, tasks.
