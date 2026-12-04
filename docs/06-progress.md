# Progress: how it reads, how to colour it, how to calculate it

Screens: `design/screens/Progress-Tab.png`, `design/screens/Progress-Moments.png`. Text below is copied from the design notes.

## 1. Screens

```
HOW TO READ PROGRESS
Shown to nobody in the app. For reading the design and building it.

THE TAB
Today · Later · Progress. Progress opens on Week. A switch on top: Week · Month · Year. It stays where you left it. The screen keeps the same layout in all three; only the period changes.

WEEK (current week, Monday to Sunday)
Two rings side by side.
• Habit lines: habit lines done of habit lines planned this week (example 12 of 29).
• Tasks: all lines ticked on the card (habit lines included) of all lines planned this week (example 18 of 46).
Each ring fills as the week goes.

MONTH (current calendar month)
Two circles.
• Tree rings = the habit lines, one ring per week of this month (4 or 5). Weeks still to come: faint dashed outline.
• Tasks ring: tasks done of tasks planned this month.

YEAR (1 January to today)
Two circles.
• Tree rings = the habit lines, one ring per week so far.
• Tasks ring: tasks done of tasks planned this year.
Under each circle a short label. No dates, no extra text.

RESOLUTIONS (list under the circles)
One row per resolution (Move, Eat healthy, Sleep, Reading): small strength circle, level and arrow, and how often it was done in the chosen period (times this week / month / year). Strength and level are always today’s, whatever the switch says.

TAP A RESOLUTION
1. Level bar: Starting · Building · Steady · Second nature, marker at today’s strength, line “Strength 70. Second nature in about 3 weeks.”
2. 2027, every week: one square per week, a row per quarter (Jan – Mar … Oct – Dec).
3. Three numbers: Done in 2027 (times), Current run (weeks), Best run (weeks).
No minutes or hours: not every habit can be timed.
```

## 2. Colours (program exactly)

```
HOW TO PROGRAM THE COLOURS
Three colours only: green #3F5B45, orange #C27A2C, red #A63D32. Never black, never white inside a ring.

1 · ON SCHEDULE (rings and tree rings)
score = lines done ÷ lines planned up to now
(up to now = from the start of the period until the current moment; lines planned later today or later in the period do not count yet).
• score ≥ 0.70 → green
• 0.50 to 0.69 → orange
• below 0.50 → red
• nothing planned yet → green
So a week, month or year that has just started is green while you keep up. It can only become orange or red when you fall behind what was planned so far.
Habit-lines ring and tree rings use habit lines; tasks ring uses all lines.
Each finished week in the tree rings keeps the colour of its own score over the whole week.

2 · STRENGTH TREND (small resolution circles, arrow, “down” words)
Compare strength at the end of each of the last two weeks.
• not lower than a week ago → green, arrow ↑ (or → if equal)
• lower than a week ago → orange, arrow ↘
• lower two weeks in a row → red, arrow ↘
Back to green as soon as a week goes up.

3 · WEEK SQUARES (tap a resolution)
• green: the resolution’s goals for that week were met (e.g. 3 of 3)
• light green #A9BBA8: partly (at least once, goal not met)
• empty, thin outline: not done that week
• dashed: week still to come

DRAWING THE TREE RINGS
• Centre = first week, a filled disc in its colour. Each next week is a band around it. Newest week on the outside.
• Between weeks a gap of 1.5 px (smaller if a band is very thin: max 25% of the band). No other white.
• Month: all weeks equally wide.
• Year: widths grow gradually towards the outside (weight 0.3 + 1.3 × (i ÷ (n−1))²), so recent weeks get the most room and all 52 fit.
• Year circle grows with the year: 30% of full size in week 1, full size in week 52.

ALWAYS WITH WORDS
Numbers, arrows and level names stay next to every colour, so it also reads without colour (and for screen readers: “Habit lines, 12 of 29, on track”).
```

## 3. Calculations

```
HOW TO CALCULATE
Shown to nobody in the app.

HABIT LINE
One habit due on one day, as it appears on the card. “Sport, 3 times a week” = 3 habit lines a week. Done when ticked.

TASK
Any line on the card, habit lines included. Done when ticked. Deleted lines are not counted; moved lines count on the day they end up.

STRENGTH (0 to 100), per resolution (from the habit lines of its habits)
Exponential smoothing on the days the habit is due (as in Loop Habit Tracker):
strength = strength × (1 − f) + (done ? 100 × f : 0), with f ≈ 0.05 for daily habits (scale f to the habit’s rhythm).
Rises quickly at first, slower later; one missed day lowers it only a little. A daily habit reaches about 80 after a month.
Not-planned days (e.g. weekend for a 5-days habit) leave it unchanged.

LEVEL
• Starting: 0 to 24
• Building: 25 to 49
• Steady: 50 to 79
• Second nature: 80 to 100
“Second nature in about 3 weeks” = days until strength reaches 80 if the habit keeps its pace of the last 4 weeks; hidden when it would be more than 3 months.

DONE IN 2027
Number of habit lines of this habit ticked since 1 January.

CURRENT RUN / BEST RUN
Weeks in a row where the habit’s weekly goal was met (green squares). A partly week ends a run. The current week counts once its goal is met. Best run never goes down.

TIMES THIS WEEK / MONTH / YEAR
Habit lines of that habit ticked in the chosen period.

EDGE CASES
• No habits yet: the tab shows only the tasks ring and “Add a habit” in Menu, Resolutions and habits.
• Paused habit: not counted while paused; its row shows Paused.
• New habit mid-year: its squares before it existed are left out, not empty.
```

## 4. Moments on Today

```
MOMENTS

WHERE THE GOOD FEELING HAPPENS
Not on a dashboard you visit, but at the moment you do it. Tick a habit and for two seconds you see what it adds up to: “Move · 87 times this year”, strength 70 → 71. Quiet, no sound, no confetti.

MILESTONES
Only real ones: a new level (Building, Steady, Second nature), a best run, the first full week. One card on Today, Nice to close.
```

## 5. Why (research)

```
PROGRESS, RETHOUGHT

WHAT THE RESEARCH SAYS
• Progress itself is the strongest motivator, even small wins (Amabile, The Progress Principle). Setbacks weigh 2 to 3 times more, so never lead with a loss.
• Every action is a vote for who you want to become (James Clear). So count votes that only add up.
• Habit strength (Loop): rises fast at first, slower later, and a short break barely hurts. Daily: 80 after a month.
• Trends: compare recent weeks with your own year, not with perfect (Apple Fitness compares 90 days with 365).
• Closer to a goal, more effort (goal gradient). So show the next level and how close it is.
• Missed is empty, never red (your progress skill).

THE PLAN
1. A good feeling at the moment of doing (Moments).
2. One picture of the whole year that only grows (rings).
3. Levels in words per resolution, with the next one in sight.
4. Totals in real things: hours read, workouts, early nights.

WHAT IT IS NOT
No points, badges, coins or streak alarms. Calm, in the paper style.

COLOUR · FOR BUILDING IT
Dark green: steady or going up.
Orange: strength went down last week (one week).
Red: strength went down two weeks in a row.
Applies to the strength circle and the arrow; the habit’s curve stays green. Back to green as soon as a week goes up again. Arrow and words always next to the colour, so it also works without colour.

NUMBERS
Sample year: 11 weeks, 4 January to 21 March 2027. All invented, but they add up.
```

