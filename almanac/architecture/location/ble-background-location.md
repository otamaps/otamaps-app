---
title: "BLE Background Location"
summary: "BLE background location keeps OtaMaps beacon scanning and live location uploads running through one process-wide tracking runtime used by foreground hooks, Android foreground service work, iOS restoration, settings, and diagnostics."
topics: [architecture, location, ble, mobile, permissions, observability]
sources:
  - id: scanner
    type: file
    path: components/functions/bleScanner.tsx
  - id: runtime
    type: file
    path: lib/bleTrackingRuntime.ts
  - id: core
    type: file
    path: lib/bleTrackingCore.ts
  - id: floor
    type: file
    path: lib/bleFloorCore.ts
  - id: room-prints
    type: file
    path: lib/roomPrints.ts
  - id: friend-sharing
    type: file
    path: lib/friendSharing.ts
  - id: types
    type: file
    path: lib/bleTrackingTypes.ts
  - id: location-service
    type: file
    path: lib/bleLocationService.ts
  - id: user-preferences
    type: file
    path: lib/userPreferences.ts
  - id: estimator
    type: file
    path: lib/blePositionEstimator.ts
  - id: catalog-cache
    type: file
    path: lib/bleBeaconCatalog.ts
  - id: permissions
    type: file
    path: lib/blePermissions.ts
  - id: background-task
    type: file
    path: lib/bleBackgroundTask.ts
  - id: sentry-runtime
    type: file
    path: lib/sentry.ts
  - id: background-manager
    type: file
    path: lib/bleBackgroundManager.ts
  - id: notifee-plugin
    type: file
    path: plugins/withNotifeeAndroid.js
  - id: root-layout
    type: file
    path: app/_layout.tsx
  - id: debug-screen
    type: file
    path: app/(app)/debug/ble.tsx
  - id: app-config
    type: file
    path: app.json
---

# BLE Background Location

BLE background location is the runtime path that keeps OtaMaps' [BLE beacon](../../concepts/location/ble-beacons-and-location) estimate fresh while the app is foregrounded, running an Android foreground service, or restored by iOS Core Bluetooth. The active design has one process-wide tracking runtime in `lib/bleTrackingRuntime.ts`; foreground React code observes it through `useBLEScanner`, Android and iOS background entrypoints start it with platform-specific modes, and uploads go through `BLELocationService.updateLocationFix` [@runtime] [@scanner] [@background-task] [@location-service]. This shape matters because changing a screen hook must not create a second `BleManager`, and changing background behavior must preserve Android foreground-service and iOS restoration constraints.

## Entrypoints

The foreground map-facing hook is now read-only. `useBLEScanner` subscribes to the shared tracking snapshot, exposes current room, diagnostics, fresh beacon observations, and a force-upload action, and its comment states that mounting or unmounting the hook never creates or destroys a `BleManager` [@scanner]. Foreground scanning is started by root-layout lifecycle code with `startForegroundTracking`, not by the hook itself [@root-layout] [@runtime].

Background scanning starts through `startBLEBackgroundService`. The root layout imports `lib/bleBackgroundTask` as its first import, then checks Supabase session state and the saved consent flag; signed-in users with background tracking enabled get the background service, while signed-in users without background consent get foreground tracking only while the app is active [@root-layout] [@background-manager]. Auth events follow the same boundary: sign-in resynchronizes tracking and sign-out stops BLE tracking for sign-out, clears pending background work, and clears background consent [@root-layout] [@background-manager].

## Android Flow

Android background BLE uses Notifee only to host a foreground-service runner. `bleBackgroundTask` registers one Notifee foreground service at module load time; the runner calls `startTrackingRuntime("android-background")` and keeps the service alive when Bluetooth is temporarily off so the runtime's Bluetooth state subscription can resume scanning later [@background-task] [@runtime]. The manager starts Android background tracking only from an active app state, because the code records that modern Android forbids ordinary foreground-service launches while the app is already backgrounded [@background-manager].

The Android notification is a low-importance persistent Notifee notification with `asForegroundService: true` and the connected-device foreground-service type [@background-manager]. The custom Expo config plugin declares Notifee's `app.notifee.core.ForegroundService` with `android:foregroundServiceType="connectedDevice"` and `android:stopWithTask="false"`, adds foreground-service, connected-device foreground-service, Bluetooth scan, and max-SDK-30 background-location manifest permissions, and caps legacy Bluetooth permissions at SDK 30 [@notifee-plugin]. `app.json` also declares foreground service, connected-device foreground service, Bluetooth, and location permissions [@app-config].

