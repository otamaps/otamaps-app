import { Buffer } from "buffer";
import {
  BLE_BEACON_STALE_MS,
  BLE_HEARTBEAT_MS,
  BLE_MOVEMENT_UPLOAD_METERS,
  BLE_MOVEMENT_UPLOAD_MIN_INTERVAL_MS,
  BLE_POSITION_CURRENT_MS,
  BLE_RSSI_THRESHOLD,
  BeaconAdvertisement,
  BeaconObservation,
  LocationFix,
  LocationUploadReason,
  OTAMAPS_SERVICE_UUID,
} from "./bleTrackingTypes";
import { FloorOf, RoomPrint, guessFloor } from "./bleFloorCore";
import { distanceBetweenCoordinatesMeters } from "./blePositionEstimator";

const SWITCH_MARGIN_DB = 3;
const SWITCH_HOLD_MS = 10_000;
const QUICK_SWITCH_MARGIN_DB = 6;
const QUICK_SWITCH_READINGS = 3;
/** How long another floor has to be the likelier one before it is believed. */
const FLOOR_HOLD_MS = 8_000;
/** Beacons are heard one by one, so the first few say little about the floor. */
const SETTLE_MS = 3_000;
/** Comparing with every recorded room for every signal would be waste. */
const FLOOR_CHECK_MS = 1_000;
const MAX_BEACON_ID_LENGTH = 64;
const RSSI_EMA_ALPHA = 0.25;

function findServiceData(
  serviceData: Record<string, string> | null | undefined
): string | null {
  if (!serviceData) return null;
  const key = Object.keys(serviceData).find(
    (uuid) => uuid.toLowerCase() === OTAMAPS_SERVICE_UUID.toLowerCase()
  );
  return key ? serviceData[key] : null;
}

