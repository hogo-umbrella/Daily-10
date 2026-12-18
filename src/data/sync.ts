// Sync with the Daily 10 server (docs/08-claude-integration.md). Local-first: the phone's
// SQLite stays the source for the screens; this sends what changed and brings in what changed
// on the server (tasks, birthdays and good-to-knows Claude added). Without a connection nothing breaks: it tries again later.
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { deviceTimeZone, todayKey } from '@/lib/dates';
import { requestTimeoutMs, retryDelay, syncAgain, syncForAppState, WAKE_TIMEOUT_MS } from '@/lib/syncTiming';
import {
  BIRTHDAY_SYNC_COLUMNS,
  NOTE_SYNC_COLUMNS,
  outgoingChange,
  planApply,
  planApplySimple,
  RECORD_KINDS,
  sortRecords,
  SYNC_COLUMNS,
  toBase64Url,
  type BirthdaySyncRow,
  type NoteSyncRow,
  type OutboxKind,
  type RecordSyncRow,
  type SyncRow,
} from '@/lib/sync';
import { getDb, nowIso } from './db';
import { notifyChanged, onDataChanged, setPullBeforeNewDay } from './index';
import { deleteEverything } from './menuRepo';
import { carryOver, removeDoubleLines, repeatBurnerMove } from './repo';
import { tokenStore } from './tokenStore';

const IS_WEB = Platform.OS === 'web';
/** The phone app and the website are separate clients on the server, each with one return address. */
const CLIENT_ID = IS_WEB ? 'okido-web' : 'daily-10-app';
const redirectAddress = () => (IS_WEB ? `${window.location.origin}/auth` : Linking.createURL('auth'));
/** The website leaves the page for the sign-in and comes back to /auth: these survive that trip. */
const K_PENDING = 'okido_signin_pending';
const K_ACCESS = 'd10_access';
const K_REFRESH = 'd10_refresh';
const K_EXPIRES = 'd10_access_expires';
const BATCH = 500;

export function serverUrl(): string {
  const extra = (Constants.expoConfig?.extra ?? {}) as { serverUrl?: string };
  return (extra.serverUrl ?? '').replace(/\/+$/, '');
}

// ---------- sync_state ----------

function getState(key: string): string | null {
  return getDb().getFirstSync<{ value: string | null }>('SELECT value FROM sync_state WHERE key = ?', key)?.value ?? null;
}
function setState(key: string, value: string | null) {
  if (value === null) getDb().runSync('DELETE FROM sync_state WHERE key = ?', key);
  else getDb().runSync('INSERT OR REPLACE INTO sync_state (key, value) VALUES (?, ?)', key, value);
}

export type SyncStatus = { signedIn: boolean; email: string | null; lastSync: string | null; error: string | null; busy: boolean };

let status: SyncStatus | null = null;
const listeners = new Set<() => void>();
function readStatus(): SyncStatus {
  return {
    signedIn: getState('on') === '1',
    email: getState('email'),
    lastSync: getState('last_sync'),
    error: getState('last_error'),
    busy: running !== null,
  };
}
function emit() {
  status = readStatus();
  listeners.forEach((l) => l());
}

/** Signed-in state, last sync and last error, for Account and data. */
export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (status ??= readStatus()),
  );
}

// ---------- tokens ----------

class SignedOut extends Error {}
class Offline extends Error {}

/** Form encoding without URLSearchParams (React Native's is incomplete). */
const form = (o: Record<string, string>) =>
  Object.entries(o)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

/** When the server last answered (ms), to tell whether it may be asleep. */
let lastAnswerAt: number | null = null;

/**
 * fetch with a time limit: generous (90 s) when the server may be waking up, 30 s when it
 * answered a moment ago. A request that runs out of time counts as no connection.
 */
async function timedFetch(url: string, init: RequestInit, ms = requestTimeoutMs(lastAnswerAt, Date.now())): Promise<Response> {
  const abort = new AbortController();
  const t = setTimeout(() => abort.abort(), ms);
  try {
    const r = await fetch(url, { ...init, signal: abort.signal });
    lastAnswerAt = Date.now();
    return r;
  } finally {
    clearTimeout(t);
  }
}

