/**
 * Pure: compiled alone for `yarn test:today-card`, so it imports only
 * relative, dependency-free files.
 *
 * Which friends share a lesson, a free period or a lunch shift with you, and
 * what the card at the top of the Tänään tab says at a given moment. Built
 * only from lessons the friends chose to share for that very week: an older
 * week's lessons would put someone in a class on a guess.
 */
import { type LunchShiftRow, matchLunchShift } from "./lunchShiftCore";
import {
  type AgendaLesson,
  buildAgenda,
  clock as toClock,
  finnishClock,
  minutesOf,
  pageDays,
} from "./wilma/dayAgendaCore";
import { isoWeekdayOf, parseLocalISO } from "./wilma/scheduleDates";

export type FriendLesson = {
  /** `YYYY-MM-DD`. */
  date: string;
  start: string;
  end: string;
  subject: string;
  code: string;
  room: string;
};

type Window = { start: string; end: string };

/** One friend's shared school day. */
export type FriendDay = {
  id: string;
  name: string;
  color: string;
  lessons: FriendLesson[];
  lunch: Window | null;
};

/** One of your own days. */
export type CardDay = {
  iso: string;
  agenda: AgendaLesson[];
  lunch: Window | null;
};

/** How long before a lunch shift the card turns to it. */
export const LUNCH_LEAD_MINUTES = 10;

/**
 * From how many weekdays in a row without a lesson the card speaks of a break.
 * One is only a day off, and a weekend is none.
 */
export const BREAK_WEEKDAYS = 2;

/**
 * A friend's day out of the lessons they shared, or `null` when they have
 * none on it. `shiftRows` are the lunch shifts of that weekday.
 */
export function friendDay(
  friend: { id: string; name: string; color: string },
  lessons: FriendLesson[],
  iso: string,
  shiftRows: LunchShiftRow[],
): FriendDay | null {
  const onDay = lessons
    .filter((lesson) => lesson.date === iso)
    .sort((a, b) => minutesOf(a.start) - minutesOf(b.start));
  if (onDay.length === 0) return null;
  const match = matchLunchShift(onDay.map((lesson) => lesson.code), shiftRows);
  return {
    id: friend.id,
    name: friend.name,
    color: friend.color,
    lessons: onDay,
    lunch: match ? { start: match.startTime, end: match.endTime } : null,
  };
}

const same = (a: string, b: string) =>
  a.trim() !== "" && a.trim().toLocaleUpperCase("fi-FI") === b.trim().toLocaleUpperCase("fi-FI");

/**
 * Friends in this very lesson: the same group code at the same time. A code
 * alone is not enough, nor is a subject: two groups of one course run at once
 * in different rooms. With a code missing on either side the subject and the
 * room must both agree.
 */
export function friendsInLesson(
  lesson: { start: string; title: string; code: string; room: string },
  friends: FriendDay[],
): FriendDay[] {
  return friends.filter((friend) =>
    friend.lessons.some((theirs) => {
      if (toClock(theirs.start) !== toClock(lesson.start)) return false;
      if (lesson.code.trim() && theirs.code.trim()) return same(lesson.code, theirs.code);
      return same(lesson.title, theirs.subject) && same(lesson.room, theirs.room);
    }),
  );
}

/**
 * Friends with no lesson at any point of the window, and at school around it:
 * someone whose day has not begun, or is over, is free but not there.
 */
export function friendsFree(window: Window, friends: FriendDay[]): FriendDay[] {
  const from = minutesOf(window.start);
  const to = minutesOf(window.end);
  return friends.filter((friend) => {
    const starts = friend.lessons.map((lesson) => minutesOf(lesson.start));
    const ends = friend.lessons.map((lesson) => minutesOf(lesson.end));
    if (Math.min(...starts) > from || Math.max(...ends) < to) return false;
    return friend.lessons.every((lesson, index) => ends[index] <= from || starts[index] >= to);
  });
}

/** Friends who eat in the same lunch shift. */
export function friendsAtLunch(lunch: Window, friends: FriendDay[]): FriendDay[] {
  return friends.filter(
    (friend) =>
      friend.lunch !== null &&
      toClock(friend.lunch.start) === toClock(lunch.start) &&
      toClock(friend.lunch.end) === toClock(lunch.end),
  );
}

function isWeekday(iso: string): boolean {
  const date = parseLocalISO(iso);
  return date !== null && isoWeekdayOf(date) <= 5;
}

