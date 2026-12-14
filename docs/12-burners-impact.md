# Front and back burner: what changes, and what it costs

Analysis, 14 Dec 2026. Nothing is built yet. This goes with the chosen layout,
option 5 "A path and a shelf" (`docs/11-burners.md`, pictures `design/screens/App-Burners-Path.png`
and `design/screens/Web-Burners-Path-*.png`).

Part 1 is written for the owner. Part 2 is the technical appendix with file and line numbers.

---

## Part 1 — In plain words

### What exists today
- **Projects live in Later › Projects.** Each project is a "card" with a name, an optional
  "Done by" date and a list of steps. Up to **three** can be active; the others are "parked".
  There is no limit on the number of steps any more (you removed it on 12 Dec).
- **Only the first open step can go on a day** ("Next step to tomorrow" / "Pick a day"). Once on a
  day it is a normal task that stays linked to its step: tick one, the other ticks too.
- **On Today you cannot see** that a task comes from a project. There is no mark.
- **Finishing:** when the last step is ticked, Okido (item 8) offers "Close project". Closing hides
  the project and keeps its data. Okido 13 says so when an active project has stood still three weeks.
- **Weekly review, resolutions and Progress** do not touch projects at all.
- **Someday → Project** adds the task as a step at the end of a project you pick.
- **Sync:** projects and their steps already travel between phone, server and website, row by row.
  The server stores them without looking inside.
- **Website:** on a laptop the project card opens beside the list; on a tablet and phone width it
  opens as its own page.
- **Claude connector:** has no project tools. It sees project tasks only as plain tasks.
- **Tests:** a few rule tests (next step, max three, Done by label, Okido 8 and 13). Nothing tests
  the database part.

### What changes
| Area | What happens | Keep / adjust / new / remove |
|---|---|---|
| Data | No new columns needed. "Front" is stored as the old word *active*, "back" as *parked*, "closed" stays *done*. A rule allows only one front. | adjust |
| Max three active | Becomes exactly one. "Park / Make this card active" disappears. | remove |
| Putting to-dos on a day | **Any** open to-do can go on today, tomorrow or a picked day, in any order. | adjust |
| Order | Yours: hold and drag (phone), drag or ⌥↑ ⌥↓ (laptop), Move up / Move down (phone browser), "Make it next". | adjust (drag exists) |
| Projects page (phone) | Rebuilt: big title, "2 of 7 done · next: …", the path, "+ Add a to-do", the shelf. Sheets for a to-do, swap, park/finish, choose next. | new |
| Adding a project | One field in the shelf, title only. The "New project" page with date and first steps goes. | new / remove |
| Done by | Optional, front burner only, shown as a quiet line. | adjust |
| Finishing | Okido 8 stays; after "Close this project" comes "Choose your next front burner". | adjust + new |
| Today | A small "Renovation ›" mark on project tasks. The quiet nudge "Renovation isn't on today." with Pick one and ×. | new |
| One-time move | All projects go to the back burner once; a one-time line on Today and a one-time text on Projects. | new |
| Weekly review | One question at the end: "Is this still your front burner?" (Keep / Swap… / It is finished). | new (needs your OK: the spec says "no projects step") |
| Someday → Project | Makes a new back-burner title from the task (no longer adds a step). | adjust |
| Website | Laptop: path column + shelf column. Tablet and phone width: as the iPhone. | adjust |
| Claude connector | Suggested: list projects, add a back-burner title. Nothing else. | new (optional) |
| Tests | New rule tests for all of the above. | new |

### What you will notice
- Later › Projects looks calmer: one project, big, as a path; the rest is a small stack at the bottom.
- The first time after the update, all projects wait on the back burner and Okido asks you to
  choose one. Nothing is deleted: steps come back as to-dos when the project comes forward.
- You can put *any* to-do on a day, not only the first.
- On Today, project tasks carry their project's name, and Okido nudges you when nothing from the
  front burner is on today (once per day, × hides it).

### Risks and how the design avoids them
1. **The one-time move.** It only changes one word per project (active → parked). Steps, tasks on
   days and links are not touched. Danger: the phone and the website update on different days. If
   the move simply ran "on first start", a phone updating later could push your fresh front-burner
   choice back. **Fix:** the move only touches projects that were last changed *before the release
   date*. A project you already put in front afterwards is left alone. Safe to run twice.
