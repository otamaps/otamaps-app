import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo, { NetInfoSubscription } from "@react-native-community/netinfo";
import { AppState, Platform, Settings } from "react-native";
import {
  BleErrorCode,
  BleManager,
  Device,
  ScanMode,
  State as BleState,
  Subscription,
} from "react-native-ble-plx";
import { onWokenByBeacon, stopBeaconWake, watchBeaconsAround } from "./beaconWake";
import { BLELocationService } from "./bleLocationService";
import {
  getBlePermissionSnapshot,
  hasBleTrackingPermissions,
} from "./blePermissions";
import { BLE_FLOOR_RSSI_THRESHOLD } from "./bleFloorCore";
import {
  BeaconSelectionEngine,
  createLocationFix,
  getLocationUploadReason,
  latestLocationFix,
  parseBeaconAdvertisement,
  pruneStaleObservations,
  smoothBeaconObservation,
  SelectionResult,
} from "./bleTrackingCore";
import { normalizeFloor } from "./blePositionEstimator";
import {
  BLE_BEACON_STALE_MS,
  BLE_BEACON_STALE_SCREEN_OFF_MS,
  BLE_CHANGE_UPLOAD_MIN_INTERVAL_MS,
  BLE_HEARTBEAT_MS,
  BLE_MOVEMENT_UPLOAD_MIN_INTERVAL_MS,
  BLE_RSSI_THRESHOLD,
  BeaconObservation,
  BleTrackingSnapshot,
  LocationFix,
  LocationUpdateResult,
  LocationUploadReason,
  OTAMAPS_BEACON_NAME,
  OTAMAPS_SERVICE_UUID,
  PositionEstimate,
  StartTrackingResult,
  TrackingDiagnostics,
  TrackingRuntimeMode,
} from "./bleTrackingTypes";
import { getRoomPrints, loadRoomPrints } from "./roomPrints";
import { supabase } from "./supabase";
import { reportHandledError, reportHandledMessage } from "./sentry";

export const BLE_BACKGROUND_CONSENT_KEY = "ble_background_consent_v1";
const BLE_SNAPSHOT_KEY = "ble_tracking_snapshot_v1";
const BLE_PENDING_FIX_KEY = "ble_pending_location_fix_v1";
/**
 * What is saved is read once, at the next start of the app, to show a place
 * at once. Every two seconds was thousands of writes in a school day.
 */
const SNAPSHOT_PERSIST_THROTTLE_MS = 60_000;
const FAILED_UPLOAD_RETRY_MS = 30_000;
/**
 * React Native on Android sets no time limit of its own. A request that never
 * came back held up every later one, and friends saw an old place until the
 * app was restarted.
 */
const UPLOAD_TIMEOUT_MS = 30_000;
const TICK_MS = 5_000;
/** Just past the engine's settling time, so the first place is not a guess. */
const FIRST_TICK_MS = 3_200;
/**
 * Android moves a scan that has run for long aside without an error, and then
 * it hears only what other apps scan for: after 30 minutes on Android 11, and
 * after 10 on Android 14. Starting anew resets the clock.
 */
const ANDROID_SCAN_RENEW_MS = 8 * 60_000;
const SCAN_RETRY_MIN_MS = 30_000;
const SCAN_RETRY_MAX_MS = 10 * 60_000;

const initialDiagnostics: TrackingDiagnostics = {
  mode: "stopped",
  status: "stopped",
  consent: false,
  bluetoothState: "Unknown",
  permissions: {},
  serviceStartedAt: null,
  lastScanAt: null,
  lastBeaconId: null,
  lastBeaconRssi: null,
  selectedBeaconId: null,
  estimationMethod: null,
  contributingBeaconCount: 0,
  lastEstimateAt: null,
  lastUploadAttemptAt: null,
  lastUploadSuccessAt: null,
  lastUploadReason: null,
  pendingUpload: false,
  lastError: null,
};

let snapshot: BleTrackingSnapshot = {
  diagnostics: { ...initialDiagnostics },
  beacons: [],
  currentRoom: null,
  coordinates: null,
  floor: null,
  radius: 50,
  lastUpdated: 0,
};

let manager: BleManager | null = null;
let stateSubscription: Subscription | null = null;
let scanActive = false;
/** Tells the callback of the running scan from that of one already replaced. */
let scanGeneration = 0;
let scanIsForScreenOff = false;
let scanRenewTimer: ReturnType<typeof setInterval> | null = null;
let scanRetryTimer: ReturnType<typeof setTimeout> | null = null;
let scanRetryDelay = SCAN_RETRY_MIN_MS;
let appStateSubscription: { remove: () => void } | null = null;
let runtimeTimer: ReturnType<typeof setInterval> | null = null;
let firstTickTimer: ReturnType<typeof setTimeout> | null = null;
let currentMode: TrackingRuntimeMode = "stopped";

