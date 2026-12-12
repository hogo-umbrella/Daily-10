import { createHash, randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import type { Config } from '../src/config.js';
import { migrate, type Db } from '../src/db.js';

export async function testDb(): Promise<Db> {
  const pg = new PGlite();
  const db: Db = {
    async query<T>(sql: string, params?: unknown[]) {
      const r = await pg.query<T>(sql, params as unknown[]);
      return { rows: r.rows };
    },
    async exec(sql: string) {
      await pg.exec(sql);
    },
  };
  await migrate(db);
  return db;
}

export const config: Config = {
  publicUrl: 'https://d10.test',
  databaseUrl: 'x',
  googleClientId: 'gid',
  googleClientSecret: 'gsecret',
  ownerEmail: 'owner@example.com',
  ownerTz: 'Europe/Amsterdam',
  port: 0,
  webOrigins: ['https://okido.test'],
};

export function pkce() {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

/** A phone task row with defaults. */
export function row(over: Record<string, unknown> = {}) {
  return {
    id: 't1',
    created_at: '2026-12-05T08:00:00.000Z',
    updated_at: '2026-12-05T08:00:00.000Z',
    text: 'Buy milk',
    list: 'day',
    date: '2026-12-05',
    position: 0,
    is_highlight: 0,
    done: 0,
    done_at: null,
    came_from_date: null,
    habit_id: null,
    choice_text: null,
    skipped: 0,
    repeat_rule_id: null,
    occurrence_date: null,
    project_step_id: null,
    deleted_at: null,
    ...over,
  };
}
