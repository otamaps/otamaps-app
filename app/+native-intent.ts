import { calendarLinkTarget } from "@/lib/calendarLinkCore";

/**
 * Turns a link from a Google Calendar event into the screen it means before the
 * router sees it. A route of its own for them would sit on top of the tabs, and
 * leaving it could mount the tabs, and the map in them, a second time.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  return calendarLinkTarget(path) ?? path;
}
