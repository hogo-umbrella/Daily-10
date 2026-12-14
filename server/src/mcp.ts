// The MCP server Claude connects to. Claude can read and add (tasks, birthdays, "Good to know"
// notes, back-burner project titles), nothing else: it cannot tick off, change or delete anything.
import { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod';
import type { Db } from './db.js';
import { CLAUDE_REPEATS, describeRule, firstOccurrenceOnOrAfter, type ServerRule } from './repeatRules.js';
import { addDays, dayMonthText, todayIn, type BirthdayRow, type NoteRow, type ProjectRecord, type StepRecord, type TaskRow } from './rules.js';
import {
  activeRules,
  addClaudeBirthday,
  addClaudeNote,
  addClaudeProject,
  addClaudeRepeatingTask,
  addClaudeTask,
  birthdaysOn,
  listBirthdays,
  listBurners,
  listDay,
  listNext,
  listRules,
  notesOn,
  repeatsDueOn,
  virtualTask,
  type DayBirthday,
} from './store.js';

/** How a repeating task's rule reads, per rule id ("every year on 1 December"). */
type Rhythms = Map<string, string>;
const rhythmsOf = (rules: ServerRule[]): Rhythms => new Map(rules.map((r) => [r.id, describeRule(r)]));
const rhythmOf = (t: TaskRow, rhythms: Rhythms) => (t.repeat_rule_id ? (rhythms.get(t.repeat_rule_id) ?? 'repeating') : null);

function line(t: TaskRow, i: number, rhythms: Rhythms): string {
  const bits = [`${i + 1}. [${t.done ? 'x' : ' '}] ${t.text}`];
  if (t.choice_text) bits.push(`(${t.choice_text})`);
  if (t.is_highlight) bits.push('(highlight)');
  if (t.habit_id) bits.push('(habit)');
  const rhythm = rhythmOf(t, rhythms);
  if (rhythm) bits.push(rhythm === 'repeating' ? '(repeating)' : `(repeats ${rhythm})`);
  if (t.source === 'claude') bits.push('(from Claude)');
  if (t.came_from_date) bits.push(`(from ${t.came_from_date})`);
  return bits.join(' ');
}

const brief = (t: TaskRow, rhythms: Rhythms = new Map()) => ({
  text: t.text,
  done: !!t.done,
  highlight: !!t.is_highlight,
  habit: !!t.habit_id,
  from_claude: t.source === 'claude',
  ...(t.date ? { date: t.date } : {}),
  ...(t.repeat_rule_id ? { repeats: rhythmOf(t, rhythms) } : {}),
});

const ruleBrief = (r: ServerRule, today: string) => ({
  text: r.text,
  repeats: describeRule(r),
  start_date: r.start_date,
  next_date: firstOccurrenceOnOrAfter(r, today),
  from_claude: r.source === 'claude',
});

const birthdayBrief = (b: BirthdayRow) => ({
  name: b.name,
  day: b.day,
  month: b.month,
  birth_year: b.birth_year,
  from_claude: b.source === 'claude',
});

const noteBrief = (n: NoteRow) => ({
  text: n.text,
  from_date: n.from_date,
  until_date: n.until_date,
  repeats_yearly: !!n.repeats_yearly,
  from_claude: n.source === 'claude',
});

const birthdayLine = (b: DayBirthday) =>
  `- Birthday: ${b.name}${b.age !== null ? ` (turns ${b.age})` : ''}${b.source === 'claude' ? ' (from Claude)' : ''}`;

const noteLine = (n: NoteRow, date: string) => {
  const bits = [`- Good to know: ${n.text}`];
  if (n.from_date !== n.until_date) bits.push(`(${n.from_date} to ${n.until_date})`);
  if (n.repeats_yearly) bits.push('(every year)');
  if (n.hidden_on === date) bits.push('(hidden by the owner for this day)');
  if (n.source === 'claude') bits.push('(from Claude)');
  return bits.join(' ');
};

const todoBrief = (s: StepRecord) => ({ text: s.text, done: !!s.done, ...(s.planned_date ? { on_day: s.planned_date } : {}) });
const projectBrief = (p: ProjectRecord) => ({ title: p.name, from_claude: p.source === 'claude' });
const projectMark = (p: ProjectRecord) => (p.source === 'claude' ? ' (from Claude)' : '');

const bad = (text: string) => ({ content: [{ type: 'text' as const, text }], isError: true });

export function buildMcpServer(db: Db, tz: string): McpServer {
  const server = new McpServer(
    { name: 'okido', title: 'Okido', version: '1.5.0' },
    {
      instructions:
        `Okido (formerly Daily 10) is the owner's to-do app: each day is a card with ten lines (ten is the standard, not a limit), ` +
        `and unfinished tasks wait in a list called Next. All dates, "today" and "tomorrow" are in the owner's current local time: ` +
        `the time zone his phone last reported (now ${tz}). It follows him when he travels.\n` +
        `Three kinds of things can be added, and each has its own place:\n` +
        `- A task (add_task) is something to do. It takes a line on the card and moves to Next if it is not done. ` +
        `Give a date only when it clearly belongs to that day (a meeting to prepare, a deadline); otherwise leave the date out so it goes to Next.\n` +
        `- A repeating task (add_task with repeat: weekly, monthly or yearly) is a task that comes back by itself: pay a yearly bill, ` +
        `a monthly report. The date is the first time it is due (within a year from today); after that it comes back every week, month or year, ` +
        `with no end. Add it once with repeat; never add the same task separately for each week, month or year. ` +
        `Before adding one, check list_repeating: a task that already repeats is not added again.\n` +
        `- A birthday (add_birthday) is someone's birthday. It repeats every year by itself and shows in a birthday box above the card on that day, ` +
        `with the age when the birth year is known. Never add a birthday as a task (no "X jarig" lines), and add it once, not per year.\n` +
        `- A good-to-know (add_good_to_know) is something to know on a day, not to do: a school holiday, someone away, a bin day, a reminder of context. ` +
        `It shows as a note above the card, has no checkbox, does not take one of the ten lines and does not move to Next.\n` +
        `Projects (Later › Projects in the app) work as a front burner and a back burner: one project at a time is on the front burner and has to-dos; ` +
        `every other project waits on the back burner as a title only. list_projects shows both. add_project adds a title to the back burner, nothing more. ` +
        `You cannot start, swap, park, finish, rename or delete a project, and you cannot add, tick off or change its to-dos: the owner decides what goes on the front burner, in the app. ` +
        `A project is not a task: do not add a project's to-dos with add_task.\n` +
        `Look first to avoid repeats: list_projects shows the projects; list_day shows a day's tasks (repeating ones labelled), birthdays and good-to-knows; list_birthdays shows all birthdays; ` +
        `list_next shows Next; list_repeating shows every repeating task. ` +
        `Everything you add is marked "from Claude". You cannot tick off, change, stop or delete anything (also not a repeating task or a project); ` +
        `if something needs changing, ask the owner to do it in the app.`,
    },
  );

  server.registerTool(
    'list_day',
    {
      title: 'List a day',
      description:
        `What is on one day: the card's lines in order (the owner's tasks, habit lines and tasks from Claude, with done marks; ` +
        `repeating tasks labelled "repeats …", also on later days before the app has made their line), ` +
        `plus that day's birthdays (with the age turned, when the birth year is known) and good-to-know notes, each labelled. ` +
        `Habit lines show up once the owner's phone has opened that day. Date as YYYY-MM-DD, in the owner's current local time (now ${tz}).`,
      inputSchema: z.object({ date: z.string().describe('The day, as YYYY-MM-DD.') }),
      annotations: { readOnlyHint: true },
    },
    async ({ date }) => {
      const today = todayIn(tz);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return bad('The date must look like 2026-12-31.');
      const [cardTasks, birthdays, notes, rules] = [
        await listDay(db, date),
        await birthdaysOn(db, date),
        await notesOn(db, date),
        await listRules(db),
      ];
      const rhythms = rhythmsOf(rules);
      const tasks = [...cardTasks, ...(await repeatsDueOn(db, date, today)).map((r) => virtualTask(r, date))];
      const head = `${date}${date === today ? ' (today)' : date === addDays(today, 1) ? ' (tomorrow)' : ''}. Today is ${today} (${tz}).`;
      const above = [...birthdays.map(birthdayLine), ...notes.map((n) => noteLine(n, date))];
      const parts = [head];
      if (above.length) parts.push(`Above the card:\n${above.join('\n')}`);
      parts.push(tasks.length ? `Card:\n${tasks.map((t, i) => line(t, i, rhythms)).join('\n')}` : 'Nothing on this card yet.');
      return {
        content: [{ type: 'text', text: parts.join('\n') }],
        structuredContent: {
          date,
          today,
          time_zone: tz,
          tasks: tasks.map((t) => brief(t, rhythms)),
          birthdays: birthdays.map((b) => ({ ...birthdayBrief(b), age: b.age })),
          good_to_know: notes.map(noteBrief),
        },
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
      const rhythms = rhythmsOf(await listRules(db));
      const body = tasks.length ? tasks.map((t, i) => line(t, i, rhythms)).join('\n') : 'Next is empty.';
      return {
        content: [{ type: 'text', text: `Next (today is ${today}):\n${body}` }],
        structuredContent: { today, tasks: tasks.map((t) => brief(t, rhythms)) },
      };
    },
  );

  server.registerTool(
    'list_birthdays',
    {
      title: 'List birthdays',
      description: 'Every stored birthday in calendar order: name, day, month and birth year (when known).',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => {
      const all = await listBirthdays(db);
      const body = all.length
        ? all
            .map((b) => `- ${dayMonthText(b.day, b.month)}: ${b.name}${b.birth_year ? ` (born ${b.birth_year})` : ''}${b.source === 'claude' ? ' (from Claude)' : ''}`)
            .join('\n')
        : 'No birthdays stored yet.';
      return {
        content: [{ type: 'text', text: `Birthdays (${all.length}):\n${body}` }],
        structuredContent: { birthdays: all.map(birthdayBrief) },
      };
    },
  );

  server.registerTool(
    'list_repeating',
    {
      title: 'List repeating tasks',
      description:
        `Every task that repeats by itself and is still running: its text, how often it comes back, the first day, ` +
        `the next day it is due and whether you added it ("from Claude"). Check this before adding a repeating task. ` +
        `Stopped repeating tasks are not listed. Only the owner can change or stop one, in the app.`,
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => {
      const today = todayIn(tz);
      const rules = await activeRules(db, today);
      const body = rules.length
        ? rules
            .map((r) => {
              const next = firstOccurrenceOnOrAfter(r, today);
              return `- ${r.text}: ${describeRule(r)} (since ${r.start_date}${next ? `, next on ${next}` : ''})${r.source === 'claude' ? ' (from Claude)' : ''}`;
            })
            .join('\n')
        : 'Nothing repeats yet.';
      return {
        content: [{ type: 'text', text: `Repeating tasks (today is ${today}):\n${body}` }],
        structuredContent: { today, repeating: rules.map((r) => ruleBrief(r, today)) },
      };
    },
  );

  server.registerTool(
    'list_projects',
    {
      title: 'List projects',
      description:
        `The owner's projects. The front burner (normally one project) with its to-dos in his order, each open or done ` +
        `(and the day it is put on, when he put it on a day), and the back burner: titles only, waiting their turn. ` +
        `Closed projects are not listed. Check this before add_project.`,
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => {
      const { front, back } = await listBurners(db);
      const parts: string[] = [];
      if (!front.length) parts.push('Front burner: nothing (the owner has not chosen one).');
      for (const p of front) {
        const done = p.todos.filter((t) => t.done).length;
        const todos = p.todos.length
          ? p.todos.map((t, i) => `${i + 1}. [${t.done ? 'x' : ' '}] ${t.text}${t.planned_date && !t.done ? ` (on ${t.planned_date})` : ''}`).join('\n')
          : 'No to-dos yet.';
        parts.push(`Front burner: ${p.name}${projectMark(p)} (${done} of ${p.todos.length} done)\n${todos}`);
      }
      if (front.length > 1) parts.push('(More than one project is in front; the app asks the owner which one stays.)');
      parts.push(back.length ? `Back burner (${back.length}):\n${back.map((p) => `- ${p.name}${projectMark(p)}`).join('\n')}` : 'Back burner: empty.');
      return {
        content: [{ type: 'text', text: parts.join('\n') }],
        structuredContent: {
          front_burner: front.map((p) => ({
            ...projectBrief(p),
            done: p.todos.filter((t) => t.done).length,
            open: p.todos.filter((t) => !t.done).length,
            todos: p.todos.map(todoBrief),
          })),
          back_burner: back.map(projectBrief),
        },
      };
    },
  );

  server.registerTool(
    'add_project',
    {
      title: 'Add a project to the back burner',
      description:
        `Add a project title to the back burner, where projects wait their turn as titles only. Nothing else: no to-dos, no date, ` +
        `and it never goes on the front burner (only the owner chooses that, in the app). A project with the same title on either burner ` +
        `(case ignored) is not added twice; check list_projects first. Keep the title short (under 200 characters). It is marked "from Claude".`,
      inputSchema: z.object({ title: z.string().describe('The project title, short, in the owner\'s words.') }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async ({ title }) => {
      const r = await addClaudeProject(db, title);
      if (!r.ok) return bad(r.error);
      const p = r.project;
      const where = p.status === 'active' ? 'on the front burner' : p.status === 'parked' ? 'on the back burner' : 'there';
      const msg = r.created ? `Added "${p.name}" to the back burner.` : `"${p.name}" is already ${where}; not added again.`;
      return { content: [{ type: 'text', text: msg }], structuredContent: { created: r.created, project: projectBrief(p) } };
    },
  );

  server.registerTool(
    'add_task',
    {
      title: 'Add a task',
      description:
        `Add one task (something to do). With a date (YYYY-MM-DD, today or later, owner's current local time, now ${tz}) it goes on that day's card; ` +
        `without a date it goes to Next. It is marked "from Claude". The same open task in the same place is not added twice. ` +
        `With repeat (weekly, monthly or yearly) the task comes back by itself with no end: the date is required and is the first time ` +
        `(today or later, within a year from today); it then shows on that day's card every week, month or year. ` +
        `Add a repeating task once, never once per year. A task that already repeats (see list_repeating) is not added again. ` +
        `Keep the text short, like a line on a paper card (under 200 characters). Birthdays and things to know are not tasks: use add_birthday or add_good_to_know.`,
      inputSchema: z.object({
        text: z.string().describe('The task, short, in the owner\'s words.'),
        date: z.string().optional().describe('Optional day for the card, YYYY-MM-DD. Leave out for Next. Required with repeat: the first time.'),
        repeat: z
          .enum(CLAUDE_REPEATS)
          .optional()
          .describe('Optional: weekly, monthly or yearly. The task then comes back on the same weekday, day of the month or date, with no end.'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async ({ text, date, repeat }) => {
      const today = todayIn(tz);
      if (repeat) {
        const r = await addClaudeRepeatingTask(db, text, date, repeat, today);
        if (!r.ok) return bad(r.error);
        if (r.created) {
          const msg = `Added "${r.rule.text}", repeating ${describeRule(r.rule)}, first on ${r.rule.start_date}. It shows on the card each time.`;
          return { content: [{ type: 'text', text: msg }], structuredContent: { created: true, repeating: ruleBrief(r.rule, today) } };
        }
        if (r.reason === 'rule') {
          const msg = `"${r.rule.text}" already repeats (${describeRule(r.rule)}); not added again. Only the owner can change it, in the app.`;
          return { content: [{ type: 'text', text: msg }], structuredContent: { created: false, repeating: ruleBrief(r.rule, today) } };
        }
        const where = r.task.list === 'day' ? `on the card of ${r.task.date}` : 'in Next';
        const msg = `"${r.task.text}" already waits ${where}; not added again. If it should repeat, ask the owner to set Repeat on it in the app.`;
        return { content: [{ type: 'text', text: msg }], structuredContent: { created: false, task: brief(r.task) } };
      }
      const r = await addClaudeTask(db, text, date, today);
      if (!r.ok) return bad(r.error);
      if (r.repeating) {
        const msg = `"${r.repeating.text}" already repeats (${describeRule(r.repeating)}) and falls on ${r.task.date}; not added again.`;
        return { content: [{ type: 'text', text: msg }], structuredContent: { created: false, repeating: ruleBrief(r.repeating, today) } };
      }
      const where = r.task.list === 'day' ? `the card of ${r.task.date}` : 'Next';
      const msg = r.created ? `Added "${r.task.text}" to ${where}.` : `"${r.task.text}" is already on ${where}; not added again.`;
      return { content: [{ type: 'text', text: msg }], structuredContent: { created: r.created, task: brief(r.task) } };
    },
  );

  server.registerTool(
    'add_birthday',
    {
      title: 'Add a birthday',
      description:
        `Add someone's birthday. It repeats every year by itself and shows in the birthday box above the card on that day ` +
        `(not as a task). With a birth year the app shows the age they turn, worked out each year. Add it once, not per year. ` +
        `The same name on the same day and month is not added twice (check list_birthdays first). It is marked "from Claude".`,
      inputSchema: z.object({
        name: z.string().describe('Who it is, as the owner calls them (under 100 characters).'),
        day: z.number().int().describe('Day of the month, 1–31.'),
        month: z.number().int().describe('Month, 1–12.'),
        birth_year: z.number().int().optional().describe('Optional year of birth, for the age. Leave out when unknown.'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async ({ name, day, month, birth_year }) => {
      const today = todayIn(tz);
      const r = await addClaudeBirthday(db, { name, day, month, birthYear: birth_year }, today);
      if (!r.ok) return bad(r.error);
      const b = r.birthday;
      const when = dayMonthText(b.day, b.month);
      const year = b.birth_year ? ` (born ${b.birth_year})` : '';
      const msg = r.created
        ? `Added ${b.name}'s birthday on ${when}${year}. It shows every year in the birthday box.`
        : `${b.name}'s birthday on ${when} is already stored${year}; not added again.`;
      return { content: [{ type: 'text', text: msg }], structuredContent: { created: r.created, birthday: birthdayBrief(b) } };
    },
  );

  server.registerTool(
    'add_good_to_know',
    {
      title: 'Add a good-to-know',
      description:
        `Add something to know on a day, not to do: it shows as a note above that day's card, has no checkbox, ` +
        `does not take one of the ten lines and does not move to Next. Date YYYY-MM-DD, today or later (owner's current local time, now ${tz}). ` +
        `Set repeat_yearly for things that come back every year on that date. The same text on the same day is not added twice. ` +
        `Keep it short (under 200 characters). It is marked "from Claude".`,
      inputSchema: z.object({
        text: z.string().describe('What to know, short.'),
        date: z.string().describe('The day, YYYY-MM-DD.'),
        repeat_yearly: z.boolean().optional().describe('Show it on this date every year. Default: no.'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async ({ text, date, repeat_yearly }) => {
      const r = await addClaudeNote(db, { text, date, yearly: repeat_yearly }, todayIn(tz));
      if (!r.ok) return bad(r.error);
      const n = r.note;
      const yearly = n.repeats_yearly ? ', every year' : '';
      const msg = r.created
        ? `Added "${n.text}" as good to know on ${n.from_date}${yearly}.`
        : `"${n.text}" is already a good-to-know on ${date}; not added again.`;
      return { content: [{ type: 'text', text: msg }], structuredContent: { created: r.created, good_to_know: noteBrief(n) } };
    },
  );

  return server;
}
