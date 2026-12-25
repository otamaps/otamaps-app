import AsyncStorage from "@react-native-async-storage/async-storage";
import { Share } from "react-native";
import { isBLEBackgroundEnabled, setBLEBackgroundEnabled } from "./bleBackgroundManager";
import { requestBleTrackingPermissions } from "./blePermissions";
import { startForegroundTracking } from "./bleTrackingRuntime";
import { getFriends } from "./friendsHandler";
import { getUser } from "./getUserHandle";
import { getUserPreferences, updateConsentChoices } from "./userPreferences";
import { fetchOwnProfile } from "./userProfile";

/** Set once the question about background location has had its answer. */
const BACKGROUND_ANSWERED_KEY = "background_location_answered_v1";
/** Set once the question has been on screen, answered or not. */
const BACKGROUND_ASKED_KEY = "background_location_asked_v1";
/** Set once "Ei kiitos" has been said to the invitation on the Tänään card. */
const INVITE_DECLINED_KEY = "today_invite_declined_v1";
const answerListeners = new Set<() => void>();

/** Whether the Tänään card may still suggest inviting a friend. */
export async function mayOfferInvite(): Promise<boolean> {
  return !(await AsyncStorage.getItem(INVITE_DECLINED_KEY));
}

/** Kept for good: the map and the Kaverit tab still have the invitation. */
export async function declineInvite(): Promise<void> {
  await AsyncStorage.setItem(INVITE_DECLINED_KEY, "1");
}

/**
 * Records the choice to show one's position to friends, then starts looking
 * for it. Throws when the choice could not be saved. Resolves to `false` when
 * it was saved but the phone cannot be positioned yet, because a permission
 * is missing or Bluetooth is off. Call only on the user's own yes.
 */
export async function shareLocationWithFriends(): Promise<boolean> {
  await updateConsentChoices({ friend_location_enabled: true });
  const permission = await requestBleTrackingPermissions(false);
  if (!permission.success) return false;
  return (await startForegroundTracking()).success;
}

/**
 * Whether to ask for background location: only of someone who shows their
 * place to friends, and only until they have answered. A no is not asked
 * about again; the switch in the settings is there for a change of mind.
 */
export async function shouldAskForBackgroundLocation(): Promise<boolean> {
  if (await AsyncStorage.getItem(BACKGROUND_ANSWERED_KEY)) return false;
  const preferences = await getUserPreferences();
  if (!preferences?.friend_location_enabled) return false;
  // The account's yes is not enough: each phone has its own switch too.
  return !(preferences.background_tracking_enabled && (await isBLEBackgroundEnabled()));
}

/**
 * Whether to ask by itself when the app opens: once, and only when there is a
 * friend to see the answer. Left open that time, the question waits in its row.
 */
export async function shouldAskForBackgroundLocationOnOpen(): Promise<boolean> {
  if (await AsyncStorage.getItem(BACKGROUND_ASKED_KEY)) return false;
  if (!(await shouldAskForBackgroundLocation())) return false;
  return (await getFriends()).length > 0;
}

export async function setBackgroundLocationAsked(): Promise<void> {
  await AsyncStorage.setItem(BACKGROUND_ASKED_KEY, "1");
}

export async function setBackgroundLocationAnswered(): Promise<void> {
  await AsyncStorage.setItem(BACKGROUND_ANSWERED_KEY, "1");
  answerListeners.forEach((listener) => listener());
}

/** Tells a row that asks the question when it has been answered elsewhere. */
export function onBackgroundLocationAnswered(listener: () => void): () => void {
  answerListeners.add(listener);
  return () => {
    answerListeners.delete(listener);
  };
}

/**
 * Goes on finding one's place while the app is out of sight. Everything is
 * off again when any of it fails, and the error thrown says in Finnish what
 * to do. Call only on the user's own yes.
 */
export async function turnOnBackgroundLocation(): Promise<void> {
  let advice = "Tarkista yhteys ja yritä uudelleen.";
  try {
    // Saved before it is started: the root layout stops a background scan
    // the account has not agreed to, and it looks again whenever a
    // permission dialog closes.
    await updateConsentChoices({ background_tracking_enabled: true });
    const result = await setBLEBackgroundEnabled(true);
    if (!result?.success) {
      advice =
        result?.reason === "bluetooth_off"
          ? "Kytke Bluetooth päälle ja yritä uudelleen."
          : "Tarkista Bluetooth- ja sijaintioikeudet laitteen asetuksista.";
      throw new Error(result?.reason);
    }
  } catch (error) {
    // Stopped as well: with Bluetooth off the scan stays armed, and would
    // start by itself later on with the switch showing off.
    await setBLEBackgroundEnabled(false).catch(() => undefined);
    await updateConsentChoices({ background_tracking_enabled: false }).catch(
      () => undefined
    );
    throw new Error(advice, { cause: error });
  }
}

/**
 * Back to finding one's place only while the app is open. As good as a no to
 * the question. The phone stops before the choice is saved, so a lost
 * connection cannot keep it going; it throws when the saving failed.
 */
export async function turnOffBackgroundLocation(): Promise<void> {
  void setBackgroundLocationAnswered().catch(() => undefined);
  await setBLEBackgroundEnabled(false);
  await updateConsentChoices({ background_tracking_enabled: false });
}

/** Opens the system's share sheet with an invitation carrying `code`. */
export async function shareFriendCode(code: string): Promise<void> {
  await Share.share({
    message: `Lisää minut kaveriksi OtaMapsissa! Kaverikoodini on ${code}. https://otamaps.fi`,
  });
}

/** The same with one's own code looked up first. Throws when it cannot be. */
export async function inviteFriend(): Promise<void> {
  const user = await getUser();
  const code = user ? (await fetchOwnProfile(user.id))?.code : null;
  if (!code) throw new Error("No friend code to invite with");
  await shareFriendCode(code);
}
