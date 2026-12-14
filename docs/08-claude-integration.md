# Claude integration (plan, decided 5 Dec 2026)

Owner's request: let Claude add tasks to Daily 10 from what Claude knows about the owner (memory, Gmail, Google Calendar, Notion).

## Decisions (owner, 5 Dec 2026)
- **Where tasks land:** Claude decides per task. A task with a clear date (meeting prep, deadline) goes on that day's card; everything else goes to Next. Every task Claude adds carries a small "from Claude" label.
- **When:** both. A daily morning routine, plus on request from any Claude chat ("put X on Thursday").
- **Online storage:** yes. Tasks are also stored online, with a login in the app.
- **Hosting:** Render (the owner already has a Render account).

## Shape
1. **Sync backend on Render:** Postgres + a small web service (TypeScript). The phone stays local-first (SQLite) and syncs with the server; the app keeps working offline.
2. **Login in the app:** Menu → Account and data ("Signed in as…").
3. **MCP server** (part of the same Render web service) that Claude connects to as a custom connector. Tools, kept small:
   - `list_day(date)`: what is on a day's card, plus that day's birthdays (with the age turned, when the birth year is known) and good-to-knows, each labelled.
   - `list_next()`: what waits in Next.
   - `list_birthdays()`: every birthday (name, day, month, birth year).
   - `add_task(text, date?, repeat?)`: with a date → that day's card; without → Next. Always marked source = claude. With `repeat` (weekly / monthly / yearly, 12 Dec 2026) see "Repeating tasks from Claude" below.
   - `list_repeating()` (12 Dec 2026): every repeating task still running: text, how often, first day, next day, from Claude or the owner.
   - `add_birthday(name, day, month, birth_year?)` (11 Dec 2026): a birthday that repeats every year and shows in the birthday box, not as a task. The same name on the same day and month is not added twice.
   - `add_good_to_know(text, date, repeat_yearly?)` (11 Dec 2026): a "Good to know" note for one day (from = until), optionally every year. Same text on the same day is not added twice.
   - Claude cannot delete, tick off or change anything (tasks, birthdays, notes).
   - The connector's own description tells Claude when to use a task, a birthday or a good-to-know.
4. **Daily routine:** a Claude scheduled task (claude.ai) each morning that reads Calendar/Gmail and calls `add_task`.

## Birthdays and good-to-knows sync (11 Dec 2026)
- Birthdays and "Good to know" notes used to live on the phone only; they now sync like tasks (server tables `birthday` and `good_to_know`, same `rev` sequence and cursor; `deleted_at` on the server, a real delete on the phone).
- `/api/sync` changes carry `table` (`task` when missing, so older builds keep working); the answer has `rows` (tasks), `birthdays` and `notes`.
- Phone migration 7: `birthday.birth_year`, `source` on birthday and good_to_know, `sync_outbox` gets `kind` + `row_id`; when signed in, everything is pulled again once (cursor 0) and local birthdays and notes go up once.
- Display (owner, 11 Dec 2026): the birthday box says "Lotte turns 41 today" when a birth year is known (worked out each year, never stored). "from Claude" shows only in Menu → Birthdays / Good to know and in the note sheet, not on the day boxes. The New birthday form has an optional Year.
- A yearly good-to-know now also shows when you look at a later year's day.

## Repeating tasks from Claude (owner, 12 Dec 2026)
- `add_task` with `repeat` = weekly, monthly or yearly: `date` is required and is the first time (today or later, within a year from today); it then repeats with no end (same weekday, same day of the month, same date; the 29th to 31st fall on a shorter month's last day, 29 February on 28 February in other years).
- Stored once as a rule, never as a line per date: the server writes one `sync_record` row (tbl `repeat_rule`) in exactly the app's column shape (`interval` 1, `ends_type` never; weekly: `weekdays` = JSON of the start day's ISO weekday; monthly: `month_mode` day_of_month + `day_of_month`; yearly: `month` + `day_of_month`; `card_order` null; `source` claude), on the shared rev sequence so the app pulls it. The app makes each day's line when the day is opened or reached, as for its own repeating tasks. The server never makes day lines.
- Not added twice: a running rule with the same text (case and spaces ignored), or the same open task on that first day or in Next. A plain `add_task` on a day a rule with that text falls on is not added either. The connector tells Claude to add a repeating task once (never once per year) and to check `list_repeating` first.
- `list_day` shows rules that fall on that day (today or later) and have no line there yet (no line, done or deleted, and no "Only today's" exception), as "(repeats every year on 1 December)"; lines the app already made carry the same label. Server maths: `server/src/repeatRules.ts`, a port of the app's `src/lib/repeat.ts`, tested against it day by day.
- "from Claude": `repeat_rule.source` (app migration 10, default owner). Lines made from a Claude rule are `source = claude`. The server keeps a rule's source when the app sends it back (older builds leave it out) and a rule new from the app is always the owner's; a task the app sends that belongs to a Claude rule is stored as Claude's.
- Ticking a line finishes only that day. A line not done moves to Next like any task. No pile-up (every week/month/year rule, any source; every day and every weekday unchanged): when the next date comes and an earlier line of the same rule is still open (Next, Someday, an earlier card), that line moves to the new day (same id; its old date gets a `moved` exception) instead of a second line; with two open lines (two devices before a sync) the one already on the day stays, else the latest, the other is removed. Same answer on every device, so phone and website agree (`planDayCopies` in `src/lib/repeat.ts`).
- Stopping (owner only, in the app): the rule ends today (`ended_on` = today), so today's line and the past stay and later lines go. Claude cannot change, stop or delete a repeating task.

## Projects through the Claude connector (owner, 14 Dec 2026)
- Connector version 1.5.0. Two new tools, nothing more:
  - `list_projects`: the front burner (title, "n of m done", its to-dos numbered with [x] for done
    and "(on date)" when one is on a day) and the back-burner titles, "(from Claude)" where Claude
    added one. If two are in front (an older build), both are listed with a note.
  - `add_project` (`title` only): adds a title to the back burner. Not added again when an open
    project has the same title (case and spaces ignored); a closed project does not count.
- Claude cannot start, swap, park, finish, rename or delete a project, and cannot add or change a
  project's to-dos (the server instructions say so, and tell Claude not to add a project's to-dos
  with `add_task`). The owner decides what goes on the front burner.
- Stored as one `sync_record` row (tbl `project`) in exactly the phone's shape: `id`, `created_at`,
  `updated_at`, `name`, `by_when` null, `status` parked, plus `source` claude. The phone has no
  `source` column on projects and drops it, so "from Claude" shows only in `list_projects`, not in
  the app. The server keeps the source when the phone sends the project back; a project new from
  the app is the owner's. Round-trip test with the phone's own schema in `server/test/projects.test.ts`.

## Product-rule notes
- CLAUDE.md says "no suggestions anywhere" and "local-first, no server for v1". The owner chose this feature knowingly; tasks from Claude are ordinary tasks, and the app itself still never shows advice.
- Data model addition: `task.source` (owner / claude); sync columns (`updated_at`, `deleted_at` already exist).

## Created
- 5 Dec 2026: Render Postgres `daily-10-db` (id dpg-dc9r8ol9el5s73fbq7ig-a), plan 0.1c-256mb, 1 GB, Frankfurt, Postgres 18, in "Rindert's workspace". About $6.30/month, approved by the owner. No IP allow list: reachable only from services inside Render.
- Web service: start on the free plan (spins down after 15 min idle); $7/month always-on is the upgrade path.

## Still open
- Code hosting for Render deploys (GitHub repository).
- Morning routine time.