Android permission checks are API-specific. `hasBleTrackingPermissions(true)` requires fine location, Android 12+ scan/connect permissions, and background location only on Android 10 and 11; Android 12+ relies on Nearby Devices permissions instead of background location for this check [@permissions]. `requestBleTrackingPermissions(true)` can run only while the app is active, requests foreground Bluetooth/location permissions first, and asks Expo Location for background permission only on Android API 29 and 30 [@permissions].

## iOS Flow

iOS background BLE uses Core Bluetooth state restoration rather than a Notifee foreground service. The shared runtime creates an iOS `BleManager` with `restoreStateIdentifier: "otamaps-ble-central-v1"` and resumes iOS background tracking from the restore callback only when the user has consented and a Supabase session exists [@runtime]. `bleBackgroundTask` calls `initializeIOSStateRestoration()` at module load time on iOS so that restoration-capable manager can exist early enough for a background relaunch [@background-task].

### Being woken by the beacons

Core Bluetooth reports each beacon once per background scan, so a phone that goes on hearing the same ones is not woken again. The local module `modules/beacon-wake` therefore has iOS watch for the iBeacon signal as well: the school's UUID (the same as the service UUID, major 1), and up to 19 single beacons, whose minor is their `ble_id`. `lib/beaconWakeCore.ts` picks the heard one and those nearest to it, and they are picked anew whenever the selected beacon changes. Going in or out of any of them starts the shared scan again, which sends a fresh place. The module never scans itself.

- It needs the "Always" location permission with exact location. It is asked for after the student has turned background location on. A no leaves the Bluetooth path as it was.
- iOS goes on watching after the app is closed, so stopping background tracking has to stop it by name (`stopBeaconWake`).
- It is off in the store app until the beacons on the walls send the signal: see `isEnabled` in `lib/beaconWake.ts`.

React Native used to start only when a window opened, and iOS opens none when it starts a closed app in the background. `plugins/withIosSceneLifecycle.js` now starts it without one, in release builds and only while background tracking is on, and hands the contents to the window when the user opens the app.

## Scan Filter, Mode And Renewal

iOS always scans with the OtaMaps service UUID. Android has two scans, and the runtime swaps them when the app goes in or out of sight [@runtime]:

| Android | Filter | Mode | A beacon is dropped after |
| --- | --- | --- | --- |
| App in view | none, parsed in JavaScript | balanced | 15 s |
| Background location on, app out of view | OtaMaps service UUID | low power | 45 s |

The filter is what keeps a scan alive with the screen off: Android stops one without it, so a phone in a pocket used to hear nothing while its notification said it was looking. The scan in view stays without one, because an earlier version found filtering unreliable on some phones. The filtered scan has not been tried on enough Android models yet.

Android also moves a scan that has run for long aside without an error. The runtime starts it anew every eight minutes. A scan that fails is tried again after 30 seconds, then at doubling intervals up to ten minutes, and at once when the app is opened.

The Expo BLE plugin is configured with `isBackgroundEnabled: true` and only the `central` background mode, matching the runtime's Core Bluetooth central role [@app-config].

## Selection, Upload, And Retry

Beacon parsing and selection are deterministic and isolated from React. `parseBeaconAdvertisement` accepts advertisements that carry the OtaMaps service UUID or service data, rejects missing or weak RSSI values below `BLE_RSSI_THRESHOLD`, decodes beacon ids from service data or manufacturer data, and rejects empty, `none`, overlong, or control-character payloads [@core] [@types]. Signals down to -95 dBm are also kept, for the floor only [@floor] [@runtime].

`BeaconSelectionEngine` first picks the floor, then the beacon on it [@core]:

- **Floor.** Each floor is scored by its three best-heard beacons together, and one that is missing counts as unheard. When rooms have been recorded (`RoomPrint`), the phone's signals are compared with them first, and the count decides only when no floor's best room is clearly the likest, or when the rooms to compare with are all on one floor, so a place is recorded together with the rooms above and below it [@floor]. Another floor has to lead for eight seconds.
- **Beacon.** The strongest on the chosen floor. Another takes over once it has been 3 dB stronger and then stayed ahead for ten seconds. When none on the floor is near enough, one from another floor gives the position, and the floor stays the chosen one.
- **At first.** For three seconds after the first signal both follow the strongest at once, and nothing is uploaded.
- **iOS in the background** decides at once, with the older rule of 6 dB or three readings, as iOS wakes the app only for seconds.

A beacon that is not in the catalogue is passed over while a known one is heard. Alone it is still selected, which is what makes the catalogue look it up.

Rooms are recorded in Minä, under Hallinta, on the page "Huoneiden mittaus" (`app/(app)/me/admin/room-prints.tsx`). A recording is kept on that phone and used at once. The share button gives the text for `lib/roomPrints.json`, which ships with the app and is empty until then [@room-prints].