/** Wake the server early (it sleeps when nobody used it for a while): a cheap call, answer not needed. */
function wakeServer() {
  const base = serverUrl();
  if (!base || getState('on') !== '1') return;
  void timedFetch(`${base}/healthz`, { method: 'GET' }, WAKE_TIMEOUT_MS).catch(() => {});
}

async function post(path: string, body: Record<string, string>): Promise<Response> {
  try {
    return await timedFetch(`${serverUrl()}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form(body),
    });
  } catch {
    throw new Offline();
  }
}

async function saveTokens(j: { access_token: string; refresh_token: string; expires_in: number }) {
  await tokenStore.set(K_ACCESS, j.access_token);
  await tokenStore.set(K_REFRESH, j.refresh_token);
  await tokenStore.set(K_EXPIRES, String(Date.now() + j.expires_in * 1000));
}

let refreshing: Promise<string> | null = null;

async function accessToken(forceRefresh = false): Promise<string> {
  const access = await tokenStore.get(K_ACCESS);
  const expires = Number((await tokenStore.get(K_EXPIRES)) ?? 0);
  if (access && !forceRefresh && expires - 60_000 > Date.now()) return access;
  // One refresh at a time: a used refresh token is replaced, so two at once would clash.
  refreshing ??= refreshTokens().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function refreshTokens(): Promise<string> {
  const refresh = await tokenStore.get(K_REFRESH);
  if (!refresh) throw new SignedOut();
  const r = await post('/token', { grant_type: 'refresh_token', refresh_token: refresh, client_id: CLIENT_ID });
  if (r.status === 400 || r.status === 401) throw new SignedOut();
  if (!r.ok) throw new Offline();
  const j = await r.json();
  await saveTokens(j);
  return j.access_token as string;
}

async function api(path: string, body?: unknown): Promise<Response> {
  const call = async (token: string) => {
    try {
      return await timedFetch(`${serverUrl()}/api${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new Offline();
    }
  };
  let r = await call(await accessToken());
  if (r.status === 401) r = await call(await accessToken(true));
  if (r.status === 401) throw new SignedOut();
  if (!r.ok) throw new Offline();
  return r;
}

// ---------- sign in / out ----------

const randomUrlSafe = (bytes: number) => toBase64Url(btoa(String.fromCharCode(...Crypto.getRandomBytes(bytes))));

/** Whether the server answers at all (it may not be online yet). Gives up after 10 seconds. */
async function serverReady(base: string): Promise<boolean> {
  const abort = new AbortController();
  const t = setTimeout(() => abort.abort(), 10_000);
  try {
    const r = await fetch(`${base}/healthz`, { signal: abort.signal });
    return r.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

/**
 * Sign in with Google through the Daily 10 server (OAuth with PKCE in the system browser).
 * Returns null when signed in, or a short message to show.
 */
export async function signIn(): Promise<string | null> {
  const base = serverUrl();
  if (!base || !(await serverReady(base))) return 'Sign-in is not available yet.';
  const verifier = randomUrlSafe(32);
  const challenge = toBase64Url(
    await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }),
  );
  const state = randomUrlSafe(16);
  const redirectUri = redirectAddress();
  const url =
    `${base}/authorize?` +
    form({
      response_type: 'code',
      client_id: CLIENT_ID,
      redirect_uri: redirectUri,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      state,
      resource: `${base}/api`,
      scope: 'tasks',
    });
  if (IS_WEB) {
    // The whole page goes to the sign-in and comes back to /auth (see finishWebSignIn).
    window.sessionStorage.setItem(K_PENDING, JSON.stringify({ state, verifier }));
    window.location.assign(url);
    return null;
  }
  const result = await WebBrowser.openAuthSessionAsync(url, redirectUri);
  if (result.type !== 'success') return null; // closed by the owner: nothing to say
  const q = (Linking.parse(result.url).queryParams ?? {}) as Record<string, string | undefined>;
  if (q.state !== state) return 'Sign-in did not work. Try again.';
  const code = q.code;
  if (!code) return q.error === 'access_denied' ? null : 'Sign-in did not work. Try again.';
  return completeSignIn(code, verifier, redirectUri);
}

/**
 * The website, back on /auth?code=…&state=…: check the state, trade the code for passes.
 * Returns null when signed in, or a short message to show.
 */
export async function finishWebSignIn(query: Record<string, string | undefined>): Promise<string | null> {
  const raw = window.sessionStorage.getItem(K_PENDING);
  window.sessionStorage.removeItem(K_PENDING);
  const pending = raw ? (JSON.parse(raw) as { state: string; verifier: string }) : null;
  if (!pending || query.state !== pending.state) return 'Sign-in did not work. Try again.';
  if (!query.code) return query.error === 'access_denied' ? null : 'Sign-in did not work. Try again.';
  return completeSignIn(query.code, pending.verifier, redirectAddress());
}

async function completeSignIn(code: string, verifier: string, redirectUri: string): Promise<string | null> {
  const base = serverUrl();
  let r: Response;
  try {
    r = await post('/token', { grant_type: 'authorization_code', code, code_verifier: verifier, client_id: CLIENT_ID, redirect_uri: redirectUri, resource: `${base}/api` });
  } catch {
    return 'No connection. Try again when you are online.';
  }
  if (!r.ok) return 'Sign-in did not work. Try again.';
  await saveTokens(await r.json());
  let email: string | null = null;
  try {
    email = ((await (await api('/me')).json()) as { email?: string }).email ?? null;
  } catch {
    // shown as "Signed in" without the address until the next try
  }
  const d = getDb();
  d.withTransactionSync(() => {
    setState('on', '1');
    setState('email', email);
    setState('cursor', '0');
    setState('last_error', null);
    // Everything on the phone goes up once.
    d.runSync("INSERT OR REPLACE INTO sync_outbox (kind, row_id, gone) SELECT 'task', id, 0 FROM task");
    d.runSync("INSERT OR REPLACE INTO sync_outbox (kind, row_id, gone) SELECT 'birthday', id, 0 FROM birthday");
    d.runSync("INSERT OR REPLACE INTO sync_outbox (kind, row_id, gone) SELECT 'good_to_know', id, 0 FROM good_to_know");
    for (const k of RECORD_KINDS) d.runSync(`INSERT OR REPLACE INTO sync_outbox (kind, row_id, gone) SELECT '${k}', id, 0 FROM ${k}`);
  });
  emit();
  // The website starts empty: wait for the first sync, so the next screen already shows everything.
  if (IS_WEB) await syncNow();
  else void syncNow();
  return null;
}

/** Sign out: the tasks stay on this phone; it stops syncing. (The website forgets everything.) */
export async function signOut() {
  const refresh = await tokenStore.get(K_REFRESH);
  if (refresh) void post('/revoke', { token: refresh }).catch(() => {});
  await tokenStore.remove(K_ACCESS);
  await tokenStore.remove(K_REFRESH);
  await tokenStore.remove(K_EXPIRES);
  const d = getDb();
  d.withTransactionSync(() => {
    d.runSync('DELETE FROM sync_state');
    d.runSync('DELETE FROM sync_outbox');
  });
  // The website keeps nothing of yours after signing out (a shared computer): the browser's copy
  // goes; the server and the phone keep everything. Syncing is already off here, so the wipe is
  // never recorded as deletions for the server.
  if (IS_WEB) deleteEverything(todayKey());
  emit();
}

// ---------- the sync itself ----------

let running: Promise<void> | null = null;
let followUps = 0;

const waitingToSend = () => getDb().getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM sync_outbox')?.n ?? 0;

/** Send what changed, bring in what changed on the server. Safe to call often. */
export function syncNow(): Promise<void> {
  if (getState('on') !== '1' || !serverUrl()) return Promise.resolve();
  if (running) return running;
  let ok = false;
  running = runSync()
    .then((outcome) => {
      ok = outcome === 'ok';
      afterSync(outcome);
    })
    .finally(() => {
      running = null;
      emit();
      // Something changed here while this sync was under way: send it now, not in two minutes.
      if (syncAgain({ ok, waiting: waitingToSend(), followUps })) {
        followUps += 1;
        void syncNow();
      } else {
        followUps = 0;
      }
    });
  emit();
  return running;
}

type OutboxRow = { seq: number; kind: OutboxKind; row_id: string; gone: number };

/** Every outbox kind is a table of the same name (checked, since it goes into SQL). */
const KNOWN_TABLES = new Set<string>(['task', 'birthday', 'good_to_know', ...RECORD_KINDS]);
const tableOf = (k: OutboxKind): string => {
  if (!KNOWN_TABLES.has(k)) throw new Error(`unknown table ${k}`);
  return k;
};

type SyncOutcome = 'ok' | 'offline' | 'signed-out' | 'error';

async function runSync(): Promise<SyncOutcome> {
  const d = getDb();
  let changedHere = false;
  let outcome: SyncOutcome = 'ok';
  try {
    for (let round = 0; round < 50; round++) {
      const outbox = d.getAllSync<OutboxRow>('SELECT seq, kind, row_id, gone FROM sync_outbox ORDER BY seq LIMIT ?', BATCH);
      const now = nowIso();
      const changes = outbox.map((o) => {
        const row = o.gone ? null : d.getFirstSync<Record<string, unknown>>(`SELECT * FROM ${tableOf(o.kind)} WHERE id = ?`, o.row_id);
        return outgoingChange(o.kind, o.row_id, row, now);
      });
      const cursor = Number(getState('cursor') ?? 0);
      // The time zone and kind of device go along, so the server's "today" follows this phone.
      const r = await api('/sync', { cursor, changes, tz: deviceTimeZone(), platform: Platform.OS });
      const j = (await r.json()) as {
        rows: SyncRow[];
        birthdays?: BirthdaySyncRow[];
        notes?: NoteSyncRow[];
        records?: RecordSyncRow[];
        cursor: number;
        more: boolean;
      };
      const maxSeq = outbox.length ? outbox[outbox.length - 1].seq : 0;
      if (applyRows(j.rows, j.birthdays ?? [], j.notes ?? [], j.records ?? [], maxSeq, j.cursor)) changedHere = true;
      if (!j.more && outbox.length < BATCH) break;
    }
    // Everything has come in: links to a habit, rule or step that still is not here are cleared.
    if (clearDanglingLinks()) changedHere = true;
    // Projects that came in still in front from before the release go to the back burner,
    // as the one-time move did on every device (docs/11-burners.md). Sent up on the next sync.
    if (repeatBurnerMove() > 0) changedHere = true;
    // Two devices that both started this day: one of each habit line and repeating task stays.
    if (removeDoubleLines() > 0) changedHere = true;
    setState('last_sync', nowIso());
    setState('last_error', null);
  } catch (e) {
    if (e instanceof SignedOut) {
      outcome = 'signed-out';
      setState('last_error', 'Signed out by the server. Sign in again to keep syncing.');
    } else if (e instanceof Offline) {
      outcome = 'offline';
      setState('last_error', 'Not synced: no connection to the server. It tries again by itself.');
    } else {
      outcome = 'error';
      setState('last_error', 'Not synced: something went wrong. It tries again by itself.');
      console.warn('sync failed', e);
    }
  }
  if (changedHere) {
    // A task for a passed day (added while the phone was away) follows the midnight rule.
    carryOver(todayKey());
    notifyChanged();
  }
  return outcome;
}

// ---------- trying again ----------

let retryAttempt = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * After a sync that could not reach the server (often: it is still waking up), try again after
 * 5, 15 and 45 seconds; after that the normal two-minute loop takes over. A good sync resets this.
 */
function afterSync(outcome: SyncOutcome) {
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  if (outcome !== 'offline' && outcome !== 'error') {
    retryAttempt = 0;
    return;
  }
  const wait = retryDelay(retryAttempt);
  if (wait === null) {
    retryAttempt = 0;
    return;
  }
  retryAttempt += 1;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void syncNow();
  }, wait);
}

