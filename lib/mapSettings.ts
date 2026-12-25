import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { useReducedMotion } from "react-native-reanimated";

import { DEFAULT_MAP_SETTINGS, type MapSettings, parseMapSettings } from "@/lib/lightMapCore";
import { reportHandledError } from "@/lib/sentry";

/** On this phone only, as they are about how fast it is. */
const STORAGE_KEY = "mapSettings";

/** `null` until they have been read: the map waits for that, or it would draw all of the heavy one first. */
let current: MapSettings | null = null;
const listeners = new Set<() => void>();

function publish(settings: MapSettings) {
  current = settings;
  listeners.forEach((listener) => listener());
}

void AsyncStorage.getItem(STORAGE_KEY)
  .catch((error) => {
    reportHandledError(error, { area: "map", operation: "readMapSettings" });
    return null;
  })
  // A choice made before this was read is newer.
  .then((raw) => current ?? publish(parseMapSettings(raw)));

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useMapSettings(): MapSettings | null {
  return useSyncExternalStore(subscribe, () => current);
}

/** Whether the map may move by itself. The phone's own Reduce Motion turns that off as well. */
export function useMapAnimated(): boolean {
  const isReduced = useReducedMotion();
  const settings = useMapSettings();
  return !isReduced && (settings ?? DEFAULT_MAP_SETTINGS).isAnimated;
}

/** Takes effect on the map at once. */
export function changeMapSettings(change: Partial<MapSettings>): void {
  const next = { ...(current ?? DEFAULT_MAP_SETTINGS), ...change };
  publish(next);
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch((error) =>
    reportHandledError(error, { area: "map", operation: "saveMapSettings" }),
  );
}
