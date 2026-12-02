import * as Notifications from 'expo-notifications';
import { supabase } from '@/services/supabase';
import type { NotificationKind, NotificationPreferences } from '@/types/notification';

// All local-notification plumbing lives here: permission, the recurring
// weekly-check-in reminder, immediate alerts (the "alarm" for a bad weekly
// score), quiet hours, and persistence of preferences + a log of what was
// sent.

const WEEKLY_REMINDER_ID = 'weekly-checkin-reminder';
const DAILY_REMINDER_ID = 'daily-checkin-reminder';

// Show alerts even while the app is foregrounded.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function requestNotificationPermission(): Promise<boolean> {
  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

// ── Quiet hours ─────────────────────────────────────────────────

// "22:00"–"06:00" style windows, evaluated against the current time.
// Handles windows that cross midnight.
export function isWithinQuietHours(
  prefs: Pick<NotificationPreferences, 'quietStart' | 'quietEnd'>,
  now: Date = new Date(),
): boolean {
  if (!prefs.quietStart || !prefs.quietEnd) return false;
  const toMinutes = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + (m || 0);
  };
  const start = toMinutes(prefs.quietStart);
  const end = toMinutes(prefs.quietEnd);
  const cur = now.getHours() * 60 + now.getMinutes();
  return start <= end ? cur >= start && cur < end : cur >= start || cur < end;
}

// ── Weekly reminder ─────────────────────────────────────────────

// Recurring reminder every Sunday 7 PM local time (expo weekday: 1 = Sunday).
export async function scheduleWeeklyCheckinReminder(): Promise<void> {
  const granted = await requestNotificationPermission();
  if (!granted) return;

  await cancelWeeklyCheckinReminder();
  await Notifications.scheduleNotificationAsync({
    identifier: WEEKLY_REMINDER_ID,
    content: {
      title: 'Weekly check-in',
      body: 'Ten quick questions about how you have been feeling. It takes a few minutes.',
      data: { route: '/weekly-checkin' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      weekday: 1,
      hour: 19,
      minute: 0,
    },
  });
}

export async function cancelWeeklyCheckinReminder(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(WEEKLY_REMINDER_ID);
}

// ── Daily reminder ──────────────────────────────────────────────

// Every day at 8 PM local time: a gentle nudge to log the day.
export async function scheduleDailyReminder(): Promise<void> {
  const granted = await requestNotificationPermission();
  if (!granted) return;

  await cancelDailyReminder();
  await Notifications.scheduleNotificationAsync({
    identifier: DAILY_REMINDER_ID,
    content: {
      title: 'How was today?',
      body: 'Take a minute to check in - bet-free or not, logging it honestly counts.',
      data: { route: '/(tabs)/home' },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 20, minute: 0 },
  });
}

export async function cancelDailyReminder(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(DAILY_REMINDER_ID);
}

// ── Immediate alert ─────────────────────────────────────────────

// The "alarm": fire a local notification right now (e.g. a high weekly score).
// Respects quiet hours; returns whether it was actually shown.
export async function sendImmediateAlert(
  title: string,
  body: string,
  prefs?: Pick<NotificationPreferences, 'quietStart' | 'quietEnd'>,
): Promise<boolean> {
  if (prefs && isWithinQuietHours(prefs)) return false;
  const granted = await requestNotificationPermission();
  if (!granted) return false;
  await Notifications.scheduleNotificationAsync({
    content: { title, body },
    trigger: null,
  });
  return true;
}

// ── Persistence ─────────────────────────────────────────────────

export async function logNotification(
  userId: string,
  kind: NotificationKind,
  title: string,
  body: string,
): Promise<void> {
  const { error } = await supabase.from('notification_logs').insert({
    user_id: userId,
    kind,
    title,
    body,
  });
  if (error) throw error;
}

export async function getNotificationPreferences(): Promise<NotificationPreferences | null> {
  const { data, error } = await supabase
    .from('notification_preferences')
    .select('*')
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    mathEngine: data.math_engine,
    checklist: data.checklist,
    weeklyCheckin: data.weekly_checkin,
    quietStart: data.quiet_start ?? undefined,
    quietEnd: data.quiet_end ?? undefined,
  };
}

export async function saveNotificationPreferences(
  userId: string,
  prefs: NotificationPreferences,
): Promise<void> {
  const { error } = await supabase.from('notification_preferences').upsert({
    user_id: userId,
    math_engine: prefs.mathEngine,
    checklist: prefs.checklist,
    weekly_checkin: prefs.weeklyCheckin,
    quiet_start: prefs.quietStart ?? null,
    quiet_end: prefs.quietEnd ?? null,
  });
  if (error) throw error;

  // Keep the OS-level schedules consistent with the saved preferences.
  // `checklist` is the daily check-in reminder.
  if (prefs.weeklyCheckin) await scheduleWeeklyCheckinReminder();
  else await cancelWeeklyCheckinReminder();
  if (prefs.checklist) await scheduleDailyReminder();
  else await cancelDailyReminder();
}