/** Write birthday or note rows from the server (phone columns only). */
function applySimple<R extends { id: string; updated_at: string; deleted_at: string | null; source: string }>(
  table: 'birthday' | 'good_to_know',
  columns: readonly string[],
  rows: R[],
  pending: Set<string>,
): boolean {
  const d = getDb();
  const actions = planApplySimple(rows, {
    updatedAt: (id) => d.getFirstSync<{ updated_at: string }>(`SELECT updated_at FROM ${table} WHERE id = ?`, id)?.updated_at,
    pending,
  });
  const cols = columns.join(', ');
  const marks = columns.map(() => '?').join(', ');
  const sets = columns.filter((c) => c !== 'id').map((c) => `${c} = ?`).join(', ');
  for (const a of actions) {
    if (a.kind === 'delete') {
      d.runSync(`DELETE FROM ${table} WHERE id = ?`, a.id);
      continue;
    }
    const v = (c: string) => (a.row as unknown as Record<string, string | number | null>)[c] ?? null;
    if (a.kind === 'insert') d.runSync(`INSERT INTO ${table} (${cols}) VALUES (${marks})`, ...columns.map(v));
    else d.runSync(`UPDATE ${table} SET ${sets} WHERE id = ?`, ...columns.filter((c) => c !== 'id').map(v), a.row.id);
  }
  return actions.length > 0;
}

