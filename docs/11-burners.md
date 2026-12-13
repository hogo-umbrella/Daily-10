# Projects: front burner and back burner

Design proposal, 13 Dec 2026. Not built yet: the owner approves the pictures first.
Pictures: `design/screens/App-Burners.png` (phone, a–h) and `design/screens/Web-Burners.png`
(laptop). Exact styles: `design/source/App-Burners.dc.html`, `design/source/Web-Burners.dc.html`.

## The idea (from Make Time)
You work on one project at a time. That one is on the **front burner**: it has to-dos. Every
other project waits on the **back burner** as a short title only. When the front burner is
finished, you take one from the back burner and only then fill in its to-dos. You can note big
projects without having to plan them yet.

This replaces "max 3 active project cards" and "Park / Make this card active" in
`01-product-spec.md`.

## Rules
1. **One front burner.** Zero or one project is on the front burner, never two.
2. **Back burner = a title.** No description, no to-dos, no date. Adding one is a single field
   in the list ("Add a project"); the return key (done) adds it and keeps the field open, done
   on an empty field closes it. Bar above the keyboard: "Just a title. To-dos come when it
   moves to the front." (picture c)
3. **To-dos stay in the project.** A to-do goes on a day only when the owner picks it: tap it,
   then "Put on today" or "Tomorrow", or "Pick a day…" (e1). Any open to-do can be picked,
   not only the first. On the project card it then shows "today" or the day on the right.
4. **On the day card** the task carries a small pill with the project name (project colour,
   12 pt, "Renovation ›"). Tapping the pill opens Later › Projects; tapping the text opens the task
   sheet as always (e2). Ticking it on the card ticks the to-do, and the other way round (the
   link that exists now through `project_step_id`).
5. **Done to-dos fold away** under "Show 2 done" at the bottom of the card, so the card shows
   what is still to do. The bar on top says "2 of 5 done". A new project with no ticked to-do
   shows no bar (d3).
6. **No more ten-line limit** on a project: the front burner holds as many to-dos as needed
   (see open question 2).

## States of Later › Projects
- **Front burner taken** (a): the project card on top (project colour, title in Newsreader 22,
  "Park or finish…" on the right, the bar, open to-dos, "+ Add a to-do", "Show n done"). Under it
  "Back burner" with the count and the titles as plain rows on the page (no card, no shadow).
  Only the front burner is lifted: one strong element per screen.
- **Front burner empty** (b): a quiet outlined box with the 3D calm Okido, "Nothing on the
  front burner." / "Pick one from the back burner." Every back-burner row shows **Start**.
- **Back burner empty**: only "+ Add a project" under the label.
- **Nothing at all**: the empty box plus "+ Add a project".

## Moving a project to the front
- **Front burner empty:** Start on a row (or tap the row, then "Put on the front burner").
  The project moves up and the card opens with "+ Add a to-do" ready, footer "Two or three to-dos
  are enough to start." (d3).
- **Front burner taken:** tapping a title opens its sheet (d1): title with Rename…, then the
  Okido panel (alert) "One front burner at a time. Swap?" with **Swap** / **Keep**, the line
  "Swap puts Renovation on the back burner. Its to-dos are kept for when it comes back.", a row
  "Finish Renovation first…" and "Delete this project".
  - Swap = park the current one (to the back burner, to-dos kept and hidden) and bring this one
    forward. Undo bar for 5 seconds.
  - Finish … first = the finish flow below, then this project comes forward.
- **A project that already has to-dos** (parked, or from before the update) gets them back
  exactly as they were. Okido says once, above the card: "Its 5 steps are back as to-dos." (d2,
  happy line, gone when you leave the screen).

## Parking and finishing ("Park or finish…" on the card)
A small sheet with: **Park it** (back to the back burner, to-dos kept, Undo 5 s), **It is
finished** (closes it), Rename…, Delete this project (confirmation naming the project and its
number of to-dos, as now).