2. **Old TestFlight build next to the new website.** Because the words stay *active* / *parked*,
   the old phone understands everything: it sees one active card and the rest parked. It can still
   show the hidden steps of a parked project and it can make a second card active (its own limit
   is three). Nothing is lost. When the new app or website finds two front burners, it does not
   guess: Okido asks once, "Two projects are on the front burner. Which one stays?" (one small
   new panel). Advice: update the phone soon after the website, so this rarely happens.
3. **Sync during the switch.** No new tables or columns, so the server needs no change for the
   app part, and an old phone cannot wipe a new field (today the server replaces a whole record
   when an old phone edits it; with no new fields there is nothing to wipe).
4. **Tasks already on a day from a project** stay where they are and get the mark. If their
   project goes to the back burner, the task stays; the mark still opens Projects.
5. **Hiding the nudge** is remembered per device (like other Okido "seen" states): hide it on the
   phone and the website may still show it that day. Small; can be synced later if it bothers you.

### Effort
| Area | Size |
|---|---|
| Data rules, one-front rule, migration, "two fronts" check | small–medium |
| Any to-do on a day, order and "Make it next" | small |
| Projects page on the phone (path, shelf, sheets, swap, finish, choose next, empty and one-time states) | large |
| Mark on Today | medium (the day list must learn the project name) |
| Okido nudge + one-time line | small–medium |
| Website laptop / tablet / phone width | medium |
| Someday → Project | small |
| Weekly review question | small–medium |
| Claude connector (optional) | medium |
| Tests and docs | medium |
Overall: **large**, comparable to the website's "Later and projects" step. About four build sessions.

### Suggested build order
1. Data and rules (one front, any to-do on a day, the one-time move with the date cut-off, the
   "two fronts" check) with tests. Nothing visible changes yet.
2. The Projects page on the phone: path, shelf, add a title, to-do sheet, reorder, swap, park or
   finish, choose next, empty and one-time states.
3. Today: the mark, the nudge, the one-time line.
4. Website: laptop shelf column, hover actions, keys; tablet and phone width.
5. Someday → Project, the weekly review question.
6. Claude connector (if you want it).
7. Update the rules in `CLAUDE.md`, `01-product-spec.md`, `03-data-model.md`; ship phone
   (TestFlight) and website the same day.

### Assumptions applied (your suggested defaults, not yet confirmed)
Keep the words "front burner" / "back burner"; no limit on to-dos; "Done by" optional; the nudge all
day until ×; Someday → Project makes a back-burner title; the weekly review asks "Is this still your
front burner?"; dots on the path instead of numbers.

---

## Part 2 — Technical appendix

### A. Data model today
- `project` (`src/data/schema.ts:68-73`): `name`, `by_when` (TEXT, nullable), `status` TEXT
  default `'active'`. No colour or order column; list order is status then `created_at`
  (`src/data/repo.ts:880-887`).
- `project_step` (`schema.ts:75-82`): `project_id` (cascade), `position`, `text`, `done`,
  `planned_date`; `done_at` added in migration 8 (`schema.ts:308`, triggers 313-318, re-made in
  migration 9 at 352-357 so they skip while sync applies rows).
- `task.project_step_id` (`schema.ts:99`, `ON DELETE SET NULL`; type `src/lib/types.ts:41`).
- Migrations: `MIGRATIONS` array `schema.ts:379-382`, runner `src/data/db.ts` `migrate()` with
  `PRAGMA user_version`. **Current version 10** (`MIGRATION_10`, `schema.ts:374-376`). Next: 11.
- Status type `'active' | 'parked' | 'done'` (`src/lib/later.ts:8`, `repo.ts:861`), no CHECK.
- Max three: `MAX_ACTIVE_PROJECTS` `later.ts:6`, `newProjectStatus` 71-73, `canActivate` 76-78,
  enforced in `repo.createProject` 931 and `repo.setProjectStatus` 951; count `activeProjectCount`
  907-909. Also `design/tokens.json` `rules.maxActiveProjects` (not read by code).
- Ten steps: already gone from data and card (`docs/CHANGELOG.md:27-28`), **leftover** cap in the
  Someday picker `src/app/(tabs)/later/index.tsx:323` and `:340`, and wording in `later.ts:2`,
  `later.test.ts:50`.