/** The columns this phone's table has (a newer phone may send more; those are left out). */
const columnCache = new Map<string, string[]>();
function columnsOf(table: string): string[] {
  let c = columnCache.get(table);
  if (!c) {
    c = getDb().getAllSync<{ name: string }>(`PRAGMA table_info(${table})`).map((r) => r.name);
    columnCache.set(table, c);
  }
  return c;
}

/** Write record rows of one table from the server (last write wins, like birthdays). */
function applyRecords(table: string, rows: RecordSyncRow[], pending: Set<string>): boolean {
  const d = getDb();
  const actions = planApplySimple(sortRecords(rows), {
    updatedAt: (id) => d.getFirstSync<{ updated_at: string }>(`SELECT updated_at FROM ${table} WHERE id = ?`, id)?.updated_at,
    pending,
  });
  const have = columnsOf(table);
  for (const a of actions) {
    if (a.kind === 'delete') {
      d.runSync(`DELETE FROM ${table} WHERE id = ?`, a.id);
      continue;
    }
    const row = a.row as Record<string, unknown>;
    const cols = have.filter((c) => c in row);
    const v = (c: string) => {
      const x = row[c];
      return typeof x === 'boolean' ? (x ? 1 : 0) : ((x ?? null) as string | number | null);
    };
    const sets = cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ');
    try {
      d.runSync(
        `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})
         ON CONFLICT(id) DO UPDATE SET ${sets}`,
        ...cols.map(v),
      );
    } catch (e) {
      // e.g. the same birthday box closed on two phones under two ids: keep this phone's row
      // rather than stop the whole sync.
      console.warn(`sync: skipped a ${table} row`, e);
    }
  }
  return actions.length > 0;
}