export type TodayCard = { iso: string; friends: FriendDay[] } & (
  | { kind: "lunch"; start: string; end: string }
  /** `next` is the lesson after this one, today. */
  | { kind: "now"; lesson: AgendaLesson; minutes: number; next: AgendaLesson | null }
  | { kind: "free"; until: string; minutes: number; next: AgendaLesson }
  | { kind: "next"; lesson: AgendaLesson; minutes: number }
  /** Nothing more today: the first lesson of the next day that has any. */
  | { kind: "later"; lesson: AgendaLesson }
  /**
   * The same over a holiday, when that day can be weeks away. No lesson or
   * room: on the first day of the Christmas break, "Alkaa 13.30 · 4265" was
   * read as something happening that day.
   */
  | { kind: "break"; start: string }
);

/**
 * What the card says now. `null` when there is nothing certain to say: today
 * is not loaded, or no loaded day ahead has a lesson.
 */
export function todayCard({
  todayISO,
  now,
  dayFor,
  friendsOn,
}: {
  todayISO: string;
  /** `HH:MM`. */
  now: string;
  /** `undefined` while that day has not been loaded. */
  dayFor: (iso: string) => CardDay | undefined;
  friendsOn: (iso: string) => FriendDay[];
}): TodayCard | null {
  const today = dayFor(todayISO);
  if (!today) return null;
  const minute = minutesOf(now);
  const friends = friendsOn(todayISO);
  const rows = buildAgenda(today.agenda, today.lunch);
  const lessons = rows.filter((row) => row.kind === "lesson");
  const next = lessons.find((lesson) => minutesOf(lesson.start) > minute) ?? null;

  if (lessons.length && today.lunch) {
    const start = toClock(today.lunch.start);
    const end = toClock(today.lunch.end);
    if (minute >= minutesOf(start) - LUNCH_LEAD_MINUTES && minute < minutesOf(end)) {
      return { kind: "lunch", iso: todayISO, start, end, friends: friendsAtLunch({ start, end }, friends) };
    }
  }

  // Two can overlap (ryhmänohjaus is laid over the ordinary timetable); the
  // one ending first is the one going on, as on the map.
  const current = lessons
    .filter((lesson) => minutesOf(lesson.start) <= minute && minute < minutesOf(lesson.end))
    .sort((a, b) => minutesOf(a.end) - minutesOf(b.end))[0];
  if (current) {
    return {
      kind: "now",
      iso: todayISO,
      lesson: current,
      minutes: minutesOf(current.end) - minute,
      next,
      friends: friendsInLesson(current, friends),
    };
  }

  if (next) {
    const minutes = minutesOf(next.start) - minute;
    const free = rows.some(
      (row) => row.kind === "free" && minutesOf(row.start) <= minute && minute < minutesOf(row.end),
    );
    return free
      ? {
          kind: "free",
          iso: todayISO,
          until: next.start,
          minutes,
          next,
          // From now on, not from the start of the free period: someone who
          // had a lesson for its first half is free all the same.
          friends: friendsFree({ start: now, end: next.start }, friends),
        }
      : { kind: "next", iso: todayISO, lesson: next, minutes, friends: friendsInLesson(next, friends) };
  }

  // Day by day, stopping at the first one not loaded: skipping it could name
  // Tuesday's lesson as the next one while Monday was still on its way.
  let emptyWeekdays = !lessons.length && isWeekday(todayISO) ? 1 : 0;
  let iso = pageDays(todayISO, "day", 1);
  for (let day = dayFor(iso); day; iso = pageDays(iso, "day", 1), day = dayFor(iso)) {
    const first = buildAgenda(day.agenda, null).find((row) => row.kind === "lesson");
    if (first && emptyWeekdays >= BREAK_WEEKDAYS) return { kind: "break", iso, start: first.start, friends: [] };
    if (first) return { kind: "later", iso, lesson: first, friends: friendsInLesson(first, friendsOn(iso)) };
    if (isWeekday(iso)) emptyWeekdays += 1;
  }
  return null;
}

/** "Aino", "Aino ja Eino", "Aino, Eino ja Veera", "Aino, Eino ja 3 muuta". */
export function firstNames(friends: { name: string }[]): string {
  const names = friends.map((friend) => friend.name.trim().split(/\s+/)[0] || "Kaveri");
  if (names.length <= 1) return names[0] ?? "";
  if (names.length <= 3) return `${names.slice(0, -1).join(", ")} ja ${names[names.length - 1]}`;
  return `${names[0]}, ${names[1]} ja ${names.length - 2} muuta`;
}

/** "13 min", "2 h", "2 h 5 min". */
export function durationText(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${minutes / 60} h`;
}

/** What stands at the end of the card's first line for a lesson to come. */
export function untilText(minutes: number, start: string): string {
  return minutes <= 60 ? durationText(minutes) : `klo ${finnishClock(start)}`;
}
