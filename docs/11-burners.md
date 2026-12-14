# Projects: front burner and back burner

Design proposal, 13 Dec 2026. **Approved 14 Dec 2026; phone part built 14 Dec 2026** (see "Built" below).
Pictures: `design/screens/App-Burners.png` (phone, a–h) and `design/screens/Web-Burners.png`
(laptop). Exact styles: `design/source/App-Burners.dc.html`, `design/source/Web-Burners.dc.html`.

**Update 14 Dec 2026: the owner chose layout option 5, "A path and a shelf"** (out of five in
`design/screens/App-Burners-Options.png`). The chosen layout is drawn for every form factor:
`design/screens/App-Burners-Path.png` (iPhone, 14 screens) and
`design/screens/Web-Burners-Path-Laptop.png`, `-Tablet.png`, `-MobileWeb.png`; exact styles in
`design/source/App-Burners-Path.dc.html` and `design/source/Web-Burners-Path.dc.html`.
Where the section below differs from the older rules further down, this section wins.

**Change on approval (14 Dec 2026): no stacked "half beams".** The owner approved option 5 with
one change: the decorative stacked card edges drawn above the shelf (closed card and opened
panel, every form factor) are gone. The back burner is one plain card. The `.dc.html` sources and
the four `*-Burners-Path*.png` pictures were updated to match.
What it costs and how to build it safely: `docs/12-burners-impact.md`.

## Chosen layout: a path and a shelf (option 5)
- **The page is the project.** Later › Projects keeps its segments; under them the front burner's
  name as a large Newsreader title (34 on the phone, 40 on a laptop), then one line
  "2 of 7 done · next: Get three quotes" and "Park or finish…" on the right. An optional third
  line "Done by Fri 29 Jan" only when a date is set. No card, no tint: the path is the strong element.
- **The path.** The to-dos as a vertical line of markers, rows 52 high: done = filled green circle
  with a tick, text struck through and muted; the **next** to-do (the first open one in your order)
  = a green ring with a dot, text semibold; other open ones = a small hollow dot. The line is green
  up to the next to-do, pale after it. A day sits on the right ("today" in green, "Thu" muted).
  Last row: dashed "+ Add a to-do". Done to-dos stay on the path (they no longer fold away).
- **Dots, not numbers** (recommendation, drawn). Numbers would promise a fixed order and jump
  after every drag; the count is in the line under the title. VoiceOver still reads "To-do 3 of 7".
- **The order is yours.** Phone: hold and drag (the row lifts with a grip, a tinted slot shows where
  it lands), VoiceOver Move up / Move down. Laptop: drag the grip that appears on hover, or ⌥↑ ⌥↓.
  Phone browser: Move up / Move down in the to-do sheet. Everywhere: "Make it next" in the sheet.
  The ring for "next" follows the order.
- **Any to-do on any day.** Tap a to-do: sheet with the text, **Put on today** / **Tomorrow**,
  "Pick a day…", "Make it next", the line "Any to-do can go on a day. The order on the path stays
  yours." and "Delete this to-do". On a laptop, hovering a row shows Put on today and Tomorrow.
- **The shelf.** The back burner is a small plain card at the foot of the page: "Back burner ·
  4 projects ›". Tapping it opens it over the path (path faded above, "Fold away" closes): titles
  with ›, "+ Add a project" (one field, title only, done adds and keeps the field open), note
  "Just titles. Tap one to put it on the front burner." Tapping a title with a front burner
  present opens the swap sheet (Swap / Keep, "Finish Renovation first…", "Delete this project").
- **Empty front burner:** 3D calm Okido, "Nothing on the front burner." / "Choose one. Its to-dos
  come when it is in front." and the shelf already open and lifted under it, titled "Choose from
  the back burner", with **Start** on every title.