/**
 * After a full sync: a task pointing to a habit, repeat rule or project step this phone still
 * does not have loses that link (the old rule, now applied once everything has arrived).
 */
function clearDanglingLinks(): boolean {
  const d = getDb();
  let n = 0;
  d.withTransactionSync(() => {
    setState('applying', '1');
    n += d.runSync('UPDATE task SET habit_id = NULL WHERE habit_id IS NOT NULL AND habit_id NOT IN (SELECT id FROM habit)').changes;
    n += d.runSync('UPDATE task SET repeat_rule_id = NULL WHERE repeat_rule_id IS NOT NULL AND repeat_rule_id NOT IN (SELECT id FROM repeat_rule)').changes;
    n += d.runSync('UPDATE task SET project_step_id = NULL WHERE project_step_id IS NOT NULL AND project_step_id NOT IN (SELECT id FROM project_step)').changes;
    setState('applying', null);
  });
  return n > 0;
}

/** Apply server rows in one transaction, with the triggers off. Returns whether anything changed. */
function applyRows(
  rows: SyncRow[],
  birthdays: BirthdaySyncRow[],
  notes: NoteSyncRow[],
  records: RecordSyncRow[],
  sentUpTo: number,
  cursor: number,
): boolean {
  const d = getDb();
  let changed = false;
  // A row may arrive before the row it points to (a later page): foreign keys are checked off
  // while applying, and links still missing at the end are cleared (clearDanglingLinks).
  d.execSync('PRAGMA foreign_keys = OFF');
  try {
    changed = applyInTransaction(rows, birthdays, notes, records, sentUpTo, cursor);
  } finally {
    d.execSync('PRAGMA foreign_keys = ON');
  }
  return changed;
}