### B. Functions (`src/data/repo.ts`, projects from line 855)
`listProjects` 880, `getProject` 889, `projectActivity` 897, `activeProjectCount` 907,
`projectSteps` 911, `createProject` 928, `updateProject` 943, `setProjectStatus` 950,
`closeProject` 960, `reopenProject` 968, `deleteProject` 973, `addStep` 977, `restoreStep` 990,
`updateStepText` 1000, `setStepDone` 1009, `deleteStep` 1019, `reorderSteps` 1023,
`planStep` 1036-1063 (refuses any step but the first open one via `canPlanStep`, line 1043),
`unplanStep` 1066, `taskToProject` 1073-1080. Pure rules: `later.ts` 56-93. Undo helpers
`src/components/useLaterUndo.ts` 14, 67-74. Tick links: task→step `repo.setDone` 520-524,
step→task `setStepDone` 1013-1016, renames 759-762 and 1006.

### C. Screens today
- `src/app/(tabs)/later/index.tsx`: segments 29/130-140; Projects list 249-258, 363-405
  (`LaterRow variant="project"`, "parked" note 387, swipe-left delete with confirm 392-394);
  Someday → Project picker 84, 222, 312-345; laptop side card 89-96, 122-126.
- `src/app/(tabs)/later/project/[id].tsx`: `ProjectCard` 45 (reused beside the list on laptop);
  Okido 13 at 61/133-137; Okido 8 at 85-94/138-151; header with `by_when` 152-158; `StepList`
  159-180; add-step field 181-214; "Next step to tomorrow / Pick a day" 217-226; Rename and
  "Park this card / Make this card active" 228-247 (refusal text 238); parked notice 248-250;
  StepSheet 336-395; RenameSheet 397-429.
- `src/app/project-new.tsx`: name, `DateField` "Done by (optional)" (61), first steps 62-92,
  "starts parked" note 93-97, Create card 100.
- `src/components/StepList.tsx`: hold-and-drag with a11y move actions (44-90), notes
  done/date/next (246-252), colours 33-34, 271. `LaterRow.tsx` 26-27, 41-47, 212-217;
  `LaterParts.tsx` 5-17.
- Website: `src/components/useWebLayout.ts` (phone <760, tablet 760-1119, laptop ≥1120; column
  440, aside 340), `Screen.tsx` 12-35 (aside only on laptop). No project `.web.tsx` files.

### D. Okido and Today
- Item 8: `src/lib/okidoLater.ts:23-35`, UI `[id].tsx:85-151`; spec text `design/okido/okido-lines.json:30`.
- Item 13: `okidoLater.ts:20, 37-38, 59-69`.
- Today lines: `TODAY_LINE_PRIORITY = ['17','18','2','4','1']` (`src/lib/okidoToday.ts:7`),
  `TodayFacts` 25-48, `pickTodayOkido` 99-113; wiring `src/app/(tabs)/today.tsx` 531-588, render
  719-729. `OkidoLine` (`src/components/Okido.tsx:77`) has no × yet. Per-day "seen" state pattern:
  `src/data/okidoRepo.ts:86-92` (app_meta, not synced). `fillLine` shortens `{project}`
  (`src/lib/okido.ts:29-49`).
- Day card: no project reference in `DayCard.tsx`, `DayList.tsx`, `CardLine.tsx`, `TaskSheet.tsx`.

### E. Weekly review, Progress
No project code (`src/app/review.tsx`, `src/data/reviewRepo.ts`, `src/lib/review.ts`; Progress
files). Spec forbids a projects step: `docs/01-product-spec.md:96` and `CLAUDE.md` "Weekly review"
rule. The new question needs that rule changed.

### F. Sync
- Client: `project`, `project_step` are record kinds (`src/lib/sync.ts:141-144`), outbox triggers
  (`schema.ts:263-270, 338-366`). Push sends `SELECT *` (`src/data/sync.ts:350`); apply is
  last-write-wins per row (`lib/sync.ts:175-193`), unknown columns dropped (`data/sync.ts:450-475`),
  dangling `project_step_id` cleared (500-511).
- Server: generic `sync_record` JSONB (`server/src/db.ts:88-99`), allowed tables
  `server/src/rules.ts:338-341`, data never inspected (334-337), push **replaces** the JSON
  (`server/src/store.ts:271-284`).