- **Finished:** the last tick turns the whole path green; 3D happy Okido "Renovation is done." /
  "Seven to-dos, all ticked.", **Close this project**, and "Add a to-do" for when it was not really
  done. Close → "Choose your next front burner" (single choice, Put on the front burner / Not now).
- **Today:** the project mark "Renovation ›" on the line; the quiet nudge and the one-time line as
  described below (h, g1).
- **One-time page:** "Your projects are on the back burner." / "Choose one for the front. Its
  steps come back as to-dos." with the shelf open and Start on every title.
- **Website, laptop:** the shelf gets its **own column** (300 wide) beside a 520 path column, closed
  as the same plain card and opening downwards in place. Reason: a laptop has width to spare and
  little height, and a side column never covers a to-do. Keys: ↑ ↓ point, Space done, Enter opens
  the to-do (put on a day), ⌥↑ ⌥↓ move, N add, B opens the back burner. (T and M stay "today" and
  "Menu" as now.)
- **Website, tablet (portrait and landscape):** one 440 column as on every tablet page, the shelf
  at its foot, opening over the path like on the iPhone. **Phone width:** the iPhone layout in the
  browser; click instead of swipe, Move up / Move down instead of hold-and-drag.
- **Data:** store front as `active` and back as `parked` (no new values; see
  `docs/12-burners-impact.md`, risk 2). This replaces the `front` / `back` idea under "Data" below.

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
5. *(Replaced by option 5: done to-dos stay on the path, struck through.)* **Done to-dos fold away** under "Show 2 done" at the bottom of the card, so the card shows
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
- `project.status`: ~~`front` / `back`~~ → keep `active` (= front, at most one), `parked` (= back), `done` (closed). Old builds understand these words (option 5 update, 14 Dec).
- `project_step` stays as it is; it is called "to-do" in the app.
- A rule in the data layer refuses a second `front` project; tests for: one front burner,
  swap, park keeps to-dos, the migration (all to back, steps untouched), and the nudge's
  conditions.

