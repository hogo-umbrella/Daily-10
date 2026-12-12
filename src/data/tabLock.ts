// Website: the browser lets one tab at a time use the database (its file is locked while open).
// A second tab of okidooo.be therefore waits for the first one instead of staying blank.

const LOCK = 'okido-database';

type Locks = {
  request: (
    name: string,
    options: { ifAvailable?: boolean },
    callback: (lock: unknown) => Promise<void> | void,
  ) => Promise<unknown>;
};

/**
 * Resolves once this tab may use the database, and keeps that right until the tab closes.
 * Calls `onWaiting` first when another tab has it; this tab then carries on by itself as soon as
 * that tab is closed. Browsers without tab locks go straight on.
 */
export function holdDatabase(onWaiting: () => void): Promise<void> {
  const locks = (globalThis.navigator as { locks?: Locks } | undefined)?.locks;
  if (!locks) return Promise.resolve();
  const forever = () => new Promise<void>(() => {});
  return new Promise<void>((resolve) => {
    void locks.request(LOCK, { ifAvailable: true }, (lock) => {
      if (lock) {
        resolve();
        return forever();
      }
      onWaiting();
      void locks.request(LOCK, {}, () => {
        resolve();
        return forever();
      });
    });
  });
}