- A migration that UPDATEs `project` fires the outbox triggers, so the move is pushed like any edit.

### G. Claude connector
`server/src/mcp.ts`: `list_day` 116, `list_next` 158, `list_birthdays` 178, `list_repeating` 200,
`add_task` 229, `add_birthday` 279, `add_good_to_know` 309. None for projects; `brief()` 42-50
omits `project_step_id`. New tools would read/write `sync_record` rows with `tbl='project'`
(precedent: repeat_rule reading in `server/src/store.ts:340-450`).

### H. Tests
`npm test` (jest) and `cd server && npm test` (vitest). Project-related: `later.test.ts` 24-64,
126-133; `okidoLater.test.ts` 27-42, 82-92; `syncEverything.test.ts` 12-31; `sync.test.ts` 34-36;
`okidoToday.test.ts` (priority). No repo (database) tests.

### I. The change, per area (technical)
1. **Status mapping, no schema change.** front = `'active'`, back = `'parked'`, closed = `'done'`.
   Replace `MAX_ACTIVE_PROJECTS` with a one-front rule in `later.ts` (`canBringForward`, `frontOf`);
   `setProjectStatus` gains `swap(fromId, toId)` in one transaction. Rejected alternative: new
   values `'front'/'back'` — the old build's "Make this card active" (`[id].tsx:234-245`) would
   rewrite them to `'active'`, and `activeProjectCount` would count 0 and allow three more.
2. **Two fronts.** `frontProjects()` may return >1 (old build, or two devices at once). The new UI
   shows one Okido panel to pick; until then the most recently updated is shown in front. No write
   without the owner's choice (avoids sync ping-pong).
3. **MIGRATION_11 (one-time move).** `UPDATE project SET status='parked', updated_at=now WHERE
   status='active' AND updated_at < '<release ISO time>'`. Plus an `app_meta` flag for the
   one-time Okido texts. Steps untouched. Idempotent across devices thanks to the cut-off.
4. **Any to-do on a day.** Drop the `canPlanStep` check in `planStep` (`repo.ts:1043`) and the
   `canPlan` gate in the step sheet (`[id].tsx:265`); keep `planned_date`. "Next" = `firstOpenStep`
   in `position` order (exists). "Make it next" = `reorderSteps` moving the step before the first
   open one.
5. **Projects page.** New components `BurnerPath` (replaces `StepList` look, keeps its drag code),
   `BurnerShelf` (closed stack / open panel / inline with Start), sheets `TodoSheet`,
   `SwapSheet`, `ParkOrFinishSheet`, `ChooseNextSheet`. Remove `project-new.tsx` and the
   Park/Activate links. Web laptop: `Screen` aside holds the shelf (not the card); tablet/phone:
   one column with the shelf pinned at the foot.
6. **Today mark.** Day query joins `task.project_step_id → project_step → project.name`; render a
   pill in `CardLine`; tap opens Later › Projects.
7. **Nudge.** New fact `frontBurnerIdle` (today, front exists with open to-dos, no linked task on
   today's card, not hidden today) and id after `'1'` in `TODAY_LINE_PRIORITY`; `OkidoLine` gets an
   optional × ("Hide for today", 44 pt); hidden date in `app_meta`.
8. **Someday → Project.** `taskToProject` becomes `taskToBackBurner(taskId)`: new `parked` project
   named after the task, task soft-deleted, Undo as now. Removes the 10-step leftover and the picker.
9. **Weekly review.** One screen after "tasks not done": front burner title, "Is this still your
   front burner?", Keep / Swap… / It is finished. Spec change required.
10. **Connector (optional).** `list_projects` (front with open to-dos and done count; back titles)
    and `add_project` (writes a `parked` project record with a new id and `updated_at`).
11. **Tests.** One front; swap keeps to-dos; park keeps to-dos; migration cut-off; two-fronts
    detection; any step plannable; Make it next order; nudge facts and priority; Someday → title;
    the review question's choices.
12. **Docs.** `CLAUDE.md:20` rule ("max 3 active", "only the next open step"),
    `docs/01-product-spec.md:81-82, 96`, `docs/03-data-model.md:11, 50`, `design/tokens.json`
    `maxActiveProjects`.