The runtime now separates local estimate cadence from upload cadence. It ticks every five seconds while a beacon is heard, and not at all otherwise. Every tick prunes stale observations, reselects the anchor, builds a `LocationFix`, estimates local coordinates from the currently cached catalog, and updates the snapshot before deciding whether to upload [@runtime] [@location-service] [@estimator]. Uploads happen on the first valid fix, when the beacon or the floor is another than the one last sent (at most every 20 seconds, except in the iOS background), after the two-minute `BLE_HEARTBEAT_MS` interval, or when the estimated coordinate has moved at least eight metres and at least 30 seconds have passed since the last successful upload [@core] [@types] [@runtime].

`BLELocationService.updateLocationFix` refreshes a near-expiry Supabase session before upload, resolves all observed beacon ids through a shared `BeaconCatalogCache`, estimates position from the selected anchor and neighboring observations, and then chooses writes from the saved privacy purposes [@location-service] [@catalog-cache] [@estimator] [@user-preferences]. Friend-location consent upserts the identified live `locations` row on `user_id` with blended `x` and `y` coordinates, the chosen floor, radius, and the beacons heard on that floor, because friends' phones name the room after the strongest beacon in the row; anonymous-analytics consent inserts a coarse `anonymous_crowd_samples` row without user id, exact coordinates, class, or beacon ids [@location-service]. The older `uploadLocation`, history, room, and cleanup helpers still target `user_locations` and related views, but the active tracking runtime uses `updateLocationFix` and the consent-gated live/crowd write path [@location-service].

Offline and failed uploads are latest-only, and an upload is given up after 30 seconds, as React Native on Android sets no limit of its own. The runtime stores one pending fix under `ble_pending_location_fix_v1`, coalesces queued and pending fixes by `observedAt`, retries after connectivity returns or a short failure backoff expires, and records sanitized diagnostics such as last upload attempt, last success, pending upload state, and last error [@runtime]. The BLE diagnostics route reads the same runtime snapshot and permission snapshot, so debug screens show the actual runtime state instead of creating their own scanner [@debug-screen] [@scanner].

## Consent And Storage Boundaries

Background tracking consent is explicit and versioned. `BLE_BACKGROUND_CONSENT_KEY` is `ble_background_consent_v1`; `getBackgroundTrackingConsent()` hydrates it, `setBackgroundTrackingConsent()` writes `"true"` or `"false"`, and `startTrackingRuntime` blocks background modes with `consent_required` when it is absent or false [@runtime]. `turnOnBackgroundLocation()` is the one way to turn it on after onboarding: it saves the account's consent, starts the scan, and undoes both when either fails. Settings use it, and so does the question asked after accepting a friend and from a row on the map and the Kaverit tab. The question goes only to someone who shares their place, and only until they have answered [@friend-sharing]. Settings initialize their background switch to false before reading `isBLEBackgroundEnabled()`, and the manager clears consent when background tracking is stopped or the user signs out [@background-manager].

The runtime also persists `ble_tracking_snapshot_v1` for diagnostics and latest displayed state, at once when the place changes and otherwise at most once a minute. The snapshot keeps its last position for good and is stamped anew on every tick, so its own time says nothing about the position's age: `diagnostics.lastEstimateAt` does, and the map draws a position only while `isPositionCurrent()` accepts that time, which is five minutes [@core] [@scanner]. The location service persists the beacon catalog under `ble_beacon_catalog_v2` with a one-day timestamp [@runtime] [@location-service]. Snapshot persistence, hydration, device-scan callback, foreground-service, iOS restoration, and non-routine upload failures are reported through the shared [mobile observability](../runtime/mobile-observability) helpers without changing the runtime's local retry and diagnostic state [@runtime] [@background-task] [@sentry-runtime]. `BeaconCatalogCache` is single-flight for full refreshes and missing-id fetches, so multiple runtime callers can share one catalog refresh instead of issuing duplicate Supabase reads [@catalog-cache]. The exact cache keys are cataloged in [client caches](../../reference/storage/client-caches).

## Operational Constraints

The file-level comment in `bleBackgroundTask` says it must be the first import in `app/_layout.tsx`, and the root layout follows that rule [@background-task] [@root-layout]. Moving that import below components that can display foreground-service notifications risks Notifee registration happening too late. This constraint is recorded as the [background BLE via Notifee](../../decisions/mobile/background-ble-via-notifee) decision.

Future BLE work should preserve the single-runtime invariant. Foreground UI, Android background work, iOS restoration, upload retry, and diagnostics all depend on the same snapshot and `BleManager` ownership [@runtime] [@scanner] [@background-task]. Creating a second long-lived scanner in a screen or restoring the older per-hook scanner design would split beacon selection, upload cadence, and consent state across competing owners.
