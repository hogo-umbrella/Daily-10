// Entry point of the data layer: start-up, the midnight rule on open / foreground,
// and a tiny change signal so screens re-read after a write.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { todayKey } from '@/lib/dates';
import { getDb } from './db';
import { firstDay, runMidnight } from './repo';
import { ensureSettings } from './menuRepo';
import { recordAppOpen } from './okidoRepo';

let started = false;

/**
 * Open the database and run the midnight rule. Safe to call twice.
 * No sample data: the app starts empty (owner change, 5 Dec 2026). The development seeds in
 * ./dev and ./seed are only used by the /dev route, never automatically.
 */
export function startData() {
  if (started) return;
  getDb();
  const today = todayKey();
  firstDay(today);
  ensureSettings();
  runMidnight(today);
  // Okido (items 2 and 4) needs to know when the app was opened before this time.
  recordAppOpen();
  let last = AppState.currentState;
  AppState.addEventListener('change', (s) => {
    // Only a real return from the background counts (not the Control Centre's 'inactive').
    if (s === 'active' && last === 'background') {
      recordAppOpen();
      notifyChanged();
    }
    last = s;
  });
  started = true;
}

// ---------- change signal ----------

let version = 0;
const listeners = new Set<() => void>();

export function notifyChanged() {
  version += 1;
  listeners.forEach((l) => l());
}

/** Listen to every write (used by sync). Returns a function that stops listening. */
export function onDataChanged(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** A number that goes up after every write; use it as a dependency to re-read. */
export function useDataVersion(): number {
  return useSyncExternalStore(subscribe, () => version);
}

/**
 * Today's date key. Runs the midnight rule when the app comes back to the foreground and
 * when the clock passes midnight while the app is open.
 */
export function useTodayKey(): string {
  const [today, setToday] = useState(todayKey);
  useEffect(() => {
    const check = () => {
      const now = todayKey();
      runMidnight(now);
      setToday((prev) => {
        if (prev !== now) notifyChanged();
        return now;
      });
    };
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') check();
    });
    const timer = setInterval(check, 30_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, []);
  return today;
}

export * as repo from './repo';
export * as menu from './menuRepo';
export * as review from './reviewRepo';
export * as progress from './progressRepo';
