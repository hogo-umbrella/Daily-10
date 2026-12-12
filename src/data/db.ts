// Opens the local SQLite database (expo-sqlite, synchronous API) and runs migrations.
import * as SQLite from 'expo-sqlite';
import { MIGRATIONS } from './schema';

let db: SQLite.SQLiteDatabase | null = null;

/**
 * The website runs SQLite in a web worker that loads in the background: wait for it once before
 * the first synchronous call (on the phone the database is ready at once).
 */
export async function prepareDb(): Promise<void> {
  await SQLite.openDatabaseAsync('daily10.db');
}

/** The app's database, opened and migrated on first use. */
export function getDb(): SQLite.SQLiteDatabase {
  if (db) return db;
  const opened = SQLite.openDatabaseSync('daily10.db');
  opened.execSync(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;`);
  migrate(opened);
  db = opened;
  return db;
}

function migrate(d: SQLite.SQLiteDatabase) {
  const row = d.getFirstSync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    const sql = MIGRATIONS[version];
    d.withTransactionSync(() => {
      d.execSync(sql);
    });
    version += 1;
    d.execSync(`PRAGMA user_version = ${version}`);
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** Random id that is unique enough for one phone and later sync. */
export function newId(): string {
  const rand = () => Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0');
  return `${Date.now().toString(16)}-${rand()}-${rand()}`;
}
