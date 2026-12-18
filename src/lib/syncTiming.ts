// When to sync and how long to wait: pure rules, so they are easy to test.
// The server sleeps after a quiet while (Render free plan) and takes 30–60 seconds to wake up.

/** After a failed sync (no connection, server waking up): try again after 5 s, 15 s, 45 s; then the normal 2-minute loop. */
export const RETRY_DELAYS_MS = [5_000, 15_000, 45_000] as const;

/** The wait before retry number `attempt` (0 = first retry), or null when the quick retries are used up. */
export function retryDelay(attempt: number): number | null {
  return attempt >= 0 && attempt < RETRY_DELAYS_MS.length ? RETRY_DELAYS_MS[attempt] : null;
}

/** The server goes to sleep after about 15 quiet minutes; after 10 we assume it may be asleep. */
export const AWAKE_FOR_MS = 10 * 60_000;
/** A request to a server that may be waking up gets this long… */
export const WAKE_TIMEOUT_MS = 90_000;
/** …and one to a server that answered a moment ago this long. */
export const NORMAL_TIMEOUT_MS = 30_000;

/** How long to wait for an answer, given when the server last answered (ms since 1970, or null). */
export function requestTimeoutMs(lastAnswerAt: number | null, now: number): number {
  return lastAnswerAt !== null && now - lastAnswerAt < AWAKE_FOR_MS ? NORMAL_TIMEOUT_MS : WAKE_TIMEOUT_MS;
}

/** At most this many syncs directly after each other (a safety stop; normally one is enough). */
export const MAX_FOLLOW_UPS = 3;

/**
 * Sync again at once? Yes when the last one went well but something changed here while it was
 * under way: that change is still waiting, and the app may be about to close.
 */
export function syncAgain(input: { ok: boolean; waiting: number; followUps: number }): boolean {
  return input.ok && input.waiting > 0 && input.followUps < MAX_FOLLOW_UPS;
}

export type AppStateName = 'active' | 'background' | 'inactive' | 'unknown' | 'extension' | string;

/**
 * What a change of app state asks of sync:
 * - 'push': the app leaves the screen (inactive or background): send what changed now,
 *   before the phone suspends the app (do not wait for the 3-second timer).
 * - 'sync': the app comes back: wake the server and bring everything in.
 * - null: nothing.
 */
export function syncForAppState(prev: AppStateName, next: AppStateName): 'push' | 'sync' | null {
  if (next === 'active') return prev === 'active' ? null : 'sync';
  if ((next === 'background' || next === 'inactive') && prev === 'active') return 'push';
  return null;
}

/** How long a new day waits for the pull from the server before the midnight rule runs anyway. */
export const NEW_DAY_PULL_WAIT_MS = 4_000;

/**
 * Before the midnight rule (carry-over to Next, the new day's lines):
 * - 'done': already ran for this day;
 * - 'run': not signed in, run it now;
 * - 'pull-first': signed in, bring in the other devices' changes first (a task moved on the
 *   website must not be carried over here with a newer time, which would win over the move);
 * - 'waiting': that pull is already under way.
 */
export function newDayStep(input: {
  lastMidnightDay: string | null;
  today: string;
  signedIn: boolean;
  pullingFor: string | null;
}): 'done' | 'run' | 'pull-first' | 'waiting' {
  if (input.lastMidnightDay === input.today) return 'done';
  if (!input.signedIn) return 'run';
  return input.pullingFor === input.today ? 'waiting' : 'pull-first';
}

/** Resolves with the promise's outcome, or with 'timeout' after `ms` (the promise keeps running). Never rejects. */
export function settleWithin<T>(p: Promise<T>, ms: number): Promise<'ok' | 'failed' | 'timeout'> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve('timeout'), ms);
    p.then(
      () => {
        clearTimeout(t);
        resolve('ok');
      },
      () => {
        clearTimeout(t);
        resolve('failed');
      },
    );
  });
}
