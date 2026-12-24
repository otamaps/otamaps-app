import type { ScheduleLesson } from "@/lib/wilma/graphqlClient";
import {
  formatLocalISO,
  getMondayOfWeek,
} from "@/lib/wilma/scheduleDates";
import { supabase } from "./supabase";
import { getUserPreferences } from "./userPreferences";
import { isMissingScheduleSharingSchema } from "./scheduleSharingSchema";
import {
  buildSharedWeek,
  cleanSharedText,
  pickStaleDayLessons,
  type SharedScheduleLesson,
} from "./sharedScheduleCore";

export { buildSharedWeek, type SharedScheduleLesson } from "./sharedScheduleCore";

/** How many past weekly snapshots to scan for a stale stand-in day. */
const STALE_WEEK_LOOKBACK = 8;

export type SharedWeeklySchedule = {
  user_id: string;
  week_start: string;
  lessons: SharedScheduleLesson[];
  updated_at: string;
};

export async function clearSharedWeeklySchedules(): Promise<void> {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!session) return;

  const { error } = await supabase
    .from("shared_weekly_schedules")
    .delete()
    .eq("user_id", session.user.id);
  if (error && !isMissingScheduleSharingSchema(error)) throw error;
}

export async function syncSharedWeeklySchedule(
  lessons: ScheduleLesson[],
  baseDate = new Date()
): Promise<SharedWeeklySchedule | null> {
  // Sharing is a cross-device consent. Never let a stale local preference
  // cache delete a snapshot that was enabled on another signed-in device.
  const preferences = await getUserPreferences({ forceRefresh: true });
  if (!preferences.schedule_sharing_enabled) {
    await clearSharedWeeklySchedules();
    return null;
  }

  const sharedWeek = buildSharedWeek(lessons, baseDate);
  const payload = {
    user_id: preferences.user_id,
    week_start: sharedWeek.weekStart,
    lessons: sharedWeek.lessons,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from("shared_weekly_schedules")
    .upsert(payload, { onConflict: "user_id,week_start" })
    .select("user_id,week_start,lessons,updated_at")
    .single<SharedWeeklySchedule>();
  if (error) throw error;
  return data;
}

function parseSharedLessons(value: unknown): SharedScheduleLesson[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((lesson) => {
    if (!lesson || typeof lesson !== "object") return [];
    const candidate = lesson as Record<string, unknown>;
    const date = cleanSharedText(candidate.date, 10);
    const start = cleanSharedText(candidate.start, 20);
    const end = cleanSharedText(candidate.end, 20);
    const subject = cleanSharedText(candidate.subject, 160);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !start || !end || !subject) {
      return [];
    }
    return [{
      id: cleanSharedText(candidate.id, 80) || `${date}:${start}:${subject}`,
      date,
      start,
      end,
      subject,
      // Snapshots written before codes were shared simply have none.
      code: cleanSharedText(candidate.code, 40),
      room: cleanSharedText(candidate.room, 80),
    }];
  });
}

/**
 * The friend's most recent shared lessons for the same weekday as `targetDay`,
 * taken from a week before the one `targetDay` falls in. Only for days their
 * current week does not cover at all — a shared week that simply has no
 * lessons on a day is a real free day, not missing data.
 */
export async function fetchFriendStaleDaySchedule(
  friendId: string,
  targetDay: Date
): Promise<{ weekStart: string; lessons: SharedScheduleLesson[] } | null> {
  const weekStart = formatLocalISO(getMondayOfWeek(0, targetDay));
  const { data, error } = await supabase
    .from("shared_weekly_schedules")
    .select("week_start,lessons")
    .eq("user_id", friendId)
    .lt("week_start", weekStart)
    .order("week_start", { ascending: false })
    .limit(STALE_WEEK_LOOKBACK);
  if (error && isMissingScheduleSharingSchema(error)) return null;
  if (error) throw error;

  return pickStaleDayLessons(
    (data ?? []).map((row) => ({
      week_start: String(row.week_start),
      lessons: parseSharedLessons(row.lessons),
    })),
    targetDay
  );
}

/**
 * Stand-ins for each weekday of a week the friend has not shared yet, from
 * their most recent shared weeks: `fetchFriendStaleDaySchedule` for a whole
 * week, in one query rather than five. Keyed by ISO weekday, 1–5.
 */
export async function fetchFriendStaleWeek(
  friendId: string,
  monday: Date
): Promise<Map<number, SharedScheduleLesson[]>> {
  const weekStart = formatLocalISO(getMondayOfWeek(0, monday));
  const { data, error } = await supabase
    .from("shared_weekly_schedules")
    .select("week_start,lessons")
    .eq("user_id", friendId)
    .lt("week_start", weekStart)
    .order("week_start", { ascending: false })
    .limit(STALE_WEEK_LOOKBACK);
  if (error && isMissingScheduleSharingSchema(error)) return new Map();
  if (error) throw error;

  const rows = (data ?? []).map((row) => ({
    week_start: String(row.week_start),
    lessons: parseSharedLessons(row.lessons),
  }));
  const days = new Map<number, SharedScheduleLesson[]>();
  for (let offset = 0; offset < 5; offset++) {
    const day = new Date(monday);
    day.setDate(monday.getDate() + offset);
    const picked = pickStaleDayLessons(rows, day);
    if (picked) days.set(offset + 1, picked.lessons);
  }
  return days;
}

/**
 * This week's shared lessons of every friend at once, for the map. Friends
 * who do not share, or have not shared this week yet, are simply absent: the
 * map must never stand someone in a room on the strength of an older week.
 */
export async function fetchFriendsWeekLessons(
  friendIds: string[],
  weekStart: string
): Promise<Map<string, SharedScheduleLesson[]>> {
  const { data, error } = await supabase
    .from("shared_weekly_schedules")
    .select("user_id,lessons")
    .in("user_id", friendIds)
    .eq("week_start", weekStart);
  if (error && isMissingScheduleSharingSchema(error)) return new Map();
  if (error) throw error;
  return new Map(
    (data ?? []).map((row) => [String(row.user_id), parseSharedLessons(row.lessons)])
  );
}

export async function fetchFriendSharedSchedule(
  friendId: string,
  baseDate = new Date()
): Promise<SharedWeeklySchedule | null> {
  const weekStart = formatLocalISO(getMondayOfWeek(0, baseDate));
  const { data, error } = await supabase
    .from("shared_weekly_schedules")
    .select("user_id,week_start,lessons,updated_at")
    .eq("user_id", friendId)
    .eq("week_start", weekStart)
    .maybeSingle<SharedWeeklySchedule>();
  if (error && isMissingScheduleSharingSchema(error)) return null;
  if (error) throw error;
  if (!data) return null;
  return { ...data, lessons: parseSharedLessons(data.lessons) };
}
