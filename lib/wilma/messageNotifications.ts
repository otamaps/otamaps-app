import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { isTransientNetworkError } from "../networkErrors";
import { reportHandledError } from "../sentry";
import { supabase } from "../supabase";
import { postJson } from "./authBroker";
import { getCredentials } from "./graphqlClient";

/**
 * `refused`: Wilma no longer accepts the password, so the server has deleted
 * it. `unsupported`: the server does not have notifications, or did not answer,
 * or this phone cannot get them.
 */
export type MessageNotificationState = "unsupported" | "off" | "on" | "refused";

type WatchStatus = { enabled: boolean; passwordRefused: boolean };

const PATH = "/v1/notifications/wilma";
/** This phone's push token, while notifications are on. */
const ON_KEY = "wilma_message_notifications_v1";
/** A token the server has not yet been told to forget. */
const TURN_OFF_KEY = "wilma_message_notifications_off_v1";

const stateOf = ({ enabled, passwordRefused }: WatchStatus): MessageNotificationState =>
  passwordRefused ? "refused" : enabled ? "on" : "off";

async function accessToken(): Promise<string> {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) throw new Error("Kirjaudu ensin sisään.");
  return token;
}

async function getPushToken(): Promise<string> {
  const { data } = await Notifications.getExpoPushTokenAsync({
    projectId: Constants.expoConfig?.extra?.eas?.projectId,
  });
  return data;
}

/** A request with no phone in it is refused by a server that has this, and not found by one that does not. */
async function isSupported(): Promise<boolean> {
  // Android push needs Firebase, which the app does not have yet, so no push
  // token can be had there and the switch could only answer with an error.
  if (Platform.OS === "android") return false;
  try {
    await postJson(`${PATH}/status`, {});
    return true;
  } catch (error) {
    return (error as { code?: string }).code === "INVALID_REQUEST";
  }
}

export async function getMessageNotificationState(): Promise<MessageNotificationState> {
  if (!(await isSupported())) return "unsupported";
  const pushToken = await AsyncStorage.getItem(ON_KEY);
  if (!pushToken) return "off";
  return stateOf(
    await postJson<WatchStatus>(`${PATH}/status`, { pushToken }, await accessToken()),
  );
}

/**
 * Gives the server the saved Wilma password, which it needs to look for new
 * messages. Only call this after the student has agreed to that. Throws an
 * error whose message can be shown.
 */
export async function turnOnMessageNotifications(): Promise<void> {
  const permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) {
    throw new Error("Salli ilmoitukset ensin puhelimen asetuksista.");
  }
  await sendPassword();
}

async function sendPassword(): Promise<void> {
  const credentials = await getCredentials();
  if (!credentials) throw new Error("Kirjaudu ensin Wilmaan.");
  if (Platform.OS === "android") {
    // The server names this channel. Android drops a notification whose
    // channel does not exist.
    await Notifications.setNotificationChannelAsync("wilma-messages", {
      name: "Wilma-viestit",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  let pushToken: string;
  try {
    pushToken = await getPushToken();
  } catch (error) {
    if (!isTransientNetworkError(error)) {
      reportHandledError(error, { area: "wilma.notifications", operation: "push-token" });
    }
    throw new Error("Puhelin ei saanut ilmoitustunnusta. Yritä myöhemmin uudelleen.");
  }
  await postJson<WatchStatus>(
    `${PATH}/enable`,
    { ...credentials, pushToken, platform: Platform.OS },
    await accessToken(),
  );
  await AsyncStorage.setItem(ON_KEY, pushToken);
  // Turned off without a connection and on again: the old request must not run.
  await AsyncStorage.removeItem(TURN_OFF_KEY);
}

/**
 * Turns them off on this phone. The server deletes the password when no phone
 * of the student is left. Without a connection it is told at the next launch.
 * Works after signing out: it needs no account.
 */
export async function turnOffMessageNotifications(): Promise<void> {
  const pushToken = await AsyncStorage.getItem(ON_KEY);
  if (!pushToken) return;
  await AsyncStorage.setItem(TURN_OFF_KEY, pushToken);
  await AsyncStorage.removeItem(ON_KEY);
  await finishTurningOff().catch(() => undefined);
}

async function finishTurningOff(): Promise<void> {
  const pushToken = await AsyncStorage.getItem(TURN_OFF_KEY);
  if (!pushToken) return;
  await postJson(`${PATH}/disable`, { pushToken });
  await AsyncStorage.removeItem(TURN_OFF_KEY);
}

/** At launch: finishes what was left undone, and follows a push token that has changed. */
export async function syncMessageNotifications(): Promise<void> {
  try {
    await finishTurningOff();
    const saved = await AsyncStorage.getItem(ON_KEY);
    if (!saved || !(await Notifications.getPermissionsAsync()).granted) return;
    if ((await getPushToken()) === saved) return;
    await sendPassword();
    await postJson(`${PATH}/disable`, { pushToken: saved });
  } catch (error) {
    // Tried again at the next launch.
    console.warn("Wilma notifications were not updated", error);
  }
}