// Read via NSUserDefaults by applicationWillTerminate in ios/OtaMaps/AppDelegate.swift
// (also applied by plugins/withIosForceQuitNotification.js on a future `expo prebuild`)
// to decide whether to warn the user that force-quitting stops background tracking.
const IOS_BACKGROUND_TRACKING_ACTIVE_KEY = "otamaps_background_tracking_active";

function syncIosForceQuitWarning(active: boolean): void {
  if (Platform.OS !== "ios") return;
  Settings.set({ [IOS_BACKGROUND_TRACKING_ACTIVE_KEY]: active });
}
let hydrated = false;
let hydrationPromise: Promise<void> | null = null;
let pendingFix: LocationFix | null = null;
let queuedFix: LocationFix | null = null;
let uploadInFlight = false;
let trackingGeneration = 0;
let discardPendingAfterStop = false;
let lastPersistedAt = 0;
let persistenceTimer: ReturnType<typeof setTimeout> | null = null;
let persistenceChain = Promise.resolve();
let networkSubscription: NetInfoSubscription | null = null;
let networkConnected: boolean | null = null;
let retryAfter = 0;
let lastUploadedCoordinates: [number, number] | null = null;
let lastAutomaticUploadScheduledAt = 0;
/** The beacon and floor last sent, to tell a change from a flicker and back. */
let lastScheduledPlace: string | null = null;
/** The beacon and floor that `snapshot.currentRoom` was last asked for. */
let namedPlace: string | null = null;
const observations = new Map<string, BeaconObservation>();
/** As above, and also the signals too faint to be a position by. */
const heard = new Map<string, BeaconObservation>();
const selection = new BeaconSelectionEngine();
const listeners = new Set<(value: BleTrackingSnapshot) => void>();
const readingListeners = new Set<(value: BeaconObservation) => void>();

function sanitizeError(error: unknown): string {
  if (error instanceof Error) return error.message.slice(0, 240);
  if (typeof error === "string") return error.slice(0, 240);
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message.slice(0, 240);
  }
  return "Unknown BLE tracking error";
}

function cloneSnapshot(): BleTrackingSnapshot {
  return {
    ...snapshot,
    diagnostics: {
      ...snapshot.diagnostics,
      permissions: { ...snapshot.diagnostics.permissions },
    },
    beacons: snapshot.beacons.map((beacon) => ({ ...beacon })),
    coordinates: snapshot.coordinates ? [...snapshot.coordinates] : null,
  };
}

function queueSnapshotPersistence(immediate = false): void {
  const persist = () => {
    persistenceTimer = null;
    lastPersistedAt = Date.now();
    const value = JSON.stringify(snapshot);
    persistenceChain = persistenceChain
      .then(() => AsyncStorage.setItem(BLE_SNAPSHOT_KEY, value))
      .catch((error) => {
        reportHandledError(error, {
          area: "ble.background",
          operation: "persist_snapshot",
          level: "warning",
        });
        console.warn("BLE snapshot persistence failed", error);
      });
  };

  if (immediate || Date.now() - lastPersistedAt >= SNAPSHOT_PERSIST_THROTTLE_MS) {
    if (persistenceTimer) clearTimeout(persistenceTimer);
    persist();
  } else if (!persistenceTimer) {
    persistenceTimer = setTimeout(
      persist,
      SNAPSHOT_PERSIST_THROTTLE_MS - (Date.now() - lastPersistedAt)
    );
  }
}

function emitSnapshot(immediate = false): void {
  snapshot = {
    ...snapshot,
    beacons: pruneStaleObservations(observations.values(), Date.now(), staleAfterMs()),
    lastUpdated: Date.now(),
  };
  if (listeners.size > 0) {
    const value = cloneSnapshot();
    for (const listener of listeners) listener(value);
  }
  queueSnapshotPersistence(immediate);
}

