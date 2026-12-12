// One-time clean-ups, run at start-up. Each is safe to run again (it only touches rows that are
// still there), so it does nothing after the first time.
import type { Db } from './db.js';

/**
 * 12 Dec 2026, approved by the owner: the 23 "… jarig" tasks Claude put on 2027 cards as a
 * workaround before add_birthday existed. Exactly these ids; only tasks from Claude that are not
 * deleted yet. Marked deleted (with a new rev), so the phone removes them on its next sync.
 */
export const JARIG_TASK_IDS = [
  '4879c081-0692-41cc-94ae-74a46017b4ca', '1173eec5-7350-4aa7-82ea-34ad6c614147', '1ad10379-0f07-4253-b081-ee618dd3684d',
  '4a771a86-65e3-40f6-b5cb-e1b09434c386', 'c8961185-863d-40b4-bf77-b064014a360b', '33a6a126-5622-4376-b3ad-f83bd96a7a78',
  '7b1ba9ba-8036-4901-86d3-5284f105f9f7', 'bf74c647-ae97-42e3-8adb-0162be99b1df', '2621501c-afac-44f2-af9a-e80a78ad4496',
  'e98ffed0-c329-4f71-923e-9d92e3fc9995', '3ec810fd-3a2d-4b7a-9967-7bb1b8930c18', '837b1325-d0c2-48b6-9c1c-2e4672ea8e6e',
  '6dc908a3-acbf-4d3c-975e-a704f62ff28e', '858817af-5b30-464f-bf24-6acbb0fb380c', 'd36105cc-183d-4879-8b7d-2e9aac7c08ea',
  '04ffb6e2-3901-496d-ada6-889fb2d7f7a1', '52acdd60-14d3-4f1a-a400-bad70c5f4c59', 'd51c12f6-9286-4553-bd9f-5b903dffc694',
  'e98e8d73-08ea-4b8a-9c23-10bc77a9a8e4', '9d441ff6-c582-4d80-bc69-38517634e437', '74f3458e-89b4-4205-b7f6-ff427d1771a7',
  '86cde7dd-a9ee-4ed5-8fd5-15e1c9f45883', 'b1a3c2b0-443a-4ffe-ac1c-903e03a31d62',
];

/**
 * Forget sign-in data that can no longer be used: passes expired over a day ago, used or expired
 * one-time codes, and sign-ins that were never finished. Runs at start-up and every hour.
 */
export async function removeExpiredSignIns(db: Db): Promise<void> {
  await db.query(`DELETE FROM oauth_token WHERE expires_at < now() - interval '1 day'`);
  await db.query(`DELETE FROM oauth_code WHERE expires_at < now()`);
  await db.query(`DELETE FROM auth_request WHERE expires_at < now()`);
}

/** Returns how many tasks were marked deleted this time (0 after the first run). */
export async function removeJarigTasks(db: Db, now = new Date()): Promise<number> {
  const { rows } = await db.query<{ id: string }>(
    `UPDATE task SET deleted_at = $2, updated_at = $2, rev = nextval('task_rev')
     WHERE id = ANY($1::text[]) AND source = 'claude' AND deleted_at IS NULL RETURNING id`,
    [JARIG_TASK_IDS, now.toISOString()],
  );
  return rows.length;
}
