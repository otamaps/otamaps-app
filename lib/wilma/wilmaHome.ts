import AsyncStorage from "@react-native-async-storage/async-storage";
import type { LunchMatch, LunchShiftRow } from "@/lib/lunchShiftCore";
import { matchLunchShift } from "@/lib/lunchShiftCore";
import { getAllLunchShifts } from "@/lib/lunchShiftService";
import { markISO } from "@/lib/wilma/attendance";
import { type AgendaLesson, colourLessons, palkkiByCode, type ViewMode } from "@/lib/wilma/dayAgendaCore";
import {
  type Exam,
  fetchMessages,
  fetchSchedule,
  fetchSelectedCourses,
  type ScheduleData,
  type ScheduleLesson,
  type WilmaFetchOptions,
} from "@/lib/wilma/graphqlClient";
import { lessonLabel } from "@/lib/wilma/lessonLabels";
import { formatLocalISO, isoWeekdayOf } from "@/lib/wilma/scheduleDates";

/** One school day of the week strip, ready for the list. */
export type SchoolDay = {
  /** `YYYY-MM-DD`. */
  iso: string;
  date: Date;
  /** Wilma's own lessons, for the Lock Screen card, widgets and sharing. */
  lessons: ScheduleLesson[];
  /** The same lessons as the list shows them. */
  agenda: AgendaLesson[];
  exams: Exam[];
  lunch: LunchMatch | null;
};

export type SchoolWeek = {
  monday: Date;
  days: SchoolDay[];
  /** Every lesson the fetches returned, for the shared weekly timetable. */
  allLessons: ScheduleLesson[];
};

/**
 * Wilma answers a schedule query a month at a time, so a week that runs over
 * the turn of a month needs both. Lessons and exams are de-duplicated by id,
 * as the two months overlap at the edges.
 */
async function fetchMonths(dates: Date[], options: WilmaFetchOptions): Promise<ScheduleData> {
  const months = [...new Set(dates.map((d) => `1.${d.getMonth() + 1}.${d.getFullYear()}`))];
  const results = await Promise.all(months.map((month) => fetchSchedule(month, options)));
  const lessons = new Map<number, ScheduleLesson>();
  const exams = new Map<number, Exam>();
  for (const result of results) {
    for (const lesson of result.schedule) lessons.set(lesson.reservationId, lesson);
    for (const exam of result.exams) exams.set(exam.examId, exam);
  }
  return { schedule: [...lessons.values()], exams: [...exams.values()] };
}

export function toAgendaLesson(lesson: ScheduleLesson): AgendaLesson {
  const group = lesson.groups[0];
  const { code, title } = lessonLabel(group?.shortCaption, group?.fullCaption, lesson.class);
  return {
    start: lesson.start,
    end: lesson.end,
    title,
    code,
    room: group?.rooms[0]?.longCaption ?? "",
    teacher: group?.teachers.map((t) => t.longCaption).filter(Boolean).join(", ") ?? "",
  };
}

/**
 * The lunch shift table, shared by the week fetches of one load. A first load
 * fetches several weeks at once and the strip and grid fetch more as they
 * scroll; each asked Supabase for the whole table again. It changes once a
 * period, so a few minutes is plenty, and a pull to refresh reads it afresh.
 * A failure is not kept, so the next week tries again.
 */
const LUNCH_SHIFTS_TTL_MS = 5 * 60_000;
let lunchShiftsCache: { at: number; rows: Promise<LunchShiftRow[]> } | null = null;

export function cachedLunchShifts(forceRefresh?: boolean): Promise<LunchShiftRow[]> {
  const now = Date.now();
  if (!forceRefresh && lunchShiftsCache && now - lunchShiftsCache.at < LUNCH_SHIFTS_TTL_MS) {
    return lunchShiftsCache.rows;
  }
  const rows = getAllLunchShifts();
  const entry = { at: now, rows };
  lunchShiftsCache = entry;
  rows.catch(() => {
    if (lunchShiftsCache === entry) lunchShiftsCache = null;
  });
  return rows;
}

/**
 * Each of the student's own courses' palkki, which colours the lessons. Asked
 * for apart from the week: it is a slow page of its own in Wilma, and waiting
 * for it held back lessons that had arrived 20 seconds earlier.
 */
export async function fetchPalkit(options: WilmaFetchOptions = {}): Promise<Map<string, number>> {
  return palkkiByCode(await fetchSelectedCourses(options));
}

/**
 * The week with its lessons coloured by palkki. Days that do not change keep
 * their identity, and so does the week, as the grid's columns are memoised on
 * them. `null` is for palkit that have not arrived: the lessons stay plain.
 */
export function colourWeek(week: SchoolWeek, palkit: Map<string, number> | null): SchoolWeek {
  if (!palkit) return week;
  const days = week.days.map((day): SchoolDay => {
    const agenda = colourLessons(day.agenda, palkit);
    return agenda === day.agenda ? day : { ...day, agenda };
  });
  return days.some((day, index) => day !== week.days[index]) ? { ...week, days } : week;
}

/**
 * Monday to Sunday of the week starting `monday`: each day's lessons, exams
 * and the user's own lunch shift. Lunch shifts are best effort — the list
 * still shows without them — while a failed schedule fetch is an error. The
 * lessons have no palkki yet: see `fetchPalkit` and `colourWeek`.
 */
export async function fetchSchoolWeek(
  monday: Date,
  options: WilmaFetchOptions = {},
): Promise<SchoolWeek> {
  // All seven days: the timetable shows weekends too, as empty days rather
  // than as days still loading.
  const dates = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return date;
  });
  const isos = dates.map(formatLocalISO);
  const [data, shiftRows] = await Promise.all([
    fetchMonths([dates[0], dates[6]], options),
    cachedLunchShifts(options.forceRefresh).catch((): LunchShiftRow[] => []),
  ]);

  const days = isos.map((iso, index): SchoolDay => {
    const date = dates[index];
    const weekday = isoWeekdayOf(date);
    const lessons = data.schedule
      .filter((l) => l.day === weekday && l.dateArray.includes(iso))
      .sort((a, b) => a.start.localeCompare(b.start));
    const agenda = lessons.map(toAgendaLesson);
    const codes = agenda.map((l) => l.code).filter(Boolean);
    return {
      iso,
      date,
      lessons,
      agenda,
      exams: data.exams.filter((e) => markISO(e.date) === iso),
      lunch: matchLunchShift(codes, shiftRows.filter((row) => row.weekday === weekday)),
    };
  });
  return { monday, days, allLessons: data.schedule };
}

/**
 * Unread messages, for the badge on the bar's envelope. `null` when the inbox
 * could not be read: a badge is never worth an error over the timetable.
 */
export async function fetchUnreadMessageCount(
  options: WilmaFetchOptions = {},
): Promise<number | null> {
  try {
    const messages = await fetchMessages("INBOX", options);
    return messages.filter((message) => message.isUnread).length;
  } catch {
    return null;
  }
}

const TIMETABLE_VIEW_KEY = "wilmaTimetableView";

/** The day, three-day or week view last chosen, so the tab reopens on it. */
export async function loadTimetableView(): Promise<ViewMode | null> {
  try {
    const value = await AsyncStorage.getItem(TIMETABLE_VIEW_KEY);
    return value === "day" || value === "three" || value === "week" ? value : null;
  } catch {
    return null;
  }
}

export function saveTimetableView(mode: ViewMode): void {
  void AsyncStorage.setItem(TIMETABLE_VIEW_KEY, mode).catch(() => undefined);
}
