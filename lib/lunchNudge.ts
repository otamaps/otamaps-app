import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { shouldAskForBackgroundLocationOnOpen } from "./friendSharing";
import {
  LUNCH_NUDGE_PREFIX,
  planLunchNudges,
  type LunchDiet,
  type LunchNudge,
  type LunchNudgeChoice,
} from "./lunchNudgeCore";
import { isTransientNetworkError } from "./networkErrors";
import { comingMenus } from "./schoolMenus";
import { reportHandledError } from "./sentry";

type Saved = {
  /** Null until the student has been asked. */
  choice: LunchNudgeChoice | null;
  /** Kept on this phone only, as what someone eats is their own business. */
  diet: LunchDiet;
  /** When the notifications left waiting on the phone are shown. */
  planned: number[];
  /** What is waiting, to leave it be when nothing in it has changed. */
  plan: string;
  /** One has been shown and the question has not been answered. */
  due: boolean;
};

const STATE_KEY = "lunch_nudge_v1";
const CHANNEL = "lunch-menu";
/** Lets the first screen draw itself before anything is put over it. */
const OPENING_MS = 2500;
const TEST_DELAY_MS = 10_000;

async function read<T>(key: string): Promise<T | null> {
  try {
    return JSON.parse((await AsyncStorage.getItem(key)) ?? "null") as T | null;
  } catch {
    return null;
  }
}

async function readState(): Promise<Saved> {
  return { choice: null, diet: "all", planned: [], plan: "", due: false, ...(await read<Partial<Saved>>(STATE_KEY)) };
}

const saveState = (state: Saved) => AsyncStorage.setItem(STATE_KEY, JSON.stringify(state));

// Opening the app and answering the question both read, plan and write. Two
// at once would leave the plan of one with the notifications of the other.
let tail: Promise<unknown> = Promise.resolve();

function inTurn<T>(task: () => Promise<T>): Promise<T> {
  const run = tail.then(task, task);
  tail = run.catch(() => undefined);
  return run;
}

/**
 * Whether anything can be shown. An iPhone that has not been asked is given
 * the quiet permission, which iOS grants without a question: these then go to
 * Notification Center with no sound or banner, and iOS itself offers to keep
 * them or turn them off. That takes in those who left the switch in onboarding
 * off, which is meant and said there. A no given to iOS itself stays a no.
 * Android has nothing like it.
 */
async function canShow(): Promise<boolean> {
  const { PROVISIONAL, NOT_DETERMINED } = Notifications.IosAuthorizationStatus;
  const now = await Notifications.getPermissionsAsync();
  if (now.granted || now.ios?.status === PROVISIONAL) return true;
  if (Platform.OS !== "ios" || now.ios?.status !== NOT_DETERMINED) return false;
  // The kinds are named as well: the quiet permission alone allows none of them.
  const asked = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: true, allowSound: true, allowProvisional: true },
  });
  return asked.ios?.status === PROVISIONAL;
}

async function cancelWaiting(): Promise<void> {
  const waiting = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    waiting
      .filter(({ identifier }) => identifier.startsWith(LUNCH_NUDGE_PREFIX))
      .map(({ identifier }) => Notifications.cancelScheduledNotificationAsync(identifier)),
  );
}

async function schedule(nudges: LunchNudge[]): Promise<void> {
  if (nudges.length && Platform.OS === "android") {
    // Android drops a notification whose channel does not exist.
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: "Kouluruoka",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  for (const { id, at, title, body, date } of nudges) {
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: { title, body, data: { kind: "lunch-menu", date } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
    });
  }
}

async function plan(state: Saved): Promise<Saved> {
  const now = Date.now();
  const nudges =
    state.choice !== "off" && (await canShow())
      ? planLunchNudges(await comingMenus(now), state.choice, now, state.diet)
      : [];
  const next = { ...state, plan: JSON.stringify(nudges), planned: nudges.map(({ at }) => at) };
  if (next.plan === state.plan) return state;
  await cancelWaiting();
  await schedule(nudges);
  await saveState(next);
  return next;
}

/** On opening the app. True when it is time to ask whether to go on. */
function onOpened(): Promise<boolean> {
  return inTurn(async () => {
    let state = await readState();
    if (state.choice === null && !state.due && state.planned.some((at) => at <= Date.now())) {
      // Saved before planning anew, which forgets the time that has passed.
      state = { ...state, due: true };
      await saveState(state);
    }
    await plan(state);
    return state.choice === null && state.due && (await canShow());
  });
}