## Built (part 1, 14 Dec 2026)
All six suggested answers were accepted by the owner (keep the words; no limit; "Done by" optional;
nudge all day with ×; Someday → back-burner title; the weekly review asks once "Is this still your
front burner?"). The connector may only list projects and add back-burner titles. Decisions made
while building:
- **Two projects in front** (can happen when an older build or another device sets a second one
  active): Later › Projects shows a worried Okido and one card "Two projects are in front." /
  "One front burner at a time. Which one stays? The other waits on the back burner, its to-dos
  kept." with the two titles as a radio list (newest first, preselected) and **Keep this one in
  front**. No new picture was drawn; it reuses the "Choose your next front burner" list.
- **The one-time move** only parks projects last changed before the release cut-off
  (`BURNER_MOVE_CUTOFF` in `src/lib/burners.ts`), and gives them that cut-off as their change
  time, so any later choice on any device wins in sync. It runs once (database version 11) and
  remembers how many projects it moved (`app_meta` `burners_moved`).
- Okido "standing still" (old screen 13) went with the old project card; not rebuilt.
- Website: the phone layout, centred, on every width for now. The laptop side column and the
  hover actions come in part 2. On the website the to-do sheet has Move up / Move down instead of
  dragging.
- On the iPhone the note "Just a title. To-dos come when it moves to the front." sits under the
  add field instead of on a bar above the keyboard (iOS draws its keyboard over such a bar).
- Part 2 (below) built the laptop/tablet layout, the weekly-review question, the two connector
  tools and Someday → Project on the website.

## Built (part 2, 14 Dec 2026)
- **Website, laptop (1120 wide and up, Web-Burners-Path-Laptop):** the path in a calm 520 column,
  the back burner in its own 300 column beside it. Closed it is a card ("Back burner · 4
  projects ›") with "Click or press B to open."; open, it runs down its own column and never
  covers the path. Hovering a to-do tints the row and shows **Put on today**, **Tomorrow** and a
  grip on the left to drag it with the mouse; hovering a back-burner title shows "Open…". Keys
  (also under the path and in the ? list, group "Later › Projects"): ↑↓ point, Space done,
  Enter put on a day…, ⌥↑/⌥↓ move, N add, B open or fold the back burner. Empty front burner:
  Okido in the path column, the shelf open beside it with outlined Start buttons. Swap, finish,
  two-in-front, rename and pick-a-day are the usual centred dialogs (Esc or a click outside).
- **Tablet (760–1119):** one column; the shelf is a lifted card at the column's foot and opens
  over the faded path. The empty state uses outlined Start buttons. Note: 1180 × 820 (tablet
  landscape) is wider than 1120 and gets the laptop layout; the tablet picture's landscape frame
  (1024) gets the tablet layout. Both checked.
- **Phone width (under 760):** the iPhone page, clicked instead of swiped; the to-do sheet has
  Move up / Move down.
- **Someday → Project** also on the website: the task sheet has a **Project** chip.
- **Weekly review:** after the tasks, once: "Is this still your front burner?" with the project
  card, **Keep it** or **Swap…** (choose which one comes forward; the old one keeps its to-dos).
  With an empty back burner the second button is "Put it on the back burner". Skipped when there
  is no front burner (or two, which the Projects page sorts out). Rule: `reviewBurnerAsks`.
- **Claude connector:** `list_projects` and `add_project` (see docs/08-claude-integration.md).

## The cut-off (why this time)
`BURNER_MOVE_CUTOFF` is the time of the final part-2 commit, in UTC, rounded up to the next hour:
**2026-12-14T23:00:00Z** (midnight, 15 Dec, Amsterdam time; the commit was made at about 22:05 UTC).
- The move parks every project in front that was last changed **before** the cut-off and gives it
  the cut-off as its change time. A project changed **after** the cut-off is never moved.
- So the cut-off must not be later than the moment the owner starts using the new build. If it
  were later, a front burner chosen on the new website before that time would be parked again
  when the phone updates. If it were much earlier, changes made on the old phone build in between
  would escape the move.
- **The old phone build meanwhile:** until the new iPhone build is installed, the old build can
  still start, park and finish projects. Anything it changes after the cut-off keeps its status
  (it is newer). If that leaves two projects in front, the Projects page asks once which one
  stays. Nothing is deleted either way.
- **A fresh device** (a new browser, a reinstall): the move runs on the device's empty database
  before the first sync brings the projects in. So the app now also runs the same move after
  every sync (`repeatBurnerMove`); it only touches projects in front older than the cut-off, so
  it never undoes a choice made after it. Tests in `src/data/__tests__/burnersRepo.test.ts`.
- **Rounding up** leaves a window of under an hour: wait until after midnight (Amsterdam), 15 Dec,
  before choosing a front burner on the new website or the new iPhone build.

## Open questions for the owner (answered 14 Dec 2026, see above)
Suggested defaults applied in the option 5 pictures (not yet confirmed): 1 keep the words, 2 no limit,
3 "Done by" optional (front only, not dropped), 4 all day, 5 yes, 6 **changed**: the review asks once
"Is this still your front burner?".

1. **Name in the app:** "Front burner" / "Back burner" as written, or plainer ("Now" / "Later
   projects")? Recommendation: keep the book's words, they are short and clear.
2. **Ten lines:** drop the ten-line limit on a project, as drawn? Recommendation: yes.
3. **By-when date:** existing projects have one ("by July"). Keep it on the front burner only,
   or drop it? Drawn without. Recommendation: drop it; a back burner has no date anyway.
4. **The nudge time:** show it all day, or only from noon? Recommendation: all day, with ×.
5. **Someday → Project** (swipe further right on Someday): should it make a back-burner title
   from the task? Recommendation: yes, the task text becomes the title.
6. **Weekly review:** no change proposed. Should it show the front burner's progress? Recommendation: no, keep the review as it is.