async function hydrate(): Promise<void> {
  if (hydrated) return;
  if (hydrationPromise) return hydrationPromise;
  hydrationPromise = (async () => {
    try {
      const [snapshotRaw, pendingRaw, consentRaw] = await Promise.all([
        AsyncStorage.getItem(BLE_SNAPSHOT_KEY),
        AsyncStorage.getItem(BLE_PENDING_FIX_KEY),
        AsyncStorage.getItem(BLE_BACKGROUND_CONSENT_KEY),
      ]);
      if (snapshotRaw) {
        const stored = JSON.parse(snapshotRaw) as BleTrackingSnapshot;
        if (stored?.diagnostics) {
          snapshot = {
            ...snapshot,
            ...stored,
            diagnostics: {
              ...initialDiagnostics,
              ...stored.diagnostics,
              mode: "stopped",
              status: "stopped",
              consent: consentRaw === "true",
            },
          };
        }
      } else {
        snapshot.diagnostics.consent = consentRaw === "true";
      }
      if (pendingRaw) {
        pendingFix = JSON.parse(pendingRaw) as LocationFix;
        snapshot.diagnostics.pendingUpload = true;
      }
    } catch (error) {
      snapshot.diagnostics.lastError = sanitizeError(error);
      reportHandledError(error, {
        area: "ble.background",
        operation: "hydrate_tracking_state",
        level: "warning",
      });
    } finally {
      hydrated = true;
      hydrationPromise = null;
    }
  })();
  return hydrationPromise;
}

export async function getBackgroundTrackingConsent(): Promise<boolean> {
  await hydrate();
  return snapshot.diagnostics.consent;
}

export async function setBackgroundTrackingConsent(
  enabled: boolean
): Promise<void> {
  await hydrate();
  snapshot.diagnostics.consent = enabled;
  await AsyncStorage.setItem(
    BLE_BACKGROUND_CONSENT_KEY,
    enabled ? "true" : "false"
  );
  if (!enabled) stopBeaconWake();
  emitSnapshot(true);
}

async function hasSession(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  return Boolean(data.session);
}

function ensureManager(): BleManager {
  if (manager) return manager;
  manager =
    Platform.OS === "ios"
      ? new BleManager({
          restoreStateIdentifier: "otamaps-ble-central-v1",
          restoreStateFunction: (restoredState) => {
            if (restoredState) {
              void resumeIOSRestoredTracking();
            }
          },
        })
      : new BleManager();
  return manager;
}

async function resumeIOSRestoredTracking(): Promise<void> {
  await hydrate();
  if (
    Platform.OS !== "ios" ||
    !snapshot.diagnostics.consent ||
    !(await hasSession())
  ) {
    return;
  }
  await startTrackingRuntime("ios-background");
}

export async function initializeIOSStateRestoration(): Promise<void> {
  if (Platform.OS !== "ios") return;
  onWokenByBeacon(() => {
    handleBeaconWake().catch((error) => {
      reportHandledError(error, { area: "ble.background", operation: "beacon_wake" });
    });
  });
  await hydrate();
  if (snapshot.diagnostics.consent) ensureManager();
}

/**
 * iOS says that the phone has come near a beacon, or gone from one. In the
 * background it names each beacon once per scan, so a new scan is what tells
 * how strong they are now.
 */
async function handleBeaconWake(): Promise<void> {
  await hydrate();
  if (!snapshot.diagnostics.consent) {
    stopBeaconWake();
    return;
  }
  // Can also be a sign-in that could not be renewed without a connection, so
  // the next wake is left to try again. Signing out stops them itself.
  if (!(await hasSession())) return;
  if (currentMode === "ios-background" && scanActive) restartScan();
  else await startTrackingRuntime("ios-background");
}

/**
 * Android with the app out of sight. Only a scan with a filter goes on once
 * the screen is off, so there it needs one: without it a phone in a pocket
 * heard nothing at all, while its notification said it was looking. In sight
 * the app filters for itself, as some phones have missed beacons with it.
 */
function isScreenOffScan(): boolean {
  return (
    Platform.OS === "android" &&
    currentMode === "android-background" &&
    AppState.currentState !== "active"
  );
}

/** iOS wakes the app for a few seconds in the background, then stops it. */
function isBriefWake(): boolean {
  return currentMode === "ios-background" && AppState.currentState !== "active";
}

function staleAfterMs(): number {
  return isScreenOffScan() ? BLE_BEACON_STALE_SCREEN_OFF_MS : BLE_BEACON_STALE_MS;
}

