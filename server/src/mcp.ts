// The MCP server Claude connects to. Three small tools; Claude can read and add, nothing else.
import { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod';
import type { Db } from './db.js';
import { addDays, todayIn, type TaskRow } from './rules.js';
import { addClaudeTask, listDay, listNext } from './store.js';

function line(t: TaskRow, i: number): string {
  const bits = [`${i + 1}. [${t.done ? 'x' : ' '}] ${t.text}`];
  if (t.choice_text) bits.push(`(${t.choice_text})`);
  if (t.is_highlight) bits.push('(highlight)');
  if (t.habit_id) bits.push('(habit)');
  if (t.source === 'claude') bits.push('(from Claude)');
  if (t.came_from_date) bits.push(`(from ${t.came_from_date})`);
  return bits.join(' ');
}

const brief = (t: TaskRow) => ({
  text: t.text,
  done: !!t.done,
  highlight: !!t.is_highlight,
  habit: !!t.habit_id,
  from_claude: t.source === 'claude',
  ...(t.date ? { date: t.date } : {}),
});

export function buildMcpServer(db: Db, tz: string): McpServer {
  const server = new McpServer(
    { name: 'daily-10', version: '1.0.0' },
    {
      instructions:
        `Daily 10 is the owner's to-do app: each day is a card with ten lines (ten is the standard, not a limit), ` +
        `and unfinished tasks wait in a list called Next. Dates are in the owner's time zone (${tz}). ` +
        `Add a task with a date only when it clearly belongs to that day (a meeting to prepare, a deadline); ` +
        `otherwise leave the date out so it goes to Next. Look at the day or Next first to avoid repeats. ` +
        `Tasks you add are marked "from Claude". You cannot tick off, change or delete tasks.`,
    },
  );

  server.registerTool(
    'list_day',
    {
      title: 'List a day',
      description:
        `What is on one day's card, in order: the owner's tasks, habit lines and tasks from Claude, with done marks. ` +
        `Habit lines show up once the owner's phone has opened that day. Date as YYYY-MM-DD (owner's time zone: ${tz}).`,
      inputSchema: z.object({ date: z.string().describe('The day, as YYYY-MM-DD.') }),
      annotations: { readOnlyHint: true },
    },
    async ({ date }) => {
      const today = todayIn(tz);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return { content: [{ type: 'text', text: 'The date must look like 2026-12-31.' }], isError: true };
      }
      const tasks = await listDay(db, date);
      const head = `${date}${date === today ? ' (today)' : date === addDays(today, 1) ? ' (tomorrow)' : ''}. Today is ${today}.`;
      const body = tasks.length ? tasks.map(line).join('\n') : 'Nothing on this card yet.';
      return {
        content: [{ type: 'text', text: `${head}\n${body}` }],
        structuredContent: { date, today, tasks: tasks.map(brief) },
      };
    },
  );

  server.registerTool(
    'list_next',
    {
      title: 'List Next',
      description: 'What waits in Next: open tasks without a day, in order.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => {
      const tasks = await listNext(db);
      const today = todayIn(tz);
      const body = tasks.length ? tasks.map(line).join('\n') : 'Next is empty.';
      return {
        content: [{ type: 'text', text: `Next (today is ${today}):\n${body}` }],
        structuredContent: { today, tasks: tasks.map(brief) },
      };
    },
  );

  server.registerTool(
    'add_task',
    {
      title: 'Add a task',
      description:
        `Add one task. With a date (YYYY-MM-DD, today or later, owner's time zone ${tz}) it goes on that day's card; ` +
        `without a date it goes to Next. It is marked "from Claude". The same open task in the same place is not added twice. ` +
        `Keep the text short, like a line on a paper card (under 200 characters).`,
      inputSchema: z.object({
        text: z.string().describe('The task, short, in the owner\'s words.'),
        date: z.string().optional().describe('Optional day for the card, YYYY-MM-DD. Leave out for Next.'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async ({ text, date }) => {
      const r = await addClaudeTask(db, text, date, todayIn(tz));
      if (!r.ok) return { content: [{ type: 'text', text: r.error }], isError: true };
      const where = r.task.list === 'day' ? `the card of ${r.task.date}` : 'Next';
      const msg = r.created ? `Added "${r.task.text}" to ${where}.` : `"${r.task.text}" is already on ${where}; not added again.`;
      return { content: [{ type: 'text', text: msg }], structuredContent: { created: r.created, task: brief(r.task) } };
    },
  );

  return server;
}
