import type { LunchShiftRow } from "@/lib/lunchShiftCore";
import { matchLunchShift } from "@/lib/lunchShiftCore";
import { getAllLunchShifts } from "@/lib/lunchShiftService";
import {
  fetchFriendSharedSchedule,
  fetchFriendStaleWeek,
  type SharedScheduleLesson,
} from "@/lib/sharedSchedule";
import { type AgendaLesson, palkkiAt, palkkiByTime } from "@/lib/wilma/dayAgendaCore";
import { formatLocalISO, isoWeekdayOf } from "@/lib/wilma/scheduleDates";
import { colourWeek, fetchPalkit, fetchSchoolWeek, type SchoolDay } from "@/lib/wilma/wilmaHome";

export type FriendWeek = {
  days: SchoolDay[];
  /**
   * The friend has not shared this week, so its days are their latest
   * shared week's lessons for the same weekdays, and may be out of date.
   */
  stale: boolean;
};

function toAgendaLesson(lesson: SharedScheduleLesson): AgendaLesson {
  return {
    start: lesson.start,
    end: lesson.end,
    // The course code, not the course's title: it is what a classmate
    // recognises and how the timetable board names a lesson. The subject
    // only stands in for a lesson without a code.
    title: lesson.code || lesson.subject,
    code: lesson.code,
    room: lesson.room,
    teacher: "",
  };
}

/**
 * A friend's week coloured by palkki, as one's own is. The friend's snapshot
 * does not say which palkki a lesson is in, but a palkki keeps the same
 * times for the whole school, so it is read off one's own week: a friend's
 * lesson starting when one of one's own does shares its palkki. A time one
 * has no lesson at stays the plain lesson colour.
 *
 * Apart from `fetchFriendWeek`, because one's own week comes from Wilma: with
 * Wilma slow or down, a friend's lessons waited half a minute for a colour.
 * Best effort, so it never fails: without the palkit the week comes back as
 * it was.
 */
export async function colourFriendWeek(week: FriendWeek, monday: Date): Promise<FriendWeek> {
  try {
    const [own, palkit] = await Promise.all([fetchSchoolWeek(monday), fetchPalkit()]);
    const times = palkkiByTime(colourWeek(own, palkit).days);
    return {
      ...week,
      days: week.days.map((day) => ({
        ...day,
        agenda: day.agenda.map((lesson) => ({ ...lesson, palkki: palkkiAt(times, day.iso, lesson.start) })),
      })),
    };
  } catch {
    return week;
  }
}

/**
 * Monday to Sunday of a friend's shared timetable, as the time grid draws
 * days: their shared lessons and the lunch shift those lessons give them. The
 * colours come after, from `colourFriendWeek`.
 *
 * Only what the friend chose to share is here, which the database enforces:
 * a friend who does not share gets nothing back, not an error. Their lunch
 * comes from their own course codes, so it is gated by the same consent.
 */
export async function fetchFriendWeek(friendId: string, monday: Date): Promise<FriendWeek> {
  const [schedule, shiftRows] = await Promise.all([
    fetchFriendSharedSchedule(friendId, monday),
    getAllLunchShifts().catch((): LunchShiftRow[] => []),
  ]);
  // A snapshot only lands once the friend opens their own timetable, so a
  // week they have not looked at yet would read as a week with no lessons.
  // A week they *have* shared with nothing on a day is a real free day.
  const standIns = schedule ? null : await fetchFriendStaleWeek(friendId, monday);

  const days = Array.from({ length: 7 }, (_, index): SchoolDay => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const iso = formatLocalISO(date);
    const weekday = isoWeekdayOf(date);
    const lessons = schedule
      ? schedule.lessons.filter((lesson) => lesson.date === iso)
      : standIns?.get(weekday) ?? [];
    const agenda = lessons
      .map(toAgendaLesson)
      .sort((a, b) => a.start.localeCompare(b.start));
    const codes = agenda.map((lesson) => lesson.code).filter(Boolean);
    return {
      iso,
      date,
      lessons: [],
      agenda,
      exams: [],
      lunch: codes.length
        ? matchLunchShift(codes, shiftRows.filter((row) => row.weekday === weekday))
        : null,
    };
  });
  return { days, stale: !schedule && !!standIns?.size };
}
