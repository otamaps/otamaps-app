import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Alert, AppState, Appearance, Linking, Platform } from "react-native";
import {
  canScheduleExactAlarms,
  endLessonActivity,
  isLessonActivityRunning,
  isLiveActivityAvailable,
  openExactAlarmSettings,
  startLessonActivity,
  supportsDelayedEnd,
  type LessonActivitySegment,
} from "@/modules/lesson-live-activity";
import type { LunchMatch } from "./lunchShiftCore";
import {
  buildDaySegments,
  nowAndNext,
  type ScheduleSegment,
} from "./scheduleNowNext";
import { roomLabel } from "./wilma/dayAgendaCore";
import { formatLocalISO, parseLocalISO, weekdayLabel } from "./wilma/scheduleDates";

/** Device-local, like the debug-mode flag — a Live Activity is per phone. */
export const LIVE_ACTIVITY_ENABLED_KEY = "lessonLiveActivityEnabled";

export async function isLessonLiveActivityEnabled(): Promise<boolean> {
  return (await AsyncStorage.getItem(LIVE_ACTIVITY_ENABLED_KEY)) === "true";
}

export async function setLessonLiveActivityEnabled(
  enabled: boolean
): Promise<void> {
  await AsyncStorage.setItem(LIVE_ACTIVITY_ENABLED_KEY, String(enabled));
  if (!enabled) await clearLessonLiveActivity();
}

/**
 * Takes the card down and forgets the day it was built from. Also for sign-out,
 * so the next person to pick up the phone does not see the previous user's
 * lessons on its Lock Screen.
 */
export async function clearLessonLiveActivity(): Promise<void> {
  await enqueue(async () => {
    await clearCachedInputs();
    await clearEndedDay();
    await endLessonActivity();
  });
}

// Every change to the card reads what is stored, writes it and calls the native
// module, so they run one at a time: two at once could start two cards, or
// bring one back that has just been turned off.
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const result = queue.then(job);
  queue = result.catch(() => undefined);
  return result;
}

/**
 * The inputs the card was last built from, kept so the app can rebuild it
 * while it is running in the background — woken for a beacon, with no Wilma
 * session or network to fetch the schedule again.
 */
const CACHED_INPUTS_KEY = "lessonLiveActivityInputs";

type CachedInputs = {
  lessons: LessonInput[];
  lunch: LunchMatch | null;
  /** The day they belong to, `YYYY-MM-DD`. */
  dayISO: string;
  /**
   * What the card last showed — current and next lesson — so a refresh can
   * skip when nothing has moved on. Absent until a push has actually landed.
   */
  signature?: string;
  /** When the card now showing was started, in epoch milliseconds. */
  startedAt?: number;
};

async function readCachedInputs(): Promise<CachedInputs | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHED_INPUTS_KEY);
    return raw ? (JSON.parse(raw) as CachedInputs) : null;
  } catch {
    return null;
  }
}

async function writeCachedInputs(inputs: CachedInputs): Promise<void> {
  try {
    await AsyncStorage.setItem(CACHED_INPUTS_KEY, JSON.stringify(inputs));
  } catch {
    // A refresh that finds nothing cached simply does nothing.
  }
}

async function clearCachedInputs(): Promise<void> {
  try {
    await AsyncStorage.removeItem(CACHED_INPUTS_KEY);
  } catch {
    // Same: nothing cached is a safe state.
  }
}

/**
 * The day whose card has been ended with a delayed dismissal. An ended
 * activity takes no more updates, and the app must not answer that by starting
 * a second card for the same day when it next syncs.
 */
const ENDED_DAY_KEY = "lessonLiveActivityEndedDay";

async function readEndedDay(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(ENDED_DAY_KEY);
  } catch {
    return null;
  }
}

async function markEndedDay(dayISO: string): Promise<void> {
  try {
    await AsyncStorage.setItem(ENDED_DAY_KEY, dayISO);
  } catch {
    // Without the marker a later sync may start a new card; not worth failing.
  }
}