function startScan(): void {
  if (!manager || scanActive || currentMode === "stopped") return;
  if (scanRetryTimer) clearTimeout(scanRetryTimer);
  scanRetryTimer = null;
  scanActive = true;
  scanIsForScreenOff = isScreenOffScan();
  const generation = ++scanGeneration;
  snapshot.diagnostics.status = "scanning";
  snapshot.diagnostics.lastError = null;
  emitSnapshot(true);

  const started = manager.startDeviceScan(
    // Not on Android, where this looks only in the list of services. The
    // beacons have their UUID in the service data and list none, so it never
    // heard one. iOS finds them by it all the same.
    Platform.OS === "ios" ? [OTAMAPS_SERVICE_UUID] : null,
    {
      allowDuplicates: true,
      ...(Platform.OS === "android"
        ? { scanMode: scanIsForScreenOff ? ScanMode.LowPower : ScanMode.Balanced }
        : {}),
      // Either one is enough. From patches/react-native-ble-plx: a build
      // without it scans with no filter, and hears nothing once the screen is
      // off, but does not fail.
      ...(scanIsForScreenOff
        ? {
            serviceDataUUIDs: [OTAMAPS_SERVICE_UUID],
            deviceNames: [OTAMAPS_BEACON_NAME],
          }
        : {}),
    },
    (error, device) => {
      if (generation !== scanGeneration) return;
      if (error) {
        scanActive = false;
        if (error.errorCode === BleErrorCode.BluetoothPoweredOff) {
          handleBluetoothState(BleState.PoweredOff);
          emitSnapshot(true);
          return;
        }
        if (
          error.errorCode === BleErrorCode.OperationCancelled ||
          error.errorCode === BleErrorCode.BluetoothManagerDestroyed
        ) {
          return;
        }
        handleScanFailure(error);
        return;
      }
      if (device) handleDevice(device);
    }
  );
  started.catch((error) => {
    if (generation === scanGeneration) handleScanFailure(error);
  });
}

function handleScanFailure(error: unknown): void {
  scanActive = false;
  snapshot.diagnostics.status = "error";
  snapshot.diagnostics.lastError = sanitizeError(error);
  // Once per run of failures: the retries would otherwise report the same one
  // again and again.
  if (scanRetryDelay === SCAN_RETRY_MIN_MS) {
    reportHandledError(error, {
      area: "ble.scan",
      operation: "device_scan_callback",
    });
  }
  scheduleScanRetry();
  emitSnapshot(true);
}

function restartScan(): void {
  if (!manager || currentMode === "stopped") return;
  // Nothing to stop after a failure, which is no matter.
  manager.stopDeviceScan().catch(() => undefined);
  scanActive = false;
  startScan();
}

/** Nothing else starts a failed scan again while the app is out of sight. */
function scheduleScanRetry(): void {
  if (scanRetryTimer) clearTimeout(scanRetryTimer);
  scanRetryTimer = setTimeout(() => {
    scanRetryTimer = null;
    if (snapshot.diagnostics.status === "error") restartScan();
  }, scanRetryDelay);
  scanRetryDelay = Math.min(scanRetryDelay * 2, SCAN_RETRY_MAX_MS);
}

function handleAppStateChange(): void {
  if (Platform.OS !== "android" || currentMode === "stopped") return;
  if (snapshot.diagnostics.status === "error") {
    if (AppState.currentState === "active") restartScan();
    return;
  }
  if (scanActive && scanIsForScreenOff !== isScreenOffScan()) restartScan();
}

function handleBluetoothState(state: BleState): void {
  snapshot.diagnostics.bluetoothState = state;
  if (state === BleState.PoweredOn && currentMode !== "stopped") {
    snapshot.diagnostics.status = "starting";
    emitSnapshot();
    startScan();
    return;
  }

  if (state === BleState.PoweredOff) {
    scanActive = false;
    snapshot.diagnostics.status = "blocked";
    snapshot.diagnostics.lastError = "bluetooth_off";
  } else if (state === BleState.Unauthorized) {
    scanActive = false;
    snapshot.diagnostics.status = "blocked";
    snapshot.diagnostics.lastError = "permission_denied";
  }
  emitSnapshot(true);
}

function applyPositionEstimate(
  estimate: PositionEstimate,
  observedAt: number
): void {
  snapshot.coordinates = [...estimate.coordinates];
  snapshot.floor = estimate.floor
    ? Number.parseInt(estimate.floor, 10)
    : null;
  snapshot.radius = estimate.radius;
  snapshot.diagnostics.estimationMethod = estimate.method;
  snapshot.diagnostics.contributingBeaconCount =
    estimate.contributorIds.length;
  snapshot.diagnostics.lastEstimateAt = observedAt;
}

/** Which place the selection says, with the floor and room it was told by. */
function locationFixFor(
  result: SelectionResult,
  active: BeaconObservation[],
  now: number,
  reason?: LocationUploadReason
): LocationFix | null {
  if (!result.selectedBeaconId) return null;
  return createLocationFix(
    result.selectedBeaconId,
    active,
    now,
    reason,
    {
      floor: result.floor,
      room: result.room
        ? { id: result.room.roomId, number: result.room.roomNumber }
        : null,
    },
    staleAfterMs()
  );
}

