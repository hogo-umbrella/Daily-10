import {
  MAX_FOLLOW_UPS,
  syncAgain,
  AWAKE_FOR_MS,
  NORMAL_TIMEOUT_MS,
  newDayStep,
  requestTimeoutMs,
  retryDelay,
  settleWithin,
  syncForAppState,
  WAKE_TIMEOUT_MS,
} from '../syncTiming';

describe('retryDelay', () => {
  it('tries again after 5, 15 and 45 seconds, then leaves it to the 2-minute loop', () => {
    expect([0, 1, 2, 3, 4].map(retryDelay)).toEqual([5_000, 15_000, 45_000, null, null]);
    expect(retryDelay(-1)).toBeNull();
  });
});

describe('requestTimeoutMs', () => {
  const now = 1_000_000_000;
  it('waits long for a server that may be asleep', () => {
    expect(requestTimeoutMs(null, now)).toBe(WAKE_TIMEOUT_MS);
    expect(requestTimeoutMs(now - AWAKE_FOR_MS, now)).toBe(WAKE_TIMEOUT_MS);
    expect(WAKE_TIMEOUT_MS).toBeGreaterThanOrEqual(60_000);
  });
  it('waits less for one that answered a moment ago', () => {
    expect(requestTimeoutMs(now - 1_000, now)).toBe(NORMAL_TIMEOUT_MS);
  });
});

describe('syncForAppState', () => {
  it('pushes when the app leaves the screen', () => {
    expect(syncForAppState('active', 'background')).toBe('push');
    expect(syncForAppState('active', 'inactive')).toBe('push');
  });
  it('syncs when the app comes back', () => {
    expect(syncForAppState('background', 'active')).toBe('sync');
    expect(syncForAppState('inactive', 'active')).toBe('sync');
    expect(syncForAppState('unknown', 'active')).toBe('sync');
  });
  it('does nothing otherwise', () => {
    expect(syncForAppState('active', 'active')).toBeNull();
    expect(syncForAppState('inactive', 'background')).toBeNull();
    expect(syncForAppState('background', 'inactive')).toBeNull();
  });
});

describe('newDayStep', () => {
  const base = { today: '2026-12-13', pullingFor: null };
  it('does nothing when the day already ran', () => {
    expect(newDayStep({ ...base, lastMidnightDay: '2026-12-13', signedIn: true })).toBe('done');
    expect(newDayStep({ ...base, lastMidnightDay: '2026-12-13', signedIn: false })).toBe('done');
  });
  it('runs at once when not signed in (as before)', () => {
    expect(newDayStep({ ...base, lastMidnightDay: '2026-12-12', signedIn: false })).toBe('run');
    expect(newDayStep({ ...base, lastMidnightDay: null, signedIn: false })).toBe('run');
  });
  it('pulls first when signed in, once', () => {
    expect(newDayStep({ ...base, lastMidnightDay: '2026-12-12', signedIn: true })).toBe('pull-first');
    expect(newDayStep({ ...base, lastMidnightDay: '2026-12-12', signedIn: true, pullingFor: '2026-12-13' })).toBe('waiting');
    // A pull for an older day does not hold up a newer one.
    expect(newDayStep({ ...base, lastMidnightDay: '2026-12-11', signedIn: true, pullingFor: '2026-12-12' })).toBe('pull-first');
  });
});

describe('settleWithin', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  it('says ok when the pull finishes in time', async () => {
    const r = settleWithin(Promise.resolve(), 4_000);
    await expect(r).resolves.toBe('ok');
  });
  it('says failed (never throws) when the pull fails', async () => {
    await expect(settleWithin(Promise.reject(new Error('x')), 4_000)).resolves.toBe('failed');
  });
  it('gives up after the time limit, so the day goes on', async () => {
    const never = new Promise<void>(() => {});
    const r = settleWithin(never, 4_000);
    jest.advanceTimersByTime(3_999);
    let done = false;
    void r.then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    jest.advanceTimersByTime(1);
    await expect(r).resolves.toBe('timeout');
  });
});

describe('syncing again straight away', () => {
  it('only after a good sync with something waiting, and never endlessly', () => {
    expect(syncAgain({ ok: true, waiting: 1, followUps: 0 })).toBe(true);
    expect(syncAgain({ ok: true, waiting: 0, followUps: 0 })).toBe(false);
    expect(syncAgain({ ok: false, waiting: 1, followUps: 0 })).toBe(false);
    expect(syncAgain({ ok: true, waiting: 1, followUps: MAX_FOLLOW_UPS })).toBe(false);
  });
});