function applyInTransaction(
  rows: SyncRow[],
  birthdays: BirthdaySyncRow[],
  notes: NoteSyncRow[],
  records: RecordSyncRow[],
  sentUpTo: number,
  cursor: number,
): boolean {
  const d = getDb();
  let changed = false;
  d.withTransactionSync(() => {
    d.runSync('DELETE FROM sync_outbox WHERE seq <= ?', sentUpTo);
    setState('applying', '1');
    const ids = (sql: string) => new Set(d.getAllSync<{ id: string }>(sql).map((r) => r.id));
    const waiting = (kind: OutboxKind) =>
      new Set(d.getAllSync<{ row_id: string }>('SELECT row_id FROM sync_outbox WHERE kind = ?', kind).map((r) => r.row_id));
    // Resolutions, habits, projects… first, so tasks find what they point to.
    for (const kind of RECORD_KINDS) {
      const mine = records.filter((r) => r.table === kind);
      if (mine.length && applyRecords(kind, mine, waiting(kind))) changed = true;
    }
    const pending = waiting('task');
    const actions = planApply(rows, {
      keepLinks: true,
      updatedAt: (id) => d.getFirstSync<{ updated_at: string }>('SELECT updated_at FROM task WHERE id = ?', id)?.updated_at,
      pending,
      habitIds: ids('SELECT id FROM habit'),
      ruleIds: ids('SELECT id FROM repeat_rule'),
      stepIds: ids('SELECT id FROM project_step'),
    });
    const cols = SYNC_COLUMNS.join(', ');
    const marks = SYNC_COLUMNS.map(() => '?').join(', ');
    const sets = SYNC_COLUMNS.filter((c) => c !== 'id').map((c) => `${c} = ?`).join(', ');
    for (const a of actions) {
      const v = (c: (typeof SYNC_COLUMNS)[number]) => a.row[c] as string | number | null;
      if (a.kind === 'insert') d.runSync(`INSERT INTO task (${cols}) VALUES (${marks})`, ...SYNC_COLUMNS.map(v));
      else d.runSync(`UPDATE task SET ${sets} WHERE id = ?`, ...SYNC_COLUMNS.filter((c) => c !== 'id').map(v), a.row.id);
      changed = true;
    }
    if (applySimple('birthday', BIRTHDAY_SYNC_COLUMNS, birthdays, waiting('birthday'))) changed = true;
    if (applySimple('good_to_know', NOTE_SYNC_COLUMNS, notes, waiting('good_to_know'))) changed = true;
    setState('applying', null);
    setState('cursor', String(cursor));
  });
  return changed;
}

// ---------- when to sync ----------

let timer: ReturnType<typeof setTimeout> | null = null;

/** After a change on the phone: sync a few seconds later (changes in a row go together). */
export function syncSoon() {
  if (getState('on') !== '1') return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    if (waitingToSend() > 0) void syncNow();
  }, 3000);
}

/** Send what is waiting now (the app is leaving the screen: the 3-second timer may never fire). */
function pushNow() {
  if (getState('on') !== '1') return;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (waitingToSend() > 0) void syncNow();
}

// A new day pulls first, so the midnight rule sees the other devices' moves (data/index.ts).
setPullBeforeNewDay({ signedIn: () => getState('on') === '1' && !!serverUrl(), pull: () => syncNow() });

/**
 * Root layout: sync on start, when the app comes back, every two minutes while open, and after
 * changes; push at once when the app leaves the screen. The website also syncs when its window
 * gets the focus again.
 */
export function useSync() {
  useEffect(() => {
    WebBrowser.maybeCompleteAuthSession();
    wakeServer();
    void syncNow();
    const off = onDataChanged(syncSoon);
    let last: string = AppState.currentState ?? 'unknown';
    const sub = AppState.addEventListener('change', (s) => {
      const what = syncForAppState(last, s);
      last = s;
      if (what === 'push') pushNow();
      if (what === 'sync') {
        wakeServer();
        void syncNow();
      }
    });
    const every = setInterval(() => {
      if (AppState.currentState === 'active') void syncNow();
    }, 120_000);
    // Website: back to the window (another window was in front, the tab stayed visible).
    const onFocus = () => void syncNow();
    const onHide = () => pushNow();
    if (IS_WEB) {
      window.addEventListener('focus', onFocus);
      window.addEventListener('pagehide', onHide);
    }
    return () => {
      sub.remove();
      off();
      clearInterval(every);
      if (IS_WEB) {
        window.removeEventListener('focus', onFocus);
        window.removeEventListener('pagehide', onHide);
      }
    };
  }, []);
}