function placeKey(fix: LocationFix): string {
  return `${fix.selectedBeaconId}|${fix.floor ?? ""}`;
}

/**
 * Your own room follows the beacon, not the upload: it used to wait for the
 * server, and stayed at the last room for as long as there was none.
 */
function nameCurrentRoom(fix: LocationFix): void {
  const place = placeKey(fix);
  if (place === namedPlace) return;
  namedPlace = place;
  void BLELocationService.roomNumberFor(fix)
    .catch(() => null)
    .then((room) => {
      if (namedPlace !== place || currentMode === "stopped") return;
      snapshot.currentRoom = room;
      emitSnapshot();
    });
}

function selectPlace(active: BeaconObservation[], now: number): SelectionResult {
  const catalog = BLELocationService.peekBeaconCatalog();
  const result = selection.select(active, now, {
    heard: Array.from(heard.values()),
    // An empty catalogue knows no floors, and must not make every beacon a
    // stranger.
    floorOf:
      catalog.size > 0
        ? (id) => {
            const beacon = catalog.get(id);
            return beacon && normalizeFloor(beacon.floor);
          }
        : undefined,
    prints: getRoomPrints(),
    staleAfterMs: staleAfterMs(),
    quick: isBriefWake(),
  });
  snapshot.diagnostics.selectedBeaconId = result.selectedBeaconId;
  return result;
}

function scheduleAutomaticUpload(
  result: SelectionResult,
  active: BeaconObservation[],
  now: number,
  estimate: PositionEstimate | null = null
): void {
  const fix = locationFixFor(result, active, now);
  if (!fix || !result.settled) return;
  const place = placeKey(fix);
  const sinceScheduled = now - lastAutomaticUploadScheduledAt;
  const reason = getLocationUploadReason({
    // Against what was last sent, not the last signal: a change that came too
    // soon after another is still sent when its turn comes.
    selectedChanged:
      place !== lastScheduledPlace &&
      (isBriefWake() || sinceScheduled >= BLE_CHANGE_UPLOAD_MIN_INTERVAL_MS),
    lastUploadSuccessAt: snapshot.diagnostics.lastUploadSuccessAt,
    now,
    estimatedCoordinates: estimate?.coordinates,
    lastUploadedCoordinates,
  });
  if (!reason) return;
  if (
    reason !== "selected-change" &&
    (uploadInFlight || queuedFix || pendingFix) &&
    sinceScheduled < BLE_MOVEMENT_UPLOAD_MIN_INTERVAL_MS
  ) {
    return;
  }
  lastAutomaticUploadScheduledAt = now;
  lastScheduledPlace = place;
  scheduleUpload({ ...fix, uploadReason: reason });
}

function handleDevice(device: Device): void {
  const reading = parseBeaconAdvertisement(
    {
      name: device.name,
      localName: device.localName,
      serviceUUIDs: device.serviceUUIDs,
      serviceData: device.serviceData,
      manufacturerData: device.manufacturerData,
      rssi: device.rssi,
    },
    Date.now(),
    BLE_FLOOR_RSSI_THRESHOLD
  );
  if (!reading) return;
  scanRetryDelay = SCAN_RETRY_MIN_MS;
  for (const listener of readingListeners) listener(reading);
  heard.set(
    reading.id,
    smoothBeaconObservation(heard.get(reading.id), reading)
  );
  if (reading.rssi < BLE_RSSI_THRESHOLD) return;

  observations.set(
    reading.id,
    smoothBeaconObservation(observations.get(reading.id), reading)
  );
  snapshot.diagnostics.lastScanAt = reading.seenAt;
  snapshot.diagnostics.lastBeaconId = reading.id;
  snapshot.diagnostics.lastBeaconRssi = reading.rssi;
  startTicking();

  const active = pruneStaleObservations(
    observations.values(),
    reading.seenAt,
    staleAfterMs()
  );
  const result = selectPlace(active, reading.seenAt);
  emitSnapshot(result.changed);
  if (result.changed) {
    scheduleAutomaticUpload(result, active, reading.seenAt);
    if (currentMode === "ios-background") {
      watchBeaconsAround(result.selectedBeaconId, BLELocationService.peekBeaconCatalog());
    }
  }
}

