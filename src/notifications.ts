// Local notifications for the reminders (morning, evening check, weekly review), with
// expo-notifications (local scheduling works in Expo Go). The plan itself is pure and
// tested in src/lib/reminders.ts; this file only hands it to the phone.
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { menu, useDataVersion } from '@/data';
import { todayKey } from '@/lib/dates';
import { planNotifications } from '@/lib/reminders';

let configured = false;

/** Show a reminder as a banner even when the app is open. */
export function configureNotifications() {
  if (configured) return;
  configured = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: false,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  } catch {
    // Not available on this platform: reminders simply do not show.
  }
}

export async function hasPermission(): Promise<boolean> {
  try {
    const p = await Notifications.getPermissionsAsync();
    return p.granted;
  } catch {
    return false;
  }
}

/** Ask the phone once (iOS shows its own question only the first time). */
export async function requestPermission(): Promise<boolean> {
  if (await hasPermission()) return true;
  try {
    const p = await Notifications.requestPermissionsAsync();
    menu.notificationsAsked.set();
    return p.granted;
  } catch {
    return false;
  }
}

let lastSignature: string | null = null;
let running: Promise<void> | null = null;

/**
 * Replace the scheduled reminders with the current plan for the next seven days. Called on
 * start, when the app comes back, and after changes (the evening check of a day with nothing
 * open is left out, so it follows the card).
 */
export async function rescheduleReminders(): Promise<void> {
  if (running) await running;
  running = (async () => {
    try {
      if (!(await hasPermission())) return;
      const today = todayKey();
      const plan = planNotifications(new Date(), menu.getReminders(), menu.getReview(), {
        openToday: menu.openLinesOn(today),
        reviewedWeeks: menu.reviewedWeeks(),
      });
      const signature = plan.map((p) => `${p.id}@${p.at.getTime()}`).join('|');
      if (signature === lastSignature) return;
      await Notifications.cancelAllScheduledNotificationsAsync();
      for (const p of plan) {
        await Notifications.scheduleNotificationAsync({
          identifier: p.id,
          content: { title: p.title, body: p.body },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.at },
        });
      }
      lastSignature = signature;
    } catch {
      // Scheduling failed (e.g. no permission): nothing to send.
    }
  })();
  await running;
  running = null;
}

/** Cancel every scheduled reminder (Delete everything…, or all switches off). */
export async function cancelReminders(): Promise<void> {
  lastSignature = null;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // nothing scheduled
  }
}

/** Keeps the scheduled reminders in step with the settings and today's card. */
export function useReminderScheduler() {
  const version = useDataVersion();
  useEffect(() => {
    configureNotifications();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') rescheduleReminders();
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      rescheduleReminders();
    }, 1500);
    return () => clearTimeout(t);
  }, [version]);
}
