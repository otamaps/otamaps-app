import type { AttendanceEntry } from "@/lib/wilma/graphqlClient";
import { formatLocalISO } from "@/lib/wilma/scheduleDates";

/**
 * Attendance marks ("merkinnät") as the Wilma tab's card and the full list
 * page both show them, so the two cannot disagree on a mark's name, colour
 * or date.
 */

/**
 * `hue` is an index into `theme.palkki`, whose text is checked to read on its
 * fill in light and dark. The same hues written on a tint of themselves were
 * down at 1.9:1.
 */
const TYPES: Record<number, { hue: number; label: string }> = {
  10: { hue: 5, label: "Poissaolo" }, // pink
  16: { hue: 7, label: "Terveys" }, // brown
  31: { hue: 2, label: "Koulutoiminta" }, // green
  32: { hue: 1, label: "Muu lupa" }, // orange
};

/** A mark's label and hue; unknown types get Wilma's own status and no hue. */
export function attendanceType(entry: AttendanceEntry): { hue: number | null; label: string } {
  return TYPES[entry.typeCode] ?? { hue: null, label: entry.status };
}

/**
 * A mark's date as `YYYY-MM-DD`. The API sends either that or Finnish
 * `D.M.YYYY`; normalising lets marks sort and compare as plain strings.
 */
export function markISO(date: string): string {
  if (date.includes("-")) return date;
  const [day, month, year] = date.split(".");
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

/** "3.10." for this year, "3.10.2025" for any other. */
export function formatMarkDate(date: string): string {
  const [year, month, day] = markISO(date).split("-");
  const short = `${Number(day)}.${Number(month)}.`;
  return year === String(new Date().getFullYear()) ? short : `${short}${year}`;
}

/** Whether a mark falls within the last `days` days, today included. */
export function markWithinDays(date: string, days: number, now = new Date()): boolean {
  const since = new Date(now);
  since.setDate(now.getDate() - (days - 1));
  return markISO(date) >= formatLocalISO(since);
}

/** Newest first. */
export function sortMarks(entries: AttendanceEntry[]): AttendanceEntry[] {
  return [...entries].sort((a, b) => markISO(b.date).localeCompare(markISO(a.date)));
}
