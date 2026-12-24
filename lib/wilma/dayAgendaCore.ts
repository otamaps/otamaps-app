/**
 * The Wilma tab's day list, worked out from plain data so it can be tested in
 * Node: which rows a school day shows, which lesson is on now, and which day
 * the tab opens on. Pure — no React Native, no `@/` imports — as its test
 * build compiles this file on its own.
 */

/** One lesson as the list needs it. Times are `HH:MM`. */
export type AgendaLesson = {
  start: string;
  end: string;
  title: string;
  code: string;
  room: string;
  teacher: string;
  /**
   * The palkki (timetable slot) the course takes, from the student's course
   * selections, which the grid colours a lesson by. Absent for a lesson that
   * is not one of their selected courses, and for a friend's lessons.
   */
  palkki?: number | null;
};

export type AgendaRow =
  | (AgendaLesson & {
      kind: "lesson";
      /** The lunch window, when it falls inside this lesson's span. */
      lunch: { start: string; end: string } | null;
      /** An exam is set for this course on this day. */
      exam: boolean;
    })
  | { kind: "lunch"; start: string; end: string }
  | { kind: "free"; start: string; end: string; minutes: number };

/**
 * The shortest gap between lessons worth a row of its own. Matches
 * `FREE_SLOT_MIN_GAP_MINUTES` in `lunchShiftCore.ts`: the 15-minute breaks
 * between periods are not free periods.
 */
export const FREE_ROW_MIN_MINUTES = 20;

export function minutesOf(clock: string): number {
  const [hours, minutes] = clock.slice(0, 5).split(":").map(Number);
  return hours * 60 + minutes;
}

/** "08:15" and "8:15:00" alike as "08:15". */
export function clock(value: string): string {
  const [h, m] = value.split(":");
  return `${h.padStart(2, "0")}:${(m ?? "00").padStart(2, "0")}`;
}

/** "08:15" → "8.15", as Finnish writes times. */
export function finnishClock(value: string): string {
  const [h, m] = clock(value).split(":");
  return `${Number(h)}.${m}`;
}

/**
 * The rows of one school day, in time order: each lesson, a free period where
 * the gap between two lessons is long enough to be one, and lunch.
 *
 * Wilma prints a lesson and the lunch break inside it as one block, so lunch
 * normally goes on the lesson whose span holds it rather than splitting it.
 * Only a lunch that falls outside every lesson — in a free period — gets a
 * row of its own.
 */
export function buildAgenda(
  lessons: AgendaLesson[],
  lunch: { start: string; end: string } | null,
  examCourseCodes: string[] = []
): AgendaRow[] {
  const sorted = lessons
    .map((lesson) => ({ ...lesson, start: clock(lesson.start), end: clock(lesson.end) }))
    .filter((lesson) => minutesOf(lesson.end) > minutesOf(lesson.start))
    .sort((a, b) => minutesOf(a.start) - minutesOf(b.start) || minutesOf(a.end) - minutesOf(b.end));
  if (sorted.length === 0) return [];

  // Wilma names an exam's group and its course together: "KE06.07 KE06".
  const examCodes = new Set(
    examCourseCodes.flatMap((codes) => codes.toUpperCase().split(/\s+/)).filter(Boolean)
  );
  const lunchWindow = lunch ? { start: clock(lunch.start), end: clock(lunch.end) } : null;
  const host = lunchWindow
    ? sorted.find(
        (lesson) =>
          minutesOf(lesson.start) <= minutesOf(lunchWindow.start) &&
          minutesOf(lunchWindow.end) <= minutesOf(lesson.end)
      )
    : undefined;

  const rows: AgendaRow[] = [];
  let latestEnd = -1;
  for (const lesson of sorted) {
    const gap = latestEnd < 0 ? 0 : minutesOf(lesson.start) - latestEnd;
    if (gap >= FREE_ROW_MIN_MINUTES) {
      const start = rows.length ? toClock(latestEnd) : lesson.start;
      rows.push({ kind: "free", start, end: lesson.start, minutes: gap });
    }
    rows.push({
      ...lesson,
      kind: "lesson",
      lunch: lesson === host ? lunchWindow : null,
      exam: examCodes.has(baseCode(lesson.code)) || examCodes.has(lesson.code.toUpperCase()),
    });
    latestEnd = Math.max(latestEnd, minutesOf(lesson.end));
  }

  if (lunchWindow && !host) {
    rows.push({ kind: "lunch", ...lunchWindow });
    rows.sort((a, b) => minutesOf(a.start) - minutesOf(b.start));
  }
  return rows;
}

/** "MAA05.2" → "MAA05": exams are announced for a course, not a group. */
function baseCode(code: string): string {
  return code.split(".")[0].toUpperCase();
}

