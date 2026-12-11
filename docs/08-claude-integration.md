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
   - `add_task(text, date?)`: with a date → that day's card; without → Next. Always marked source = claude.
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

## Product-rule notes
- CLAUDE.md says "no suggestions anywhere" and "local-first, no server for v1". The owner chose this feature knowingly; tasks from Claude are ordinary tasks, and the app itself still never shows advice.
- Data model addition: `task.source` (owner / claude); sync columns (`updated_at`, `deleted_at` already exist).

## Created
- 5 Dec 2026: Render Postgres `daily-10-db` (id dpg-dc9r8ol9el5s73fbq7ig-a), plan 0.1c-256mb, 1 GB, Frankfurt, Postgres 18, in "Rindert's workspace". About $6.30/month, approved by the owner. No IP allow list: reachable only from services inside Render.
- Web service: start on the free plan (spins down after 15 min idle); $7/month always-on is the upgrade path.

## Still open
- Code hosting for Render deploys (GitHub repository).
- Morning routine time.
