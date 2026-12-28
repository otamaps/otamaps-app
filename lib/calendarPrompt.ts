import AsyncStorage from "@react-native-async-storage/async-storage";
import { type Calendars, calendarsToOffer } from "./calendarConnection";
import { shouldAskForBackgroundLocationOnOpen } from "./friendSharing";

/** When the wait began: the first time the app was open with the question in it. */
const WAITING_SINCE_KEY = "calendar_offer_since_v1";
/** Set once the question has been on screen, whatever the answer. */
const OFFERED_KEY = "calendar_offered_v1";
/** Long enough for a new student to have seen their timetable here first. */
const WAIT_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * The calendars to suggest as the app opens, or null when it is not the time.
 * Suggested once; after that the settings have them.
 */
export async function calendarPromptDue(): Promise<Calendars | null> {
  if (await AsyncStorage.getItem(OFFERED_KEY)) return null;
  const since = Number(await AsyncStorage.getItem(WAITING_SINCE_KEY));
  if (!since) {
    await AsyncStorage.setItem(WAITING_SINCE_KEY, String(Date.now()));
    return null;
  }
  if (Date.now() - since < WAIT_MS) return null;
  // One question at a time. That one goes first, and this waits for the next opening.
  if (await shouldAskForBackgroundLocationOnOpen()) return null;
  return calendarsToOffer();
}

export async function setCalendarOffered(): Promise<void> {
  await AsyncStorage.setItem(OFFERED_KEY, "1");
}
