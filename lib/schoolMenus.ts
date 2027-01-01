import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";
import { fetchOtaniemiWeek } from "./canteenMenu";
import { lostMenus, type CanteenDayMenu } from "./canteenMenuCore";
import { isTransientNetworkError } from "./networkErrors";
import { reportHandledError } from "./sentry";
import { formatLocalISO, getMondayOfWeek, shortDateLabel } from "./wilma/scheduleDates";

type SavedMenus = { at: number; days: CanteenDayMenu[] };

// The name it had when only the notifications kept a copy.
const KEY = "lunch_nudge_menu_v1";
/** As far as the caterer publishes: this week and the three after it. */
const WEEKS = [0, 1, 2, 3];
/** Menus do change, but not so often that every opening should ask. */
const FRESH_MS = 12 * 60 * 60 * 1000;

async function readSaved(): Promise<SavedMenus | null> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "null") as SavedMenus | null;
    return Array.isArray(saved?.days) ? saved : null;
  } catch {
    return null;
  }
}

async function fetchAndSave(): Promise<SavedMenus> {
  const weeks = await Promise.all(WEEKS.map((offset) => fetchOtaniemiWeek(getMondayOfWeek(offset))));
  const next = { at: Date.now(), days: weeks.flat() };
  const saved = await readSaved();
  // The caterer's site is not ours. A change there can read as weeks with no
  // food, which must not take the place of menus that are still to come.
  if (saved && lostMenus(saved.days, next.days, formatLocalISO(new Date()))) {
    throw new Error("Ruokalista katosi lähteestä.");
  }
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

// The notifications and a screen can ask at the same moment, on opening.
let fetching: Promise<SavedMenus> | null = null;

function refresh(): Promise<SavedMenus> {
  fetching ??= fetchAndSave().finally(() => {
    fetching = null;
  });
  return fetching;
}

/** Nothing on the screen tells us when the caterer's site has changed. */
function reportUnlessOffline(error: unknown) {
  if (isTransientNetworkError(error)) return;
  reportHandledError(error, { area: "canteen", operation: "fetch_menus", level: "warning" });
}

/** The menus known now, from the phone while they are fresh or cannot be fetched. */
export async function comingMenus(now: number): Promise<CanteenDayMenu[]> {
  const saved = await readSaved();
  if (saved && now >= saved.at && now - saved.at < FRESH_MS) return saved.days;
  try {
    return (await refresh()).days;
  } catch (error) {
    if (!saved) throw error;
    reportUnlessOffline(error);
    return saved.days;
  }
}

/**
 * The school's menus for a screen: the saved ones at once, then the caterer's
 * own. `staleText` says how old the saved ones are when they could not be
 * renewed, and `failed` is that failure, with or without a copy to show.
 */
export function useSchoolMenus(active = true) {
  const [saved, setSaved] = useState<SavedMenus | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    const copy = await readSaved();
    if (copy) setSaved(copy);
    try {
      setSaved(await refresh());
    } catch (error) {
      reportUnlessOffline(error);
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    if (active) void load();
  }, [active, load]);

  return {
    days: saved?.days ?? null,
    failed,
    staleText:
      failed && saved
        ? `Ruokalistaa ei saatu päivitettyä. Tiedot ovat päivältä ${shortDateLabel(new Date(saved.at))}`
        : null,
    reload: load,
  };
}