function decodeBeaconId(encoded: string | null | undefined): string | null {
  if (!encoded) return null;
  try {
    const decoded = Buffer.from(encoded, "base64")
      .toString("utf8")
      .replace(/\0+$/g, "")
      .trim();
    if (
      !decoded ||
      decoded.toLowerCase() === "none" ||
      decoded.length > MAX_BEACON_ID_LENGTH ||
      /[\u0000-\u001f\u007f]/.test(decoded)
    ) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function parseBeaconAdvertisement(
  advertisement: BeaconAdvertisement,
  seenAt = Date.now(),
  threshold = BLE_RSSI_THRESHOLD
): BeaconObservation | null {
  if (advertisement.rssi == null || advertisement.rssi < threshold) {
    return null;
  }

  const hasServiceUuid =
    advertisement.serviceUUIDs?.some(
      (uuid) => uuid.toLowerCase() === OTAMAPS_SERVICE_UUID.toLowerCase()
    ) ?? false;
  const encodedServiceData = findServiceData(advertisement.serviceData);

  // Device names are intentionally advisory. iOS may omit them from
  // advertisements delivered while the app is in the background.
  if (!hasServiceUuid && !encodedServiceData) return null;

  const id =
    decodeBeaconId(encodedServiceData) ??
    decodeBeaconId(advertisement.manufacturerData);
  if (!id) return null;

  return { id, rssi: advertisement.rssi, seenAt };
}

export function pruneStaleObservations(
  observations: Iterable<BeaconObservation>,
  now = Date.now(),
  staleAfterMs = BLE_BEACON_STALE_MS
): BeaconObservation[] {
  return Array.from(observations).filter(
    (observation) => now - observation.seenAt <= staleAfterMs
  );
}

/**
 * Whether a position worked out at `estimatedAt` still says where the phone
 * is. The tracker keeps its last position for good, across restarts too, and
 * stamps its snapshot anew on every tick, beacons or none, so only the time
 * of the estimate itself tells yesterday's classroom from this one.
 */
export function isPositionCurrent(
  estimatedAt: number | null | undefined,
  now = Date.now()
): boolean {
  return estimatedAt != null && now - estimatedAt <= BLE_POSITION_CURRENT_MS;
}

export function smoothBeaconObservation(
  previous: BeaconObservation | null | undefined,
  next: BeaconObservation,
  alpha = RSSI_EMA_ALPHA
): BeaconObservation {
  if (
    !previous ||
    next.seenAt - previous.seenAt > BLE_BEACON_STALE_MS ||
    !Number.isFinite(previous.rssi) ||
    alpha <= 0 ||
    alpha >= 1
  ) {
    return next;
  }
  return {
    ...next,
    rssi: previous.rssi + alpha * (next.rssi - previous.rssi),
  };
}

export interface SelectionResult {
  selectedBeaconId: string | null;
  /** The floor you are on, which may not be the selected beacon's own. */
  floor: string | null;
  /** The recorded room it was told from, when it was told from one. */
  room: RoomPrint | null;
  /** The beacon or the floor is another than at the last call. */
  changed: boolean;
  /** Heard for long enough to be told to anyone else. */
  settled: boolean;
}

export interface SelectionOptions {
  /** Everything heard, the signals too faint to be a position by included. */
  heard?: BeaconObservation[];
  /** `undefined` for a beacon that is not in the catalogue. */
  floorOf?: FloorOf;
  prints?: RoomPrint[];
  staleAfterMs?: number;
  /**
   * Decide on the first clear signal. iOS wakes the app for seconds at a time
   * in the background, where waiting to be sure means never deciding.
   */
  quick?: boolean;
}

/**
 * Picks the floor, then the beacon on it that the position is told by.
 *
 * Both are held on to. A phone lying between two beacons hears now one and now
 * the other better, and changing with every signal moved it between rooms
 * hundreds of times an hour, with an upload each time.
 */
export class BeaconSelectionEngine {
  private selectedBeaconId: string | null = null;
  private candidate: { id: string; since: number; readings: number } | null = null;
  private floor: string | null = null;
  private room: RoomPrint | null = null;
  private otherFloorSince: number | null = null;
  private floorCheckedAt = Number.NEGATIVE_INFINITY;
  private firstHeardAt: number | null = null;

  reset(): void {
    this.selectedBeaconId = null;
    this.candidate = null;
    this.floor = null;
    this.room = null;
    this.otherFloorSince = null;
    this.floorCheckedAt = Number.NEGATIVE_INFINITY;
    this.firstHeardAt = null;
  }

  getSelectedBeaconId(): string | null {
    return this.selectedBeaconId;
  }

  getFloor(): string | null {
    return this.floor;
  }

  getRoom(): RoomPrint | null {
    return this.room;
  }

  select(
    observations: BeaconObservation[],
    now = Date.now(),
    options: SelectionOptions = {}
  ): SelectionResult {
    const { floorOf, quick = false, staleAfterMs } = options;
    const previous = { id: this.selectedBeaconId, floor: this.floor };
    let active = pruneStaleObservations(observations, now, staleAfterMs);

    if (active.length === 0) {
      this.reset();
      return this.result(previous, false);
    }
    this.firstHeardAt ??= now;
    const settled = quick || now - this.firstHeardAt >= SETTLE_MS;

    if (floorOf) {
      // A new beacon that is not in the catalogue yet has no place to be at.
      // It hid the known ones beside it. With no known one it is still
      // selected, as that is what makes the catalogue look it up.
      const known = active.filter((item) => floorOf(item.id) !== undefined);
      if (known.length > 0) active = known;

      if (quick || !settled || now - this.floorCheckedAt >= FLOOR_CHECK_MS) {
        this.floorCheckedAt = now;
        this.chooseFloor(
          pruneStaleObservations(options.heard ?? observations, now, staleAfterMs),
          floorOf,
          options.prints,
          now,
          quick || !settled
        );
      }
      // None of its beacons may be near enough, on a floor with few of them.
      const onFloor = active.filter((item) => floorOf(item.id) === this.floor);
      if (onFloor.length > 0) active = onFloor;
    }

    active.sort((a, b) => b.rssi - a.rssi);
    this.chooseBeacon(active, now, quick, settled);
    return this.result(previous, settled);
  }

  private result(
    previous: { id: string | null; floor: string | null },
    settled: boolean
  ): SelectionResult {
    return {
      selectedBeaconId: this.selectedBeaconId,
      floor: this.floor,
      room: this.room,
      changed:
        previous.id !== this.selectedBeaconId || previous.floor !== this.floor,
      settled,
    };
  }

  private chooseFloor(
    heard: BeaconObservation[],
    floorOf: FloorOf,
    prints: RoomPrint[] | undefined,
    now: number,
    atOnce: boolean
  ): void {
    const guess = guessFloor(heard, floorOf, prints);
    if (!guess) return;
    if (guess.floor === this.floor) {
      this.otherFloorSince = null;
      this.room = guess.room;
      return;
    }
    this.otherFloorSince ??= now;
    if (
      atOnce ||
      this.floor === null ||
      now - this.otherFloorSince >= FLOOR_HOLD_MS
    ) {
      this.floor = guess.floor;
      this.room = guess.room;
      this.otherFloorSince = null;
    }
  }

  private chooseBeacon(
    active: BeaconObservation[],
    now: number,
    quick: boolean,
    settled: boolean
  ): void {
    const strongest = active[0];
    const selected = active.find((item) => item.id === this.selectedBeaconId);
    if (!selected || !settled || selected.id === strongest.id) {
      this.selectedBeaconId = strongest.id;
      this.candidate = null;
      return;
    }

    const lead = strongest.rssi - selected.rssi;
    if (!this.candidate || (quick && this.candidate.id !== strongest.id)) {
      // Started by a clear lead, and kept until the selected one is strongest
      // again. Asking for the clear lead all the way through would leave you
      // in the room you came from whenever the two are only a few dB apart.
      if (!quick && lead < SWITCH_MARGIN_DB) return;
      this.candidate = { id: strongest.id, since: now, readings: 0 };
    }
    this.candidate.readings += 1;
    if (
      quick
        ? lead >= QUICK_SWITCH_MARGIN_DB ||
          this.candidate.readings >= QUICK_SWITCH_READINGS
        : now - this.candidate.since >= SWITCH_HOLD_MS
    ) {
      this.selectedBeaconId = strongest.id;
      this.candidate = null;
    }
  }
}

export interface LocationUploadDecision {
  selectedChanged: boolean;
  lastUploadSuccessAt: number | null;
  now?: number;
  estimatedCoordinates?: [number, number] | null;
  lastUploadedCoordinates?: [number, number] | null;
  heartbeatMs?: number;
  movementMeters?: number;
  movementMinIntervalMs?: number;
}

export function getLocationUploadReason({
  selectedChanged,
  lastUploadSuccessAt,
  now = Date.now(),
  estimatedCoordinates = null,
  lastUploadedCoordinates = null,
  heartbeatMs = BLE_HEARTBEAT_MS,
  movementMeters = BLE_MOVEMENT_UPLOAD_METERS,
  movementMinIntervalMs = BLE_MOVEMENT_UPLOAD_MIN_INTERVAL_MS,
}: LocationUploadDecision): LocationUploadReason | null {
  if (lastUploadSuccessAt == null) return "first-fix";
  if (selectedChanged) return "selected-change";

  const elapsed = now - lastUploadSuccessAt;
  if (elapsed >= heartbeatMs) return "heartbeat";
  if (
    elapsed >= movementMinIntervalMs &&
    estimatedCoordinates &&
    lastUploadedCoordinates &&
    distanceBetweenCoordinatesMeters(
      lastUploadedCoordinates,
      estimatedCoordinates
    ) >= movementMeters
  ) {
    return "movement";
  }
  return null;
}

export function shouldUploadLocation(
  selectedChanged: boolean,
  lastUploadSuccessAt: number | null,
  now = Date.now(),
  heartbeatMs = BLE_HEARTBEAT_MS
): boolean {
  return Boolean(
    getLocationUploadReason({
      selectedChanged,
      lastUploadSuccessAt,
      now,
      heartbeatMs,
    })
  );
}

export function createLocationFix(
  selectedBeaconId: string,
  observations: BeaconObservation[],
  observedAt = Date.now(),
  uploadReason?: LocationUploadReason,
  place: Pick<LocationFix, "floor" | "room"> = {},
  staleAfterMs?: number
): LocationFix {
  return {
    selectedBeaconId,
    observations: pruneStaleObservations(observations, observedAt, staleAfterMs),
    observedAt,
    ...place,
    ...(uploadReason ? { uploadReason } : {}),
  };
}

export function latestLocationFix(
  ...fixes: (LocationFix | null | undefined)[]
): LocationFix | null {
  return (
    fixes
      .filter((fix): fix is LocationFix => Boolean(fix))
      .sort((a, b) => b.observedAt - a.observedAt)[0] ?? null
  );
}