async function clearEndedDay(): Promise<void> {
  try {
    await AsyncStorage.removeItem(ENDED_DAY_KEY);
  } catch {
    // Same: a stale marker only holds a card back for the rest of that day.
  }
}

/**
 * The hour of the day before which the card is not started by the app on its
 * own. Without it the card appeared just after midnight, when the date
 * changed, and counted down through the night to the first lesson.
 */
const EARLIEST_START_HOUR = 6;

/** How long after the day's last lesson ends the card is taken down. */
const FINISH_AFTER_SECONDS = 5 * 60;

/** iOS ends a Live Activity by itself once it has run for this long. */
const IOS_MAX_RUN_MS = 8 * 60 * 60 * 1000;

/** Which lessons the card is showing, so an unchanged card is not re-sent. */
function cardSignature(
  current: ScheduleSegment | null,
  next: ScheduleSegment | null,
  isDark: boolean
): string {
  return [
    current?.start,
    current?.end,
    current?.title,
    next?.start,
    next?.title,
    isDark,
  ].join("|");
}

/** The phone's appearance right now, which the card cannot read for itself. */
function systemIsDark(): boolean {
  return Appearance.getColorScheme() === "dark";
}

// One listener for the life of the app: when the appearance changes while the
// app is running, rebuild the card so it follows. A change made with the app
// closed shows on the next sync.
let listeningForSystem = false;
function followSystem(): void {
  if (listeningForSystem) return;
  listeningForSystem = true;
  Appearance.addChangeListener(() => {
    void refreshLessonLiveActivityFromCache();
  });
  // Opening the app is what the card's "tap to refresh" asks for, from
  // whichever screen it opens on. Forced, since the card may be stale without
  // anything in what it shows having changed.
  AppState.addEventListener("change", (state) => {
    if (state === "active") {
      void refreshLessonLiveActivityFromCache({ force: true });
    }
  });
}

/** Epoch seconds for an `HH:MM` clock value on `day`. */
function epochSecondsAt(day: Date, clock: string): number {
  const [hours, minutes] = clock.split(":").map(Number);
  const at = new Date(day);
  at.setHours(hours, minutes, 0, 0);
  return Math.round(at.getTime() / 1000);
}

/**
 * What the card calls a segment: the course code alone, which is short enough
 * to stay on one line and is what students go by. A segment without one — the
 * lunch window — keeps its title.
 */
function segmentLabel(segment: ScheduleSegment): string {
  return segment.code || segment.title;
}

/**
 * ActivityKit refuses an activity whose attributes and state together encode
 * to more than 4 KB. A day is well inside that, but a long list of long titles
 * is not, so cap what is sent and keep clear of the limit.
 */
const MAX_SEGMENTS = 14;
const MAX_TITLE_CHARS = 30;
/** Tried in turn. `roomLabel` puts the number first, so a cut never takes it. */
const ROOM_CHAR_LIMITS = [60, 30, 14];
/** What the segments may take, leaving room for the rest of the state. */
const MAX_SEGMENTS_BYTES = 3000;

/** An upper bound on the UTF-8 size of `value` as JSON. */
function jsonBytes(value: unknown): number {
  let bytes = 0;
  for (const char of JSON.stringify(value)) {
    bytes += char.charCodeAt(0) < 0x80 ? 1 : 4;
  }
  return bytes;
}

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * The day's segments for the card, as it needs them to move on between
 * updates: only those not yet over, in time order, with text clipped to fit.
 */
function activitySegments(
  segments: ScheduleSegment[],
  day: Date,
  nowSeconds: number
): LessonActivitySegment[] {
  const shaped = segments
    .map((segment) => ({
      title: clip(segmentLabel(segment), MAX_TITLE_CHARS),
      room: roomLabel(segment.room ?? ""),
      start: epochSecondsAt(day, segment.start),
      end: epochSecondsAt(day, segment.end),
      isLunch: segment.kind === "lunch",
    }))
    .filter((segment) => segment.end > segment.start && segment.end > nowSeconds)
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .slice(0, MAX_SEGMENTS);

  let fitted = shaped;
  for (const limit of ROOM_CHAR_LIMITS) {
    fitted = shaped.map((segment) => ({
      ...segment,
      room: clip(segment.room, limit),
    }));
    if (jsonBytes(fitted) <= MAX_SEGMENTS_BYTES) break;
  }
  return fitted;
}

