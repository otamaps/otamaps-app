import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  setHomeWidgetData,
  supportsHomeWidgets,
} from "@/modules/lesson-live-activity";
import { fetchOtaniemiMenu } from "@/lib/canteenMenu";
import type { LunchMatch } from "@/lib/lunchShiftCore";
import {
  getQueueColor,
  getQueueStatuses,
  QUEUE_LEVEL_LABELS,
  type QueueStatus,
} from "@/lib/queueService";
import { isTransientNetworkError } from "@/lib/networkErrors";
import { reportHandledError } from "@/lib/sentry";
import {
  buildWidgetDay,
  buildWidgetLunch,
  buildWidgetMenu,
  mergeWidgetData,
  type WidgetData,
} from "@/lib/widgetDataCore";
import { parseLocalISO, schoolDayLabel } from "@/lib/wilma/scheduleDates";

/**
 * The last data handed to the widgets, kept so a partial update — the queue
 * alone, from the map — can be merged into the rest. The native side keeps its
 * own copy for the widgets to read.
 */
const STORAGE_KEY = "homeWidgetData";

async function readStored(): Promise<WidgetData | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as WidgetData) : null;
  } catch {
    return null;
  }
}

// Updates come from the dashboard, the map and background beacon fixes, often
// together. Each reads, merges and writes, so they run one after another: two
// at once would each merge into the same old copy and one would be lost.
let queueTail: Promise<void> = Promise.resolve();

function enqueue(task: () => Promise<void>): Promise<void> {
  const run = queueTail.then(task, task);
  queueTail = run.catch(() => undefined);
  return run;
}

async function write(update: Partial<Omit<WidgetData, "v">>): Promise<void> {
  const next = mergeWidgetData(await readStored(), update);
  const json = JSON.stringify(next);
  try {
    await AsyncStorage.setItem(STORAGE_KEY, json);
  } catch {
    // The widgets still get this write; only the next merge starts afresh.
  }
  setHomeWidgetData(json);
}

/**
 * Gives the timetable and lunch widgets the day the dashboard shows. Called
 * whenever the dashboard has loaded it. Fetches the day's menu as well, once
 * per day, as no other screen loads it unless the canteen sheet is opened.
 */
export async function updateWidgetDay(options: {
  lessons: {
    start: string;
    end: string;
    title: string;
    code?: string;
    room?: string;
  }[];
  lunch: LunchMatch | null;
  dayISO: string;
}): Promise<void> {
  if (!supportsHomeWidgets()) return;
  const day = parseLocalISO(options.dayISO);
  if (!day) return;

  await enqueue(() =>
    write({
      day: buildWidgetDay({
        lessons: options.lessons,
        lunch: options.lunch,
        day,
        dayISO: options.dayISO,
        label: schoolDayLabel(day),
      }),
      lunch: buildWidgetLunch(options.lunch, day, options.dayISO),
    })
  );

  const stored = await readStored();
  if (stored?.menu?.dayISO === options.dayISO) return;
  try {
    const menu = await fetchOtaniemiMenu(day);
    // A day with no menu (a weekend, a holiday) is still stored under its
    // date, with no meals, which the widgets show as no menu. Stored as null,
    // the check above never matched and every dashboard load scraped the
    // canteen's page again. A failed fetch writes nothing, so it is retried.
    await enqueue(() =>
      write({
        menu: buildWidgetMenu(menu?.sections, options.dayISO) ?? {
          dayISO: options.dayISO,
          meals: [],
        },
      })
    );
  } catch (error) {
    // The canteen's page is not ours and changes without notice; the widget
    // just goes without the menu. Only a failure that is not the network is
    // worth knowing about.
    if (!isTransientNetworkError(error)) {
      reportHandledError(error, {
        area: "home_widget",
        operation: "fetch_menu",
        level: "warning",
      });
    }
  }
}

/** Gives the lunch widget the queue the app has just read. */
export async function updateWidgetQueue(
  status: QueueStatus | null
): Promise<void> {
  if (!supportsHomeWidgets()) return;
  lastQueueCheck = Date.now();
  const level = status?.status_level ?? null;
  await enqueue(async () => {
    const nowSeconds = Math.round(Date.now() / 1000);
    // The map calls this every 30 seconds, and each write makes the system
    // redraw every widget (WidgetCenter on iOS, RemoteViews on the JS thread
    // on Android). An unchanged reading only needs its checkedAt kept well
    // inside QUEUE_FRESH_SECONDS, so it is rewritten at most this often.
    const previous = (await readStored())?.queue;
    if (
      previous !== undefined &&
      (status
        ? previous !== null &&
          previous.level === level &&
          previous.open === status.reporting_open &&
          nowSeconds - previous.checkedAt < QUEUE_REWRITE_SECONDS
        : previous === null)
    ) {
      return;
    }
    await write({
      queue: status
        ? {
            level,
            label: level ? QUEUE_LEVEL_LABELS[level] : "Ei arviota",
            color: getQueueColor(level),
            checkedAt: nowSeconds,
            open: status.reporting_open,
          }
        : null,
    });
  });
}

/** How often an unchanged queue reading is written to the widgets again. */
const QUEUE_REWRITE_SECONDS = 5 * 60;

/**
 * How often a background beacon fix may refresh the queue for the widget. The
 * map refreshes it every 30 seconds while open; in the background this is a
 * request on every fix otherwise, which the queue does not change fast enough
 * to warrant.
 */
const BACKGROUND_QUEUE_INTERVAL_MS = 5 * 60 * 1000;
let lastQueueCheck = 0;

/**
 * The hours in which a queue reading is worth fetching in the background. The
 * reporting window itself comes from the server (10.45–12.30 by default); this
 * is a looser bound so the app does not fetch it all day, and the widget hides
 * a reading once reporting closes anyway.
 */
const BACKGROUND_QUEUE_FROM_HOUR = 10;
const BACKGROUND_QUEUE_UNTIL_HOUR = 14;

/**
 * Refreshes the widget's queue while the app is awake for a beacon fix — the
 * only time it runs during lunch without being opened. Best effort.
 */
export async function refreshWidgetQueueInBackground(
  now = new Date()
): Promise<void> {
  if (!supportsHomeWidgets()) return;
  const weekday = now.getDay();
  if (weekday === 0 || weekday === 6) return;
  const hour = now.getHours();
  if (hour < BACKGROUND_QUEUE_FROM_HOUR || hour >= BACKGROUND_QUEUE_UNTIL_HOUR) {
    return;
  }
  if (now.getTime() - lastQueueCheck < BACKGROUND_QUEUE_INTERVAL_MS) return;
  lastQueueCheck = now.getTime();

  try {
    const statuses = await getQueueStatuses();
    await updateWidgetQueue(
      statuses.find((status) => status.slug === "ruokalinjasto") ?? null
    );
  } catch {
    // Background and best effort: the widget hides an old reading by itself.
  }
}

/**
 * Empties the widgets on sign-out, so the next person to pick up the phone does
 * not see the previous user's timetable on its Home Screen.
 */
export async function clearWidgetData(): Promise<void> {
  lastQueueCheck = 0;
  await enqueue(async () => {
    try {
      await AsyncStorage.removeItem(STORAGE_KEY);
    } catch {
      // The native copy below is what the widgets show.
    }
    setHomeWidgetData("");
  });
}
