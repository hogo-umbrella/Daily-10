// Local notifications for the reminders (morning, evening check, weekly review), with
// expo-notifications (local scheduling works in Expo Go). The plan itself is pure and
// tested in src/lib/reminders.ts; this file only hands it to the phone.
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { AppState, Linking } from 'react-native';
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

export type PermissionStatus = 'granted' | 'denied' | 'undetermined';

/** Whether the phone lets Okido send notifications, was asked and said no, or was never asked. */
export async function permissionStatus(): Promise<PermissionStatus> {
  try {
    const p = await Notifications.getPermissionsAsync();
    if (p.granted) return 'granted';
    return p.canAskAgain ? 'undetermined' : 'denied';
  } catch {
    return 'denied';
  }
}

/** Opens Okido's page in the iPhone Settings app (Notifications is on that page). */
export function openPhoneSettings() {
  Linking.openSettings().catch(() => {});
}

/** True when at least one reminder (morning, evening check or weekly review) is switched on. */
export function wantsReminders(): boolean {
  return menu.getReminders().some((r) => r.enabled) || menu.getReview().remind_me;
}

/**
 * Reminders are switched on but the phone was never asked (for example after "I already have
 * an account" on the first page, which skips the reminders question): ask now, once.
 */
export async function askIfRemindersWanted(): Promise<void> {
  if (!wantsReminders()) return;
  if ((await permissionStatus()) !== 'undetermined') return;
  if (await requestPermission()) await rescheduleReminders();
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
 * Replace the scheduled reminders with the current plan for the next fourteen days (iOS keeps at most 64). Called on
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
        days: 14,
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
    askIfRemindersWanted();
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
