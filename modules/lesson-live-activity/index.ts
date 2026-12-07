import { Platform, requireOptionalNativeModule } from "expo-modules-core";

/** One lesson, or the lunch window. Times are epoch seconds. */
export type LessonActivitySegment = {
  title: string;
  room: string;
  start: number;
  end: number;
  /** The lunch window, so the card can count down to it. */
  isLunch?: boolean;
};

/** What the Lock Screen should say. Times are epoch seconds. */
export type LessonActivitySnapshot = {
  dayLabel: string;
  currentTitle: string;
  currentRoom: string;
  currentEndsAt?: number;
  currentStartsAt?: number;
  nextTitle: string;
  nextRoom: string;
  nextStartsAt?: number;
  /**
   * The rest of the day. Lets the card move on to the next lesson by itself
   * between updates; `current*` and `next*` above are what it shows until
   * then, and all an older build reads.
   */
  segments?: LessonActivitySegment[];
  /** The phone's appearance, which the Lock Screen does not pass on reliably. */
  isDark?: boolean;
};

type LessonLiveActivityNativeModule = {
  isAvailable: () => boolean;
  start: (snapshot: LessonActivitySnapshot) => Promise<boolean>;
  end: (dismissAt?: number) => Promise<void>;
  /** Absent from a module built before the API had versions. */
  apiVersion?: () => number;
  /** Version 3 and later. */
  isActive?: () => boolean;
  /** Android, version 4 and later. */
  canScheduleExactAlarms?: () => boolean;
  /** Android, version 4 and later. */
  openExactAlarmSettings?: () => void;
  /**
   * iOS version 4, Android version 5. Hands the Home Screen widgets their data
   * as JSON, or clears it with an empty string, and redraws them.
   */
  setWidgetData?: (json: string) => void;
};

// Optional so a build without the module — an iOS or Android build made before
// it existed — loads instead of crashing at import time.
const native = requireOptionalNativeModule<LessonLiveActivityNativeModule>(
  "LessonLiveActivity"
);

const isSupportedPlatform = Platform.OS === "ios" || Platform.OS === "android";

/**
 * Whether the lesson card can be shown. On iOS that is a Live Activity, and
 * only while the user leaves Live Activities enabled for OtaMaps in Settings.
 * On Android it is an ongoing notification — a Live Update on Android 16 — and
 * is offered whenever the module is there; notifications are asked for when the
 * card is turned on. Either can be turned off at any time, so this is worth
 * re-checking rather than caching.
 */
export function isLiveActivityAvailable(): boolean {
  if (!isSupportedPlatform || !native) return false;
  // Notifications are off until the user allows them, which is a fresh
  // install's state on Android 13 and later. The setting and the start button
  // have to be there for them to ask for the card, which is when the
  // permission is requested, so Android does not wait on it here.
  if (Platform.OS === "android") return true;
  try {
    return native.isAvailable();
  } catch {
    return false;
  }
}

/** Starts today's activity, or updates the one already on screen. */
export async function startLessonActivity(
  snapshot: LessonActivitySnapshot
): Promise<boolean> {
  if (!native || !isSupportedPlatform) return false;
  try {
    return await native.start(snapshot);
  } catch {
    return false;
  }
}

/**
 * What the installed native module can do. This JavaScript can be updated over
 * the air to an app built with an older module, so anything newer than
 * version 1 is only used once the module says it is there: 0 for no module,
 * 1 for one without a version, 2 for one that can `end` with a delay, 3 for
 * one that can say whether a card is showing. On iOS 4 adds the Home Screen
 * widgets; Android used 4 for its exact-alarm functions and adds them at 5.
 */
export function lessonActivityApiVersion(): number {
  if (!native || !isSupportedPlatform) return 0;
  try {
    return typeof native.apiVersion === "function" ? native.apiVersion() : 1;
  } catch {
    return 1;
  }
}

/**
 * Whether a lesson card is on the Lock Screen now, or `null` when this build of
 * the module cannot say.
 */
export function isLessonActivityRunning(): boolean | null {
  if (!native || !isSupportedPlatform) return false;
  if (lessonActivityApiVersion() < 3 || typeof native.isActive !== "function") {
    return null;
  }
  try {
    return native.isActive();
  } catch {
    return null;
  }
}

/** Whether `endLessonActivity` can take a dismissal time. */
export function supportsDelayedEnd(): boolean {
  return lessonActivityApiVersion() >= 2;
}

/**
 * Ends the activity. With `dismissAt`, epoch seconds, it stays on the Lock
 * Screen as it is until then and takes no more updates. A module that cannot
 * delay is left alone rather than asked to end it now — see
 * `supportsDelayedEnd`.
 */
export async function endLessonActivity(dismissAt?: number): Promise<void> {
  if (!native || !isSupportedPlatform) return;
  if (dismissAt !== undefined && !supportsDelayedEnd()) return;
  try {
    // No argument at all for an immediate end: an older module takes none, and
    // rejects a call that passes one, even `undefined`.
    if (dismissAt === undefined) await native.end();
    else await native.end(dismissAt);
  } catch {
    // Ending is best effort — a stale card is not worth surfacing an error.
  }
}

/**
 * Whether the card can change on the minute a lesson starts or ends. Always
 * true where there is nothing to allow: iOS, older Android, and a build whose
 * module cannot say.
 */
export function canScheduleExactAlarms(): boolean {
  if (Platform.OS !== "android" || !native) return true;
  if (typeof native.canScheduleExactAlarms !== "function") return true;
  try {
    return native.canScheduleExactAlarms();
  } catch {
    return true;
  }
}

/** Opens the Android settings page for allowing exact alarms. */
export function openExactAlarmSettings(): void {
  if (Platform.OS !== "android" || !native) return;
  if (typeof native.openExactAlarmSettings !== "function") return;
  try {
    native.openExactAlarmSettings();
  } catch {
    // The page is a convenience; the user can find the setting themselves.
  }
}

/** The module version that first carries `setWidgetData` on this platform. */
const WIDGET_API_VERSION = Platform.OS === "android" ? 5 : 4;

/**
 * Whether this build has the Home Screen widgets. An over-the-air update can
 * bring this JavaScript to a build made before they existed.
 */
export function supportsHomeWidgets(): boolean {
  return (
    lessonActivityApiVersion() >= WIDGET_API_VERSION &&
    typeof native?.setWidgetData === "function"
  );
}

/**
 * Hands the widgets their data, already encoded, and asks the system to redraw
 * them. An empty string clears it, which the widgets show as signed out.
 */
export function setHomeWidgetData(json: string): void {
  if (!native || !supportsHomeWidgets()) return;
  try {
    native.setWidgetData?.(json);
  } catch {
    // A widget left as it was is not worth an error the user cannot act on.
  }
}