/** Runs only while there is a beacon to hear, so not at home all evening. */
function startTicking(): void {
  if (runtimeTimer || currentMode === "stopped") return;
  runtimeTimer = setInterval(runtimeTick, TICK_MS);
  firstTickTimer = setTimeout(runtimeTick, FIRST_TICK_MS);
}

function stopTicking(): void {
  if (runtimeTimer) clearInterval(runtimeTimer);
  if (firstTickTimer) clearTimeout(firstTickTimer);
  runtimeTimer = null;
  firstTickTimer = null;
}

function runtimeTick(): void {
  const now = Date.now();
  for (const signals of [observations, heard]) {
    const fresh = new Set(
      pruneStaleObservations(signals.values(), now, staleAfterMs()).map(({ id }) => id)
    );
    for (const id of signals.keys()) if (!fresh.has(id)) signals.delete(id);
  }
  const active = Array.from(observations.values());

  const result = selectPlace(active, now);
  const fix = locationFixFor(result, active, now);
  if (!fix) {
    // Preserve the last uploaded location locally and in the database. The
    // cleared selectedBeaconId and aging upload timestamp communicate that the
    // location is now only a last-seen value, and heartbeats stop here.
    stopTicking();
    emitSnapshot(result.changed);
    return;
  }

  const estimate = BLELocationService.estimateLocationFixLocally(fix);
  if (estimate) applyPositionEstimate(estimate, now);
  nameCurrentRoom(fix);
  emitSnapshot(result.changed);
  scheduleAutomaticUpload(result, active, now, estimate);
}

function scheduleUpload(fix: LocationFix): void {
  if (currentMode === "stopped") return;
  queuedFix = latestLocationFix(queuedFix, fix);
  if (networkConnected === false || Date.now() < retryAfter) {
    const latest = latestLocationFix(pendingFix, queuedFix);
    queuedFix = null;
    if (latest) void persistPendingFix(latest);
    return;
  }
  if (!uploadInFlight) void drainUploadQueue();
}

async function persistPendingFix(fix: LocationFix): Promise<void> {
  pendingFix = latestLocationFix(pendingFix, fix);
  if (!pendingFix) return;
  snapshot.diagnostics.pendingUpload = true;
  await AsyncStorage.setItem(BLE_PENDING_FIX_KEY, JSON.stringify(pendingFix));
  emitSnapshot(true);
}