type LessonInput = {
  start: string;
  end: string;
  title: string;
  code?: string;
  room?: string;
};

/**
 * Brings the Lock Screen activity in line with `lessons`, or takes it down.
 *
 * Called whenever the app has fresh schedule data. iOS offers no way to
 * schedule a future update, so the card is given the whole day and works out
 * which lesson is on each time it is drawn. The module sets a `staleDate` at
 * the next boundary, when iOS redraws it once — enough to move on to the next
 * lesson without the app. Beyond that one redraw the card stays as drawn until
 * the app updates it again.
 */
export async function syncLessonLiveActivity(options: {
  /** The lessons of the day being shown, already filtered to that day. */
  lessons: LessonInput[];
  lunch: LunchMatch | null;
  /** The day those lessons belong to, `YYYY-MM-DD`. */
  dayISO: string;
  now?: Date;
}): Promise<void> {
  await enqueue(async () => {
    if (!(await isLessonLiveActivityEnabled())) return;
    if (!isLiveActivityAvailable()) return;

    await showDay(
      { lessons: options.lessons, lunch: options.lunch, dayISO: options.dayISO },
      options.now ?? new Date()
    );
  });
}

/**
 * Rebuilds the card from the inputs it was last built from. For a moment the
 * app is awake without fresh schedule data — a beacon fix uploaded from the
 * background — when the card is worth re-arming: each update sets the next
 * `staleDate`, so the one redraw iOS gives it can fall on the next lesson
 * boundary again. Does nothing when the card would be unchanged.
 */
export async function refreshLessonLiveActivityFromCache(
  options: {
    /** Send even if the card would be unchanged — to clear it being stale. */
    force?: boolean;
    now?: Date;
  } = {}
): Promise<void> {
  if (!isLiveActivityAvailable()) return;
  // Fixes can arrive back to back: one that is still waiting covers those after
  // it, as it reads everything when it runs. One already running does not.
  if (waitingRefresh) {
    waitingRefresh.force ||= options.force ?? false;
    return;
  }
  const refresh = { force: options.force ?? false };
  waitingRefresh = refresh;
  await enqueue(async () => {
    waitingRefresh = null;
    if (!(await isLessonLiveActivityEnabled())) return;

    const cached = await readCachedInputs();
    if (!cached) return;

    await showDay(cached, options.now ?? new Date(), {
      onlyIfChanged: !refresh.force,
    });
  });
}

let waitingRefresh: { force: boolean } | null = null;

/**
 * Whether today's card was started and is gone without the app ending it: the
 * user swiped it away. One that iOS ended for running too long does not count.
 */
function wasDismissed(cached: CachedInputs | null, dayISO: string, now: Date) {
  if (cached?.dayISO !== dayISO || cached.startedAt === undefined) return false;
  if (isLessonActivityRunning() !== false) return false;
  return (
    Platform.OS !== "ios" || now.getTime() - cached.startedAt < IOS_MAX_RUN_MS
  );
}

/**
 * Shows the card for `inputs`, or takes it down when there is nothing to show.
 * Resolves to whether a card was put up or updated.
 */
