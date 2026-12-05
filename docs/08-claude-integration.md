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
   - `list_day(date)`: what is on a day's card.
   - `list_next()`: what waits in Next.
   - `add_task(text, date?)`: with a date → that day's card; without → Next. Always marked source = claude.
   - Claude cannot delete, tick off or change the owner's own tasks.
4. **Daily routine:** a Claude scheduled task (claude.ai) each morning that reads Calendar/Gmail and calls `add_task`.

## Product-rule notes
- CLAUDE.md says "no suggestions anywhere" and "local-first, no server for v1". The owner chose this feature knowingly; tasks from Claude are ordinary tasks, and the app itself still never shows advice.
- Data model addition: `task.source` (owner / claude); sync columns (`updated_at`, `deleted_at` already exist).

## Created
- 5 Dec 2026: Render Postgres `daily-10-db` (id dpg-dc9r8ol9el5s73fbq7ig-a), plan 0.1c-256mb, 1 GB, Frankfurt, Postgres 18, in "Rindert's workspace". About $6.30/month, approved by the owner. No IP allow list: reachable only from services inside Render.
- Web service: start on the free plan (spins down after 15 min idle); $7/month always-on is the upgrade path.

## Still open
- Code hosting for Render deploys (GitHub repository).
- Morning routine time.