async function updateWithTimeLimit(fix: LocationFix): Promise<LocationUpdateResult> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<LocationUpdateResult>((resolve) => {
    timer = setTimeout(() => {
      // Cancelled too, not only given up on: arriving later it would put an
      // old place over a newer one.
      controller.abort();
      resolve({ success: false, error: "upload_timed_out" });
    }, UPLOAD_TIMEOUT_MS);
  });
  try {
    return await Promise.race([
      BLELocationService.updateLocationFix(fix, controller.signal),
      late,
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function drainUploadQueue(): Promise<void> {
  if (uploadInFlight) return;
  uploadInFlight = true;
  try {
    while (queuedFix || pendingFix) {
      const fix = latestLocationFix(queuedFix, pendingFix);
      queuedFix = null;
      pendingFix = null;
      if (!fix) break;

      if (networkConnected === false || Date.now() < retryAfter) {
        await persistPendingFix(fix);
        break;
      }

      snapshot.diagnostics.lastUploadAttemptAt = Date.now();
      emitSnapshot();
      const uploadGeneration = trackingGeneration;
      const result = await updateWithTimeLimit(fix);
      if (uploadGeneration !== trackingGeneration || currentMode === "stopped") {
        queuedFix = null;
        if (discardPendingAfterStop) {
          pendingFix = null;
        } else {
          pendingFix = fix;
          await AsyncStorage.setItem(BLE_PENDING_FIX_KEY, JSON.stringify(fix));
        }
        break;
      }
      if (!result.success) {
        retryAfter = Date.now() + FAILED_UPLOAD_RETRY_MS;
        pendingFix = latestLocationFix(queuedFix, fix);
        queuedFix = null;
        snapshot.diagnostics.lastError = result.error ?? "upload_failed";
        if (
          result.error !== "signed_out" &&
          result.error !== "upload_timed_out" &&
          result.error !== "selected_beacon_not_found" &&
          result.error !== "location_estimate_unavailable"
        ) {
          reportHandledMessage(
            `BLE location upload failed: ${result.error ?? "upload_failed"}`,
            {
              area: "ble.upload",
              operation: "update_location_fix",
              tags: {
                "ble.runtime_mode": currentMode,
                "ble.upload_reason": fix.uploadReason,
              },
            }
          );
        }
        if (pendingFix) await persistPendingFix(pendingFix);
        break;
      }

      retryAfter = 0;
      pendingFix = null;
      await AsyncStorage.removeItem(BLE_PENDING_FIX_KEY);
      snapshot.diagnostics.pendingUpload = false;
      snapshot.diagnostics.lastUploadSuccessAt = Date.now();
      snapshot.diagnostics.lastUploadReason = fix.uploadReason ?? "retry";
      snapshot.diagnostics.lastError = null;
      // You may have walked on while it was on its way, or it may be one kept
      // from before the network was lost.
      if (fix.observedAt >= (snapshot.diagnostics.lastEstimateAt ?? 0)) {
        if (namedPlace === null || namedPlace === placeKey(fix)) {
          snapshot.currentRoom = result.currentRoom ?? null;
        }
        if (result.estimate) {
          applyPositionEstimate(result.estimate, fix.observedAt);
        } else {
          snapshot.coordinates = result.coordinates ?? null;
          snapshot.floor = result.floor
            ? Number.parseInt(result.floor, 10)
            : null;
          snapshot.radius = result.radius ?? 50;
        }
      }
      lastUploadedCoordinates = result.coordinates
        ? [...result.coordinates]
        : null;
      emitSnapshot(true);
    }
  } finally {
    uploadInFlight = false;
    if (queuedFix) void drainUploadQueue();
  }
}

export async function startTrackingRuntime(
  mode: Exclude<TrackingRuntimeMode, "stopped">
): Promise<StartTrackingResult> {
  await hydrate();
  const background = mode !== "foreground";
  if (background && !snapshot.diagnostics.consent) {
    snapshot.diagnostics.status = "blocked";
    snapshot.diagnostics.lastError = "consent_required";
    emitSnapshot(true);
    return { success: false, reason: "consent_required" };
  }
  if (!(await hasSession())) {
    snapshot.diagnostics.status = "blocked";
    snapshot.diagnostics.lastError = "signed_out";
    emitSnapshot(true);
    return { success: false, reason: "signed_out" };
  }
  if (!(await hasBleTrackingPermissions(background))) {
    snapshot.diagnostics.status = "blocked";
    snapshot.diagnostics.lastError = "permission_denied";
    snapshot.diagnostics.permissions = await getBlePermissionSnapshot();
    emitSnapshot(true);
    return { success: false, reason: "permission_denied" };
  }

  if (
    currentMode === mode &&
    manager &&
    (snapshot.diagnostics.status === "starting" ||
      snapshot.diagnostics.status === "scanning")
  ) {
    return { success: true };
  }

  currentMode = mode;
  syncIosForceQuitWarning(mode === "ios-background");
  trackingGeneration += 1;
  discardPendingAfterStop = false;
  snapshot.diagnostics.mode = mode;
  snapshot.diagnostics.status = "starting";
  snapshot.diagnostics.serviceStartedAt ??= Date.now();
  snapshot.diagnostics.permissions = await getBlePermissionSnapshot();
  emitSnapshot(true);

  // Hydrate the local catalog before scanning. A stale or empty catalog starts
  // one background refresh, but scan callbacks and runtime ticks remain local.
  await Promise.all([BLELocationService.prepareBeaconCatalog(), loadRoomPrints()]);

  if (mode === "ios-background") {
    watchBeaconsAround(
      snapshot.diagnostics.selectedBeaconId,
      BLELocationService.peekBeaconCatalog()
    );
  }

  const bleManager = ensureManager();
  networkSubscription?.();
  networkSubscription = NetInfo.addEventListener((state) => {
    const wasConnected = networkConnected;
    networkConnected =
      state.isConnected !== false && state.isInternetReachable !== false;
    if (networkConnected && wasConnected === false) {
      retryAfter = 0;
      if (pendingFix && currentMode !== "stopped") scheduleUpload(pendingFix);
    }
  });
  stateSubscription?.remove();
  stateSubscription = bleManager.onStateChange(handleBluetoothState, true);
  let state: BleState;
  try {
    state = await bleManager.state();
  } catch (error) {
    snapshot.diagnostics.status = "error";
    snapshot.diagnostics.lastError = sanitizeError(error);
    reportHandledError(error, {
      area: "ble.state",
      operation: "read_bluetooth_state",
    });
    emitSnapshot(true);
    return { success: false, reason: "service_error" };
  }
  handleBluetoothState(state);

  if (Platform.OS === "android") {
    appStateSubscription ??= AppState.addEventListener("change", handleAppStateChange);
    scanRenewTimer ??= setInterval(() => {
      if (scanActive) restartScan();
    }, ANDROID_SCAN_RENEW_MS);
  }
  if (pendingFix) scheduleUpload(pendingFix);

  if (state === BleState.PoweredOff) {
    return { success: false, reason: "bluetooth_off" };
  }
  if (state === BleState.Unauthorized) {
    return { success: false, reason: "permission_denied" };
  }
  return { success: true };
}

async function stopRuntime(clearPending: boolean): Promise<void> {
  trackingGeneration += 1;
  discardPendingAfterStop = clearPending;
  stopTicking();
  if (scanRenewTimer) clearInterval(scanRenewTimer);
  scanRenewTimer = null;
  if (scanRetryTimer) clearTimeout(scanRetryTimer);
  scanRetryTimer = null;
  scanRetryDelay = SCAN_RETRY_MIN_MS;
  scanGeneration += 1;
  appStateSubscription?.remove();
  appStateSubscription = null;
  stateSubscription?.remove();
  stateSubscription = null;
  networkSubscription?.();
  networkSubscription = null;
  networkConnected = null;
  retryAfter = 0;
  if (manager) {
    if (scanActive) manager.stopDeviceScan();
    manager.destroy();
    manager = null;
  }
  scanActive = false;
  currentMode = "stopped";
  syncIosForceQuitWarning(false);
  observations.clear();
  heard.clear();
  selection.reset();
  lastScheduledPlace = null;
  namedPlace = null;
  queuedFix = null;
  snapshot = {
    ...snapshot,
    currentRoom: clearPending ? null : snapshot.currentRoom,
    coordinates: clearPending ? null : snapshot.coordinates,
    floor: clearPending ? null : snapshot.floor,
    beacons: [],
    diagnostics: {
      ...snapshot.diagnostics,
      mode: "stopped",
      status: "stopped",
      serviceStartedAt: null,
      selectedBeaconId: null,
      lastBeaconId: null,
      lastBeaconRssi: null,
      estimationMethod: clearPending
        ? null
        : snapshot.diagnostics.estimationMethod,
      contributingBeaconCount: clearPending
        ? 0
        : snapshot.diagnostics.contributingBeaconCount,
      lastEstimateAt: clearPending
        ? null
        : snapshot.diagnostics.lastEstimateAt,
      lastError: null,
    },
  };
  if (clearPending) {
    lastUploadedCoordinates = null;
    lastAutomaticUploadScheduledAt = 0;
    pendingFix = null;
    snapshot.diagnostics.pendingUpload = false;
    await AsyncStorage.removeItem(BLE_PENDING_FIX_KEY);
  }
  emitSnapshot(true);
}

export async function startForegroundTracking(): Promise<StartTrackingResult> {
  if (currentMode === "android-background" || currentMode === "ios-background") {
    return { success: true };
  }
  return startTrackingRuntime("foreground");
}

export async function stopForegroundTracking(): Promise<void> {
  if (currentMode === "foreground") await stopRuntime(false);
}

export async function stopAllTracking(clearPending = false): Promise<void> {
  await stopRuntime(clearPending);
}

export async function handleTrackingAppState(
  backgroundEnabled: boolean
): Promise<void> {
  if (AppState.currentState === "active") {
    if (!backgroundEnabled) await startForegroundTracking();
  } else if (!backgroundEnabled) {
    await stopForegroundTracking();
  }
}

export function getTrackingSnapshot(): BleTrackingSnapshot {
  return cloneSnapshot();
}

export async function hydrateTrackingSnapshot(): Promise<BleTrackingSnapshot> {
  await hydrate();
  return getTrackingSnapshot();
}

export function subscribeToTrackingSnapshot(
  listener: (value: BleTrackingSnapshot) => void
): () => void {
  listeners.add(listener);
  listener(getTrackingSnapshot());
  return () => listeners.delete(listener);
}

/** Every single signal, before any smoothing. For recording what a room hears. */
export function subscribeToBeaconReadings(
  listener: (value: BeaconObservation) => void
): () => void {
  readingListeners.add(listener);
  return () => readingListeners.delete(listener);
}

export async function forceUploadCurrentLocation(): Promise<boolean> {
  const now = Date.now();
  const active = pruneStaleObservations(observations.values(), now, staleAfterMs());
  const fix = locationFixFor(selectPlace(active, now), active, now, "manual");
  if (!fix) return false;
  scheduleUpload(fix);
  return true;
}

export function getHeartbeatIntervalMs(): number {
  return BLE_HEARTBEAT_MS;
}