async function showDay(
  inputs: CachedInputs,
  now: Date,
  {
    onlyIfChanged = false,
    requested = false,
  }: {
    /** Leave an unchanged card alone. */
    onlyIfChanged?: boolean;
    /**
     * The user asked for the card, so it is not held back until morning, or
     * because they swiped it away earlier.
     */
    requested?: boolean;
  } = {}
): Promise<boolean> {
  const day = parseLocalISO(inputs.dayISO);
  if (!day) return false;

  // A card for tomorrow would count down through the evening and overnight,
  // which is noise rather than information.
  const isToday = day.toDateString() === now.toDateString();
  if (!isToday) {
    await clearCachedInputs();
    await clearEndedDay();
    await endLessonActivity();
    return false;
  }

  // The card for today is already being finished off; leave it be.
  if ((await readEndedDay()) === inputs.dayISO) return false;

  const cached = await readCachedInputs();
  if (!requested && wasDismissed(cached, inputs.dayISO, now)) return false;

  // Not before the morning. A card that is already showing is left to be
  // updated — it was started on request — but none is started in the small
  // hours just because the date has changed.
  if (
    !requested &&
    now.getHours() < EARLIEST_START_HOUR &&
    isLessonActivityRunning() !== true
  ) {
    return false;
  }

  const segments = buildDaySegments(inputs.lessons, inputs.lunch);
  const nowClock = now.toTimeString().slice(0, 5);
  const { current, next } = nowAndNext(segments, nowClock);

  // Nothing left today — take the card down rather than leave an empty one.
  if (!current && !next) {
    await clearCachedInputs();
    await endLessonActivity();
    return false;
  }

  const isDark = systemIsDark();
  const signature = cardSignature(current, next, isDark);
  if (onlyIfChanged && inputs.signature === signature) return false;

  // An update keeps the time the card was started; a new card sets it.
  const running = isLessonActivityRunning() !== false;
  const previousStart =
    cached?.dayISO === inputs.dayISO ? cached.startedAt : undefined;

  // Cached before the push, so a refresh has the day even if the push fails;
  // the signature only once it has landed, so a failed one is tried again.
  await writeCachedInputs({
    lessons: inputs.lessons,
    lunch: inputs.lunch,
    dayISO: inputs.dayISO,
    startedAt: running ? previousStart : undefined,
  });

  followSystem();
  const shown = await startLessonActivity({
    dayLabel: weekdayLabel(day),
    isDark,
    currentTitle: current ? segmentLabel(current) : "",
    currentRoom: current?.room ?? "",
    currentEndsAt: current ? epochSecondsAt(day, current.end) : undefined,
    currentStartsAt: current ? epochSecondsAt(day, current.start) : undefined,
    nextTitle: next ? segmentLabel(next) : "",
    nextRoom: next?.room ?? "",
    nextStartsAt: next ? epochSecondsAt(day, next.start) : undefined,
    segments: activitySegments(
      segments,
      day,
      Math.round(now.getTime() / 1000)
    ),
  });

  if (shown) {
    await writeCachedInputs({
      lessons: inputs.lessons,
      lunch: inputs.lunch,
      dayISO: inputs.dayISO,
      signature,
      startedAt: (running ? previousStart : undefined) ?? now.getTime(),
    });

    // Nothing starts after what is on now, and nothing else outlasts it, so
    // this is the last lesson. End the card with a delayed dismissal: it stays,
    // counting down, until a few minutes after the lesson ends, then iOS takes
    // it down — no app needed. A lunch window inside a longer block does not
    // count: the block runs on after it, and an ended card could not show that.
    //
    // The price is that iOS drops an ended activity from the Dynamic Island at
    // once, so during the last lesson the card is on the Lock Screen only.
    // Without push updates it is that or a finished card left up for hours.
    const lastEnd = Math.max(
      ...segments.map((segment) => epochSecondsAt(day, segment.end))
    );
    if (
      supportsDelayedEnd() &&
      !next &&
      current &&
      epochSecondsAt(day, current.end) >= lastEnd
    ) {
      await markEndedDay(inputs.dayISO);
      await endLessonActivity(lastEnd + FINISH_AFTER_SECONDS);
    }
  }
  return shown;
}

/**
 * Whether the card is on the Lock Screen, or `null` when this build cannot say.
 * On iOS that includes today's card once it has been ended to go after the last
 * lesson: it is still showing, though it may no longer be listed as running.
 */