**Finishing by ticking** (f1): when the last open to-do is ticked, the card shows all to-dos
struck through, with the 3D happy Okido: "Renovation is done." / "Five to-dos, all ticked."
and the button **Close this project** (as Okido item 8 today). Close hides the project and keeps
its data (owner's decision on item 8), then opens **Choose your next front burner** (f2): the
back-burner titles as a single choice, "Put on the front burner", and "Not now" (leaves the
front burner empty, state b). With an empty back burner the sheet is skipped.

## The one-time move (migration)
On the first start after the update:
- Every existing project goes to the back burner (status `parked`), whatever it was before.
  Its steps stay in the data, unchanged, and are hidden until it comes forward.
- Today shows one calm Okido line under the card, once: "Projects are on the back burner."
  with **Choose** (opens Later › Projects) (g1). It goes after that first day or after Choose.
- Later › Projects shows, once, instead of the empty box: 3D calm Okido, "Your projects are on
  the back burner now." / "Choose one to put on the front burner." Rows show Start (g2).
  The next time it is the normal empty state (b).
- Tasks already on a day from a project step stay where they are, with their pill.

## Okido's nudge on Today (h)
- Line, calm: "{project} isn't on today." action **Pick one**, plus a small × (44 pt target,
  VoiceOver "Hide for today").
- Shown only when: the day on screen is today, a front burner exists with at least one open
  to-do, and no task linked to it is on today's card (done or not).
- Pick one opens a short sheet with the project's open to-dos; tapping one puts it on today.
- × hides it for the rest of the day. It comes back the next day if still true.
- Priority: lowest of the Today lines (after "1 No highlight yet", before the tip "5"), so it
  never pushes away anything more important. One Okido line at a time, as always.
- Never as a notification. "{project}" is shortened with … so the line never wraps.

## Website (laptop, Web-Burners.png)
- Same sidebar. Main column (440): title, Next / Someday / Projects, the front-burner card,
  larger title (Newsreader 28). Side column (340): "Back burner", the titles, "+ Add a project"
  and the note "Just titles. They get their to-dos when they come to the front."
- Hovering a to-do shows **Put on today** and **Tomorrow** on the row; hovering a back-burner
  row shows "Open…" (or Start when the front burner is empty).
- The swap choice is the usual centred dialog (Esc or a click outside closes it).
- Tablet and phone width: one column, front burner above back burner, as on the phone.

## Claude connector (Okido connection)
Suggested, nothing more:
- **list_projects**: the front burner (title, open to-dos, done count) and the back-burner titles.
- **add_project**: adds a title to the back burner. Nothing else.
- The connector cannot start, swap, park, finish or delete a project, and cannot add or change
  to-dos. The owner decides what goes on the front burner.

## Data (for the build, plain)
- `project.status`: `front` (at most one), `back` (was `active` / `parked`), `done` (closed; exists now).
- `project_step` stays as it is; it is called "to-do" in the app.
- A rule in the data layer refuses a second `front` project; tests for: one front burner,
  swap, park keeps to-dos, the migration (all to back, steps untouched), and the nudge's
  conditions.

## Open questions for the owner
1. **Name in the app:** "Front burner" / "Back burner" as written, or plainer ("Now" / "Later
   projects")? Recommendation: keep the book's words, they are short and clear.
2. **Ten lines:** drop the ten-line limit on a project, as drawn? Recommendation: yes.
3. **By-when date:** existing projects have one ("by July"). Keep it on the front burner only,
   or drop it? Drawn without. Recommendation: drop it; a back burner has no date anyway.
4. **The nudge time:** show it all day, or only from noon? Recommendation: all day, with ×.
5. **Someday → Project** (swipe further right on Someday): should it make a back-burner title
   from the task? Recommendation: yes, the task text becomes the title.
6. **Weekly review:** no change proposed. Should it show the front burner's progress? Recommendation: no, keep the review as it is.
