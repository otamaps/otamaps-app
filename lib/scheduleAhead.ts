import { reportHandledError } from "./sentry";
import { WEEKS_AHEAD, buildWeeksAhead } from "./sharedScheduleCore";
import { supabase } from "./supabase";
import { getScheduleAhead } from "./userPreferences";
import { fetchSchedule } from "./wilma/graphqlClient";
import { formatLocalISO, getMondayOfWeek } from "./wilma/scheduleDates";

/**
 * Shares the weeks after this one with friends, for a student who has said
 * yes to that. Does nothing for anyone else; the database refuses the rows
 * as well.
 */
export async function shareWeeksAhead(
  options: { forceRefresh?: boolean } = {},
  baseDate = new Date()
): Promise<void> {
  if ((await getScheduleAhead()) !== "yes") return;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return;

  // Wilma answers a calendar month at a time. Asked for by the month's own
  // date, as the timetable does, so the two share one cache entry.
  const first = getMondayOfWeek(1, baseDate);
  const last = getMondayOfWeek(WEEKS_AHEAD, baseDate);
  last.setDate(last.getDate() + 4);
  const months = [
    ...new Set([first, last].map((date) => `1.${date.getMonth() + 1}.${date.getFullYear()}`)),
  ];
  const loaded = await Promise.all(months.map((month) => fetchSchedule(month, options)));
  const { weeks, empty } = buildWeeksAhead(loaded.flatMap((month) => month.schedule), baseDate);

  if (weeks.length) {
    const { error } = await supabase.from("shared_weekly_schedules").upsert(
      weeks.map((week) => ({
        user_id: session.user.id,
        week_start: week.weekStart,
        lessons: week.lessons,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: "user_id,week_start" }
    );
    if (error) throw error;
  }
  if (empty.length) {
    const { error } = await supabase
      .from("shared_weekly_schedules")
      .delete()
      .eq("user_id", session.user.id)
      .in("week_start", empty)
      // Never this week's row, should the date turn over in between.
      .gt("week_start", formatLocalISO(getMondayOfWeek(0, baseDate)));
    if (error) throw error;
  }
}

/** For after a yes: the answer is saved by then, so a failure is only late. */
export function shareWeeksAheadSoon(): void {
  shareWeeksAhead().catch((error) =>
    reportHandledError(error, {
      area: "shared_schedule",
      operation: "share_weeks_ahead",
      level: "warning",
    })
  );
}
