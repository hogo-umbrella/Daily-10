// Test helper: the app's migrations on a real SQLite database in memory (Node's own node:sqlite),
// with the few synchronous methods of expo-sqlite that the data layer uses.
import { MIGRATIONS } from '../schema';

type Param = string | number | null;

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (path: string) => {
    exec: (sql: string) => void;
    prepare: (sql: string) => {
      run: (...p: Param[]) => unknown;
      all: (...p: Param[]) => unknown[];
      get: (...p: Param[]) => unknown;
    };
  };
};

export type TestDb = ReturnType<typeof openTestDb>;

/** A fresh database, migrated up to `upTo` migrations (all by default). */
export function openTestDb(upTo = MIGRATIONS.length) {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON;');
  const plain = (rows: unknown[]) => rows.map((r) => ({ ...(r as object) }));
  const db = {
    raw,
    execSync: (sql: string) => raw.exec(sql),
    runSync: (sql: string, ...p: Param[]) => raw.prepare(sql).run(...p),
    getAllSync: <T>(sql: string, ...p: Param[]) => plain(raw.prepare(sql).all(...p)) as T[],
    getFirstSync: <T>(sql: string, ...p: Param[]) => {
      const r = raw.prepare(sql).get(...p);
      return (r ? { ...(r as object) } : null) as T | null;
    },
    withTransactionSync: (fn: () => void) => {
      raw.exec('BEGIN');
      try {
        fn();
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
    /** Run the migrations from `from` (0-based) up to `to`. */
    migrate: (from: number, to = MIGRATIONS.length) => {
      for (let i = from; i < to; i++) raw.exec(MIGRATIONS[i]);
    },
  };
  db.migrate(0, upTo);
  return db;
}
