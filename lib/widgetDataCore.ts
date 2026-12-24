import type { LunchMatch } from "./lunchShiftCore";
import { buildDaySegments } from "./scheduleNowNext";
import { roomLabel } from "./wilma/dayAgendaCore";

/**
 * What the Home Screen widgets draw from. The app writes it whenever it has
 * fresh data; the widgets run without the app and cannot fetch anything
 * themselves — Wilma needs the user's session, and the queue aggregate is only
 * served to signed-in users — so everything they show comes through here.
 *
 * Read by Swift (`targets/lesson-activity/HomeWidgets.swift`) and Kotlin
 * (`WidgetData.kt`). Every field past `v` is optional on both sides, so a field
 * added later is simply absent for an older widget.
 */
export type WidgetData = {
  v: 1;
  day?: WidgetDay | null;
  lunch?: WidgetLunch | null;
  menu?: WidgetMenu | null;
  queue?: WidgetQueue | null;
};

/** One lesson or the lunch window. Times are epoch seconds. */
export type WidgetSegment = {
  title: string;
  room: string;
  start: number;
  end: number;
  isLunch?: boolean;
};

/** The school day the dashboard shows: today, or the next one after school. */
export type WidgetDay = {
  /** `YYYY-MM-DD`. */
  dayISO: string;
  /** "Maanantai 7.12." */
  label: string;
  segments: WidgetSegment[];
};

/** The user's own lunch shift on `dayISO`. Times are epoch seconds. */
export type WidgetLunch = {
  dayISO: string;
  start: number;
  end: number;
  shift: 1 | 2 | null;
};

/** The school lunch on `dayISO`, as dish names. */
export type WidgetMenu = {
  dayISO: string;
  meals: string[];
};

/**
 * The canteen queue as the app last saw it. A widget cannot ask again, so it
 * shows this only while `checkedAt` is recent; after that an old reading would
 * be read as the queue now.
 */
export type WidgetQueue = {
  /** 1–5, or null when there is no estimate. */
  level: number | null;
  label: string;
  /** "#RRGGBB", the level's colour in the app. */
  color: string;
  /** Epoch seconds when the app fetched this. */
  checkedAt: number;
  /** Whether reporting was open then, i.e. whether a level means anything. */
  open: boolean;
};

/** How long a queue reading is shown before the widget hides it. */
export const QUEUE_FRESH_SECONDS = 20 * 60;

/**
 * A widget has little room and is not scrolled, and every write is read in
 * full by an extension with a tight memory limit. A school day is well inside
 * these.
 */
const MAX_SEGMENTS = 14;
const MAX_TITLE_CHARS = 40;
const MAX_ROOM_CHARS = 20;
const MAX_MEALS = 3;
const MAX_MEAL_CHARS = 80;

function clip(text: string, max: number): string {
  const trimmed = text.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

/** Epoch seconds for `HH:MM` on `day`, in the phone's own time zone. */
export function epochSecondsAt(day: Date, clock: string): number {
  const [hours, minutes] = clock.split(":").map(Number);
  const at = new Date(day);
  at.setHours(hours, minutes, 0, 0);
  return Math.round(at.getTime() / 1000);
}

type DayLesson = {
  start: string;
  end: string;
  title: string;
  code?: string;
  room?: string;
};

/**
 * The whole day for the timetable widget, lunch included, in time order. Unlike
 * the lesson card, lessons already over are kept: the widget shows the day,
 * and greys out what has passed.
 */
export function buildWidgetDay(options: {
  lessons: DayLesson[];
  lunch: LunchMatch | null;
  day: Date;
  dayISO: string;
  label: string;
}): WidgetDay {
  const segments = buildDaySegments(options.lessons, options.lunch)
    .map((segment) => ({
      // The course code is what students go by and what fits; a lesson
      // without one, and lunch, keep their title.
      title: clip(segment.code || segment.title, MAX_TITLE_CHARS),
      room: clip(roomLabel(segment.room), MAX_ROOM_CHARS),
      start: epochSecondsAt(options.day, segment.start),
      end: epochSecondsAt(options.day, segment.end),
      ...(segment.kind === "lunch" ? { isLunch: true } : {}),
    }))
    .filter((segment) => segment.end > segment.start)
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .slice(0, MAX_SEGMENTS);
  return { dayISO: options.dayISO, label: options.label, segments };
}

export function buildWidgetLunch(
  lunch: LunchMatch | null,
  day: Date,
  dayISO: string
): WidgetLunch | null {
  if (!lunch) return null;
  const start = epochSecondsAt(day, lunch.startTime.slice(0, 5));
  const end = epochSecondsAt(day, lunch.endTime.slice(0, 5));
  if (end <= start) return null;
  return { dayISO, start, end, shift: lunch.shift };
}

type MenuSection = { meals: { name: string }[] };

/** The first few dishes of the day, in the order the canteen lists them. */
export function buildWidgetMenu(
  sections: MenuSection[] | null | undefined,
  dayISO: string
): WidgetMenu | null {
  if (!sections) return null;
  const meals = sections
    .flatMap((section) => section.meals.map((meal) => meal.name))
    .map((name) => clip(name, MAX_MEAL_CHARS))
    .filter(Boolean)
    .slice(0, MAX_MEALS);
  return meals.length > 0 ? { dayISO, meals } : null;
}

/** Merges a partial update into what was written before. */
export function mergeWidgetData(
  previous: WidgetData | null,
  update: Partial<Omit<WidgetData, "v">>
): WidgetData {
  return { ...(previous ?? {}), ...update, v: 1 };
}
