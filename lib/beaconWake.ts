/**
 * Has iOS wake the app near the school's beacons. The Bluetooth scan alone is
 * woken only for a beacon it has not heard yet, so a phone in a pocket stopped
 * reporting after a while. It needs beacons that send the iBeacon signal, and
 * the "Always" location permission; without either nothing changes.
 */
import Constants from "expo-constants";
import * as Location from "expo-location";
import {
  canWakeForBeacons,
  onBeaconWake,
  stopWatchingBeacons,
  watchBeacons,
} from "@/modules/beacon-wake";
import { beaconsToWatch } from "./beaconWakeCore";
import { OTAMAPS_SERVICE_UUID, type BeaconCatalogEntry } from "./bleTrackingTypes";
import { reportHandledError } from "./sentry";

/** The iBeacon major that the beacons' software gives this school. */
const SCHOOL_MAJOR = 1;

/**
 * Off in the store app until the beacons on the walls send the signal: until
 * then the question about "Always" would be for nothing. An update over the
 * air can turn it on.
 */
const isEnabled =
  canWakeForBeacons && Constants.expoConfig?.ios?.bundleIdentifier !== "fi.otamaps.ios";

let watchedFrom: string | null | undefined;

function report(operation: string) {
  return (error: unknown) => {
    watchedFrom = undefined;
    reportHandledError(error, { area: "ble.background", operation, level: "warning" });
  };
}

/** Call only right after the user has turned background location on. */
export async function askForBeaconWake(): Promise<void> {
  if (!isEnabled) return;
  try {
    const now = await Location.getBackgroundPermissionsAsync();
    if (now.granted || !now.canAskAgain) return;
    const foreground = await Location.requestForegroundPermissionsAsync();
    if (foreground.granted) await Location.requestBackgroundPermissionsAsync();
    // The regions could not be watched before the yes.
    watchedFrom = undefined;
  } catch (error) {
    report("ask_beacon_wake")(error);
  }
}

/** Has iOS watch the school, and the beacons around `hereId` when it is known. */
export function watchBeaconsAround(
  hereId: string | null,
  catalog: ReadonlyMap<string, BeaconCatalogEntry>
): void {
  if (!isEnabled || hereId === watchedFrom) return;
  // A place that is lost, or not on the map, keeps what was watched before.
  if (watchedFrom && (!hereId || !catalog.has(hereId))) return;
  watchedFrom = hereId;
  watchBeacons(
    OTAMAPS_SERVICE_UUID,
    SCHOOL_MAJOR,
    beaconsToWatch(catalog.values(), hereId)
  ).catch(report("watch_beacons"));
}

/** iOS goes on watching after the app is closed, so this has to be said. */
export function stopBeaconWake(): void {
  watchedFrom = undefined;
  if (canWakeForBeacons) stopWatchingBeacons().catch(report("stop_beacon_wake"));
}

export function onWokenByBeacon(listener: () => void): void {
  if (isEnabled) onBeaconWake(listener);
}
