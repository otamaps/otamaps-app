import { formatLocalISO, getSchoolWeekDays } from "./wilma/scheduleDates";
import {
  extractCompassInitialMenu,
  selectOtaniemiSchoolMenu,
  type CanteenDayMenu,
} from "./canteenMenuCore";

export const OTANIEMI_MENU_URL =
  "https://www.compass-group.fi/ravintolat-ja-ruokalistat/amica/kaupungit/espoo/espoon-tietokyla/";

function helsinkiDate(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Helsinki",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export async function fetchOtaniemiMenu(
  date = new Date()
): Promise<CanteenDayMenu | null> {
  const response = await fetch(OTANIEMI_MENU_URL, {
    headers: { Accept: "text/html" },
  });
  if (!response.ok) {
    throw new Error(`Ruokalistan lataus epäonnistui (HTTP ${response.status}).`);
  }
  const initialMenu = extractCompassInitialMenu(await response.text());
  return selectOtaniemiSchoolMenu(initialMenu, helsinkiDate(date));
}

/** The caterer's number for the canteen, which its page gives as `costCenter`. */
const OTANIEMI_COST_CENTER = "3868";

/**
 * The school's menus for one week. The page above shows only the week the
 * caterer has on it; this is what its own week arrows ask, and it has menus
 * for about three weeks ahead. Days without a menu are left out.
 */
export async function fetchOtaniemiWeek(monday: Date): Promise<CanteenDayMenu[]> {
  const date = formatLocalISO(monday);
  const response = await fetch(
    `https://www.compass-group.fi/menuapi/week-menus?costCenter=${OTANIEMI_COST_CENTER}&date=${date}&language=fi`,
    { headers: { Accept: "application/json" } },
  );
  if (!response.ok) {
    throw new Error(`Ruokalistan lataus epäonnistui (HTTP ${response.status}).`);
  }
  const weekMenu = (await response.json()) as { menus?: unknown } | null;
  if (!Array.isArray(weekMenu?.menus)) throw new Error("Ruokalistan data oli virheellinen.");
  return getSchoolWeekDays(monday).flatMap((day) => selectOtaniemiSchoolMenu({ weekMenu }, day) ?? []);
}