// Set by a tap, which asks at once: the answer belongs with what was tapped.
let tapped = false;

/** A tap on one of these. Someone who has not been asked is asked next. */
export function noteLunchNudgeTapped(): Promise<void> {
  tapped = true;
  return inTurn(async () => {
    const state = await readState();
    if (state.choice === null) await saveState({ ...state, due: true });
  });
}

/** The question was closed without an answer. The next notification brings it back. */
export function leaveLunchNudgeQuestion(): Promise<void> {
  return inTurn(async () => saveState({ ...(await readState()), due: false }));
}

/** Gives what the next one would say for a choice, or null without a menu. */
export async function getLunchNudgeExamples(): Promise<
  (choice: LunchNudgeChoice, diet: LunchDiet) => LunchNudge | null
> {
  const now = Date.now();
  const days = await comingMenus(now);
  return (choice, diet) => planLunchNudges(days, choice, now, diet)[0] ?? null;
}

export type LunchNudgeSettings = Pick<Saved, "choice" | "diet">;

const settingsListeners = new Set<(settings: LunchNudgeSettings) => void>();

/** Tells the lunch page when the question over it has been answered. */
export function onLunchNudgeSettings(listener: (settings: LunchNudgeSettings) => void): () => void {
  settingsListeners.add(listener);
  return () => {
    settingsListeners.delete(listener);
  };
}

export async function getLunchNudgeSettings(): Promise<LunchNudgeSettings> {
  const { choice, diet } = await readState();
  return { choice, diet };
}

function saveSettings(change: Partial<Saved>): Promise<void> {
  return inTurn(async () => {
    const state = { ...(await readState()), ...change };
    await saveState(state);
    settingsListeners.forEach((listener) => listener({ choice: state.choice, diet: state.diet }));
    // The choice holds without a connection too: the next opening plans.
    await plan(state).catch(reportUnlessOffline);
  });
}

export const setLunchDiet = (diet: LunchDiet) => saveSettings({ diet });

/** Throws an error whose message can be shown. */
export async function setLunchNudgeChoice(choice: LunchNudgeChoice, diet?: LunchDiet): Promise<void> {
  // After the quiet permission this still brings up the real question of iOS.
  if (choice !== "off" && !(await Notifications.requestPermissionsAsync()).granted) {
    throw new Error("Salli ilmoitukset ensin puhelimen asetuksista.");
  }
  await saveSettings({ choice, due: false, ...(diet && { diet }) });
}

/** For signing out. The choice stays, as it is about this phone. */
export function cancelLunchNudges(): Promise<void> {
  return inTurn(async () => {
    await cancelWaiting();
    await saveState({ ...(await readState()), plan: "", planned: [] });
  });
}

/**
 * For debug mode: the next one in ten seconds, as if it were the first, so
 * that the question follows when the app is opened again.
 */
export function sendTestLunchNudge(): Promise<void> {
  return inTurn(async () => {
    const now = Date.now();
    const { diet } = await readState();
    const [next] = planLunchNudges(await comingMenus(now), "weekly", now, diet);
    if (!next) throw new Error("Tuleville viikoille ei ole ruokalistaa.");
    if (!(await canShow())) throw new Error("Salli ilmoitukset ensin puhelimen asetuksista.");
    const at = now + TEST_DELAY_MS;
    await cancelWaiting();
    await schedule([{ ...next, id: `${LUNCH_NUDGE_PREFIX}test`, at }]);
    await saveState({ choice: null, diet, due: false, plan: "test", planned: [at] });
  });
}

function reportUnlessOffline(error: unknown) {
  if (isTransientNetworkError(error)) return;
  reportHandledError(error, { area: "lunch_nudge", operation: "plan", level: "warning" });
}

/**
 * Used by the tabs, so that it runs for someone who is signed in. `ask` puts
 * the question on the screen, and must stay the same function.
 */
export function useLunchNudges(ask: () => void) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        // A beacon can start the app in the pocket. That is not an opening.
        if (AppState.currentState !== "active") return;
        try {
          if (!(await onOpened())) return;
          // One question at a time, and the other one is asked only once. It
          // waits for the tabs, so it is not in the way after a tap.
          if (!tapped && (await shouldAskForBackgroundLocationOnOpen().catch(() => false))) return;
          tapped = false;
          if (AppState.currentState === "active") ask();
        } catch (error) {
          reportUnlessOffline(error);
        }
      }, OPENING_MS);
    };
    look();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") look();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [ask]);
}