function toClock(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Where a row stands at `now` (`HH:MM`): over, under way, or to come. */
export function rowStatus(
  row: { start: string; end: string },
  now: string
): "past" | "now" | "future" {
  const n = minutesOf(now);
  if (minutesOf(row.end) <= n) return "past";
  if (minutesOf(row.start) <= n) return "now";
  return "future";
}

/**
 * Never move on to the next school day earlier than this, however short
 * today is. Matches the old dashboard, whose rule this is.
 */
export const NEXT_DAY_SWITCH_EARLIEST = "12:00";
/** How long after the last lesson the tab still opens on today. */
export const NEXT_DAY_SWITCH_AFTER_MINUTES = 30;

/**
 * Whether the tab should open on the next school day rather than today: once
 * today's lessons are over (half an hour after the last one) — or there were
 * none — but never before noon, so a day of one morning lesson does not jump
 * ahead while it is still morning.
 */
export function showNextSchoolDay(todayLessonEnds: string[], now: string): boolean {
  if (minutesOf(now) < minutesOf(NEXT_DAY_SWITCH_EARLIEST)) return false;
  if (todayLessonEnds.length === 0) return true;
  const last = Math.max(...todayLessonEnds.map(minutesOf));
  return minutesOf(now) >= last + NEXT_DAY_SWITCH_AFTER_MINUTES;
}

/** How many school days the Wilma tab's timetable shows at once. */
export type ViewMode = "day" | "three" | "week";

export const VIEW_DAYS: Record<ViewMode, number> = { day: 1, three: 3, week: 7 };

/*
 * Calendar days below are `YYYY-MM-DD` strings handled at UTC noon, so no
 * time zone or daylight-saving change can move one onto the next.
 */
function isoToUTC(iso: string): Date {
  return new Date(`${iso}T12:00:00Z`);
}

function utcToISO(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(iso: string, days: number): string {
  const date = isoToUTC(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return utcToISO(date);
}

/** The Monday of the week `iso` falls in. */
export function mondayOf(iso: string): string {
  const weekday = isoToUTC(iso).getUTCDay();
  return addDays(iso, weekday === 0 ? -6 : 1 - weekday);
}

/**
 * The days one view shows, from the selected day: that day alone, it and the
 * next two, or Monday to Sunday of its week. Weekends are shown like any
 * other day — empty, normally, but there to see.
 */
export function visibleDays(selectedISO: string, mode: ViewMode): string[] {
  const start = mode === "week" ? mondayOf(selectedISO) : selectedISO;
  return Array.from({ length: VIEW_DAYS[mode] }, (_, index) => addDays(start, index));
}

/** The selected day after paging one whole view forward (1) or back (-1). */
export function pageDays(selectedISO: string, mode: ViewMode, direction: 1 | -1): string {
  if (mode === "week") return addDays(mondayOf(selectedISO), 7 * direction);
  return addDays(selectedISO, VIEW_DAYS[mode] * direction);
}

/**
 * The hours the time grid always spans. Fixed rather than fitted to the
 * lessons shown, so the scale holds still while the grid is scrolled from
 * one week to the next. A lesson outside them is cut at the edge.
 */
export const GRID_HOURS = { start: 8, end: 17 };

/**
 * Side-by-side lanes for lessons that overlap in time, as a calendar sets
 * clashing events: each run of overlapping lessons is split into as many
 * equal lanes as are ever in use at once, and each lesson takes the first
 * lane free at its start. A lesson that overlaps nothing gets the full
 * width (`lanes: 1`).
 *
 * Returns one entry per input, in input order.
 */
export function layoutLanes(items: { start: string; end: string }[]): { lane: number; lanes: number }[] {
  const order = items
    .map((item, index) => ({ index, start: minutesOf(item.start), end: minutesOf(item.end) }))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const result: { lane: number; lanes: number }[] = items.map(() => ({ lane: 0, lanes: 1 }));

  let cluster: { index: number; end: number; lane: number }[] = [];
  let clusterEnd = -1;
  const closeCluster = () => {
    const lanes = cluster.reduce((max, item) => Math.max(max, item.lane + 1), 1);
    for (const item of cluster) result[item.index] = { lane: item.lane, lanes };
    cluster = [];
  };

  for (const item of order) {
    if (item.start >= clusterEnd) closeCluster();
    // The lowest lane whose last lesson has ended by this one's start.
    const busy = new Set(cluster.filter((other) => other.end > item.start).map((other) => other.lane));
    let lane = 0;
    while (busy.has(lane)) lane++;
    cluster.push({ index: item.index, end: item.end, lane });
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  closeCluster();
  return result;
}

/** Every day, Monday to Sunday, from `weeksBack` weeks before `todayISO`'s week to `weeksAhead` after. */
export function daysAround(todayISO: string, weeksBack: number, weeksAhead: number): string[] {
  const first = addDays(mondayOf(todayISO), -7 * weeksBack);
  return Array.from({ length: (weeksBack + weeksAhead + 1) * 7 }, (_, index) => addDays(first, index));
}

/**
 * A palkki's number from Wilma's name for it: "3", "3. palkki" and "P3"
 * alike give 3. `null` when it has no number to read.
 */
export function palkkiNumber(bar: string): number | null {
  const match = /\d+/.exec(bar);
  const value = match ? Number(match[0]) : NaN;
  return Number.isInteger(value) && value > 0 ? value : null;
}

/**
 * Each selected course's palkki, keyed by its group code as a lesson names
 * it (`FY08.D2`), in upper case. A code listed with two different palkit is
 * left out rather than guessed: its lessons stay the plain lesson colour.
 */
export function palkkiByCode(
  courses: { groupCode: string; bar: string }[]
): Map<string, number> {
  const found = new Map<string, number>();
  const conflicting = new Set<string>();
  for (const course of courses) {
    const code = course.groupCode.trim().toUpperCase();
    const palkki = palkkiNumber(course.bar);
    if (!code || palkki === null) continue;
    const earlier = found.get(code);
    if (earlier !== undefined && earlier !== palkki) conflicting.add(code);
    found.set(code, palkki);
  }
  for (const code of conflicting) found.delete(code);
  return found;
}

/**
 * The same lessons with their palkki from `palkkiByCode`. Returns the very
 * same array when that changes nothing, so a column whose colours are already
 * right is not drawn again.
 */
export function colourLessons(
  agenda: AgendaLesson[],
  palkit: Map<string, number>
): AgendaLesson[] {
  let changed = false;
  const coloured = agenda.map((lesson) => {
    const palkki = palkit.get(lesson.code.trim().toUpperCase()) ?? null;
    if (palkki === (lesson.palkki ?? null)) return lesson;
    changed = true;
    return { ...lesson, palkki };
  });
  return changed ? coloured : agenda;
}

/**
 * Which palkki runs at each lesson time of a week, from the student's own
 * lessons: `YYYY-MM-DD HH:MM` of a lesson's start to its palkki.
 *
 * A palkki keeps the same times for the whole school, so a friend's lesson
 * that starts when one of the student's own does is in the same palkki.
 * That colours a friend's timetable from data already on the phone, with
 * nothing more asked of the friend or the server. A time two palkit share is
 * left out rather than guessed.
 */
export function palkkiByTime(
  days: { iso: string; agenda: AgendaLesson[] }[]
): Map<string, number> {
  const found = new Map<string, number>();
  const conflicting = new Set<string>();
  for (const day of days) {
    for (const lesson of day.agenda) {
      if (!lesson.palkki) continue;
      const key = `${day.iso} ${clock(lesson.start)}`;
      const earlier = found.get(key);
      if (earlier !== undefined && earlier !== lesson.palkki) conflicting.add(key);
      found.set(key, lesson.palkki);
    }
  }
  for (const key of conflicting) found.delete(key);
  return found;
}

/** `lesson`'s palkki on `iso` by its start time, from `palkkiByTime`. */
export function palkkiAt(times: Map<string, number>, iso: string, start: string): number | null {
  return times.get(`${iso} ${clock(start)}`) ?? null;
}

/**
 * A room as the corner of a lesson block names it: the number alone
 * ("Biologia 2101" → "2101", "Luokka A203" → "A203"), since the label in
 * front of it says what the room is for, which the student already knows.
 * The rooms known by name rather than number, Otasali, Yrityskylä and
 * Liikuntasali (LI1), are given by name alone. A room with no number keeps its whole name.
 */
export function roomBadge(room: string): string {
  const name = room.trim();
  if (/otasali/i.test(name)) return "Otasali";
  if (/yrityskyl/i.test(name)) return "Yrityskylä";
  // The code alone counts too, as the rooms table numbers the gym "LI1".
  if (/liikuntasali|^li\s?1$/i.test(name)) return "Liikuntasali";
  const numbered = name.split(/[\s,()]+/).filter((part) => /\d/.test(part));
  return numbered.length ? numbered[numbered.length - 1] : name;
}

/**
 * A room in full with its badge first ("Kemia 2313" → "2313 · Kemia"), for
 * the lesson card and the widgets. They cut a long line at its end, and the
 * number is how a room is found, so it must not be what is cut.
 *
 * The native cards take the part before " · " where only the badge fits, so
 * the separator is part of what they read.
 */
export function roomLabel(room: string): string {
  const name = room.trim();
  const badge = roomBadge(name);
  const at = name.toLocaleLowerCase("fi-FI").indexOf(badge.toLocaleLowerCase("fi-FI"));
  // "LI1" is given a name that is not in it.
  if (at < 0) return `${badge} · ${name}`;
  const rest = `${name.slice(0, at)} ${name.slice(at + badge.length)}`
    .replace(/[\s,()]+/g, " ")
    .trim();
  return rest ? `${badge} · ${rest}` : badge;
}
