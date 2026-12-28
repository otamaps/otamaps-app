import Constants from "expo-constants";
import * as WebBrowser from "expo-web-browser";
import { Linking, Platform } from "react-native";
import { supabase } from "./supabase";
import { API_BASE_URL, postJson } from "./wilma/authBroker";
import { getCredentials } from "./wilma/graphqlClient";

export type CalendarStatus = {
  connected: boolean;
  /**
   * `google_lost`: the permission was withdrawn in Google. `calendar_gone`: the
   * calendar was deleted there. Both need connecting again.
   */
  status: "active" | "google_lost" | "calendar_gone" | null;
  /** Wilma no longer accepts the password. The next Wilma login mends it. */
  passwordRefused: boolean;
  lastSyncedAt: string | null;
};

export type AppleCalendarStatus = {
  connected: boolean;
  /** Whether the phone's calendar has asked for it, which it does when it is added. */
  added: boolean;
  passwordRefused: boolean;
  lastSyncedAt: string | null;
  /** The address without its origin. Whoever has it can read the timetable. */
  path: string | null;
};

/** Null for one that the server or the phone does not have. */
export type Calendars = {
  google: CalendarStatus | null;
  apple: AppleCalendarStatus | null;
};

async function post<T>(action: string, body: Record<string, string> = {}): Promise<T> {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) throw new Error("Kirjaudu ensin sisään.");
  return postJson<T>(`/v1/calendar/${action}`, body, token);
}

/** Null when the server does not have this calendar. */
async function statusOf<T>(action: string): Promise<T | null> {
  try {
    return await post<T>(action);
  } catch (error) {
    const { code, message } = error as { code?: string; message?: string };
    if (code === "CALENDAR_UNAVAILABLE") return null;
    // A server from before this has no such address, and answers without JSON.
    const { cause } = error as { cause?: { message?: string } };
    if (!code && `${message} ${cause?.message}`.includes("HTTP 404")) return null;
    throw error;
  }
}

export async function getCalendars(): Promise<Calendars> {
  const [google, apple] = await Promise.all([
    statusOf<CalendarStatus>("status"),
    Platform.OS === "ios" ? statusOf<AppleCalendarStatus>("feed/status") : null,
  ]);
  return { google, apple };
}

/**
 * What to suggest to a student who has not asked for a calendar. Null when there
 * is nothing to: no server for it, no Wilma login here, or one already in use.
 */
export async function calendarsToOffer(): Promise<Calendars | null> {
  if (!(await getCredentials())) return null;
  const calendars = await getCalendars();
  const { google, apple } = calendars;
  if ((!google && !apple) || google?.connected || apple?.added) return null;
  return calendars;
}

/**
 * Makes the feed and hands it to the phone's calendar, which asks the student
 * itself whether to subscribe. The server stores the saved Wilma password for
 * this, so only call it after the student has agreed to that.
 */
export async function connectAppleCalendar(): Promise<AppleCalendarStatus> {
  const credentials = await getCredentials();
  if (!credentials) throw new Error("Kirjaudu ensin Wilmaan.");
  const status = await post<AppleCalendarStatus>("feed/connect", credentials);
  await openAppleSubscription(status);
  return status;
}

/** Again for a student who closed the phone's own question. */
export async function openAppleSubscription({ path }: AppleCalendarStatus): Promise<void> {
  if (!path) return;
  // Not asked with `canOpenURL` first: iOS answers no to a scheme that the
  // build does not list, and opens it all the same.
  await Linking.openURL(`${API_BASE_URL.replace(/^https?/, "webcal")}${path}`);
}

/** The phone keeps its own copy, which only the student can remove. */
export function disconnectAppleCalendar(): Promise<AppleCalendarStatus> {
  return post<AppleCalendarStatus>("feed/disconnect");
}

/**
 * Opens Google's page and finishes with what it answers. The server stores the
 * saved Wilma password for this, so only call it after the student has agreed
 * to that. Null when the student closed the page.
 */
export async function connectCalendar(): Promise<CalendarStatus | null> {
  // Before Google's page: finding this out after it would waste the trip.
  if (!(await getCredentials())) throw new Error("Kirjaudu ensin Wilmaan.");
  const configured = Constants.expoConfig?.scheme;
  const scheme = (Array.isArray(configured) ? configured[0] : configured) ?? "otamapsapp";
  const { url } = await post<{ url: string }>("connect", { scheme });
  // The system's own browser: Google refuses to sign in inside a WebView.
  const result = await WebBrowser.openAuthSessionAsync(url, `${scheme}://me/calendar`);
  if (result.type !== "success") return null;
  const params = new URL(result.url).searchParams;
  return finishCalendarConnection(params.get("code"), params.get("state"));
}

const finishing = new Map<string, Promise<CalendarStatus>>();

/**
 * On Android the address Google's page returns to can also reach the router,
 * which opens the calendar screen with it, and Google takes a code only once.
 * So both get the answer to one request.
 */
export async function finishCalendarConnection(
  code: string | null | undefined,
  state: string | null | undefined,
): Promise<CalendarStatus | null> {
  if (!code || !state) return null;
  let request = finishing.get(state);
  if (!request) {
    request = finish(code, state);
    finishing.set(state, request);
  }
  return request;
}

async function finish(code: string, state: string): Promise<CalendarStatus> {
  const credentials = await getCredentials();
  if (!credentials) throw new Error("Kirjaudu ensin Wilmaan.");
  const connected = await post<CalendarStatus>("finish", { ...credentials, code, state });
  // Filled at once instead of at the server's next round, which still comes
  // should this fail.
  return syncCalendarNow().catch(() => connected);
}

export function syncCalendarNow(): Promise<CalendarStatus> {
  return post<CalendarStatus>("sync");
}

/** Deletes the calendar in Google, and the password unless something else uses it. */
export function disconnectCalendar(): Promise<CalendarStatus> {
  return post<CalendarStatus>("disconnect");
}
