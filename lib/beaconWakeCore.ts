import { distanceBetweenCoordinatesMeters } from "./blePositionEstimator";
import type { BeaconCatalogEntry } from "./bleTrackingTypes";

/** iOS watches 20 regions for an app, and the school itself takes one. */
export const MAX_WATCHED_ROOMS = 19;
/**
 * What a floor up or down counts for. The stairs are a longer way than the
 * straight line, but the room right above is still likelier next than one at
 * the far end of the building.
 */
const FLOOR_METERS = 20;

/** The number a beacon sends as its iBeacon minor, or null for none. */
export function beaconMinor(bleId: string): number | null {
  if (!/^\d{1,5}$/.test(bleId)) return null;
  const minor = Number(bleId);
  return minor > 0 && minor < 0xffff ? minor : null;
}

/**
 * The beacons to have iOS watch from here: the one that is heard and those
 * nearest to it. iOS tells of going in or out of each one's reach, so moving
 * about among them is what wakes the app. In order of number, so that the
 * same beacons are always the same list.
 */
export function beaconsToWatch(
  catalog: Iterable<BeaconCatalogEntry>,
  hereId: string | null
): number[] {
  const beacons = Array.from(catalog);
  const here = beacons.find(({ ble_id }) => ble_id === hereId);
  if (!here) return [];
  return beacons
    .flatMap((beacon) => {
      const minor = beaconMinor(beacon.ble_id);
      if (minor === null) return [];
      const floors = Math.abs(Number(beacon.floor) - Number(here.floor)) || 0;
      const away =
        distanceBetweenCoordinatesMeters([here.x, here.y], [beacon.x, beacon.y]) +
        floors * FLOOR_METERS;
      return Number.isFinite(away) ? [{ minor, away }] : [];
    })
    .sort((a, b) => a.away - b.away || a.minor - b.minor)
    .slice(0, MAX_WATCHED_ROOMS)
    .map(({ minor }) => minor)
    .sort((a, b) => a - b);
}