export async function isLessonCardShowing(): Promise<boolean | null> {
  const running = isLessonActivityRunning();
  if (running !== false || Platform.OS !== "ios") return running;
  return (await readEndedDay()) === formatLocalISO(new Date());
}

/**
 * Whether there is anything for a card to show: a lesson under way or still to
 * come on `dayISO`, if that is today. A card for a finished day would be taken
 * straight back down.
 */
export function lessonCardHasContent(options: {
  lessons: LessonInput[];
  lunch: LunchMatch | null;
  dayISO: string;
  now?: Date;
}): boolean {
  const now = options.now ?? new Date();
  const day = parseLocalISO(options.dayISO);
  if (!day || day.toDateString() !== now.toDateString()) return false;
  const { current, next } = nowAndNext(
    buildDaySegments(options.lessons, options.lunch),
    now.toTimeString().slice(0, 5)
  );
  return Boolean(current || next);
}

/**
 * Starts the card on request — for when it has not started by itself. Asking
 * for it turns the feature on, as the setting does, and lifts the end-of-day
 * marker so a card finished earlier today can be shown again. Resolves to
 * whether the card was put up — not whether it is running, since a card started
 * during the last lesson is ended at once, to go when the lesson does.
 */
export async function startLessonLiveActivityNow(options: {
  lessons: LessonInput[];
  lunch: LunchMatch | null;
  dayISO: string;
}): Promise<boolean> {
  return enqueue(async () => {
    if (!isLiveActivityAvailable()) return false;
    await AsyncStorage.setItem(LIVE_ACTIVITY_ENABLED_KEY, "true");
    await clearEndedDay();
    return showDay(
      { lessons: options.lessons, lunch: options.lunch, dayISO: options.dayISO },
      new Date(),
      { requested: true }
    );
  });
}

const EXACT_ALARM_PROMPT_KEY = "lessonCardExactAlarmPrompted";

/**
 * On Android the card changes lesson by an alarm, and without the exact-alarm
 * permission the system may hold that back by a couple of minutes. Asks the
 * user to allow it, once and only when it is missing. A no-op everywhere else.
 */
export async function offerExactAlarms(): Promise<void> {
  if (canScheduleExactAlarms()) return;
  try {
    if ((await AsyncStorage.getItem(EXACT_ALARM_PROMPT_KEY)) === "true") return;
    await AsyncStorage.setItem(EXACT_ALARM_PROMPT_KEY, "true");
  } catch {
    // Asking again next time is better than never asking.
  }
  Alert.alert(
    "Tarkka vaihtuminen",
    "Jotta tunti vaihtuu lukitusnäytöllä täsmälleen oikeaan aikaan, salli OtaMapsille Herätykset ja muistutukset -asetus. Ilman sitä vaihtuminen voi myöhästyä pari minuuttia.",
    [
      { text: "Ei nyt", style: "cancel" },
      { text: "Avaa asetukset", onPress: openExactAlarmSettings },
    ]
  );
}

/**
 * On Android the card is a notification, and notifications are off until the
 * user allows them. Asks when they are not, and if they have been refused for
 * good, says where to turn them on. Resolves to whether the card can be shown.
 * Always true on iOS, where the card is not a notification.
 */
export async function ensureCardNotifications(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  try {
    let permission = await Notifications.getPermissionsAsync();
    if (permission.granted) return true;
    if (permission.canAskAgain) {
      permission = await Notifications.requestPermissionsAsync();
      if (permission.granted) return true;
    }
  } catch {
    // Fall through to telling the user how to allow them.
  }
  Alert.alert(
    "Ilmoitukset ovat pois päältä",
    "Tunti näytetään ilmoituksena, joten OtaMapsin ilmoitukset pitää sallia puhelimen asetuksista.",
    [
      { text: "Ei nyt", style: "cancel" },
      { text: "Avaa asetukset", onPress: () => void Linking.openSettings() },
    ]
  );
  return false;
}
