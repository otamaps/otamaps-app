---
title: "Test Coverage"
summary: "Test coverage records the repository's current validation wiring: lint is scripted, BLE, queue formatting, and lunch-shift tests have package scripts, broad app type-checking remains separate, and several helper tests exist without a package script."
topics: [reference, testing, ble, queue, lunch-shifts, development]
sources:
  - id: package-scripts
    type: file
    path: package.json
  - id: yarn-lock
    type: file
    path: yarn.lock
  - id: ble-core-test
    type: file
    path: tests/bleTrackingCore.test.cjs
  - id: ble-config-test
    type: file
    path: tests/bleConfig.test.mjs
  - id: network-errors-test
    type: file
    path: tests/networkErrors.test.cjs
  - id: message-thread-test
    type: file
    path: tests/messageThread.test.cjs
  - id: schedule-dates-test
    type: file
    path: tests/scheduleDates.test.cjs
  - id: lesson-label-test
    type: file
    path: tests/lessonLabels.test.cjs
  - id: lesson-labels
    type: file
    path: lib/wilma/lessonLabels.ts
  - id: shared-schedule-test
    type: file
    path: tests/sharedSchedule.test.cjs
  - id: schedule-sharing-schema-test
    type: file
    path: tests/scheduleSharingSchema.test.cjs
  - id: queue-formatting-test
    type: file
    path: tests/queueFormatting.test.cjs
  - id: queue-formatting-core
    type: file
    path: lib/queueFormattingCore.ts
  - id: canteen-menu-test
    type: file
    path: tests/canteenMenu.test.cjs
  - id: canteen-menu-core
    type: file
    path: lib/canteenMenuCore.ts
  - id: lunch-shift-test
    type: file
    path: tests/lunchShift.test.cjs
  - id: lunch-shift-core
    type: file
    path: lib/lunchShiftCore.ts
  - id: course-selection-grouping-test
    type: file
    path: tests/courseSelectionGrouping.test.cjs
  - id: friend-presence-test
    type: file
    path: tests/friendPresence.test.cjs
  - id: ble-core
    type: file
    path: lib/bleTrackingCore.ts
  - id: ble-types
    type: file
    path: lib/bleTrackingTypes.ts
  - id: ble-estimator
    type: file
    path: lib/blePositionEstimator.ts
  - id: ble-catalog
    type: file
    path: lib/bleBeaconCatalog.ts
---

# Test Coverage

Test coverage for OtaMaps is split between package-wired validation and helper tests. `package.json` declares Yarn 1 as the package manager, the repository commits `yarn.lock`, and the manifest defines Expo start helpers, reset, platform helpers, `lint`, `test:ble`, `test:queue`, `test:lunch-shifts` and one `test:*` script for each other tested helper; it still does not define a generic `test` script or a `typecheck` script [@package-scripts] [@yarn-lock]. The BLE script compiles the tracking core, tracking types, position estimator, and catalog cache into `.expo/ble-test-build` with TypeScript `node16` module settings, then runs Node's built-in test runner against the core, estimator, cache, and native-config tests [@package-scripts] [@ble-core-test] [@ble-config-test]. The queue script compiles `lib/queueFormattingCore.ts` into `.expo/queue-test-build` and runs `tests/queueFormatting.test.cjs`, so queue reporting-window copy, slot text, stale-reading elapsed-time copy, config coercion, and canteen-report error classification are package-wired checks [@package-scripts] [@queue-formatting-core] [@queue-formatting-test]. The lunch-shift script compiles `lib/lunchShiftCore.ts` into `.expo/lunch-shift-test-build` and runs `tests/lunchShift.test.cjs`, so pasted JSON validation, Wilma course-code matching, and lesson/lunch splitting are package-wired checks [@package-scripts] [@lunch-shift-core] [@lunch-shift-test]. Six more Node test files cover network errors, Wilma message-thread rendering, schedule date helpers, schedule-sharing schema-error detection, course-selection grouping, and Compass canteen-menu parsing, but no script runs them [@network-errors-test] [@message-thread-test] [@schedule-dates-test] [@schedule-sharing-schema-test] [@course-selection-grouping-test] [@canteen-menu-test] [@package-scripts].

## Scripted Validation

The package script table has these validation-related entries:

| Script | Command | Coverage meaning |
| --- | --- | --- |
| `lint` | `expo lint` | Scripted static lint command [@package-scripts]. |
| `test:ble` | `tsc lib/bleTrackingCore.ts lib/bleTrackingTypes.ts lib/blePositionEstimator.ts lib/bleBeaconCatalog.ts lib/bleFloorCore.ts --ignoreConfig --outDir .expo/ble-test-build --module node16 --moduleResolution node16 --target es2020 --esModuleInterop --skipLibCheck && node --test tests/bleTrackingCore.test.cjs tests/bleFloorCore.test.cjs tests/bleConfig.test.mjs` | Compiles the BLE selection/parser, estimator, catalog, and type modules for Node 16 module resolution tests, then runs the BLE core and native config tests [@package-scripts]. |
| `test:queue` | `tsc lib/queueFormattingCore.ts --ignoreConfig --outDir .expo/queue-test-build --module node16 --moduleResolution node16 --target es2020 --esModuleInterop --skipLibCheck && node --test tests/queueFormatting.test.cjs` | Compiles the pure queue formatting helper for Node 16 module resolution tests, then runs the queue reporting-window, stale-reading elapsed-time, and canteen failure-classification tests [@package-scripts] [@queue-formatting-core] [@queue-formatting-test]. |
| `test:lunch-shifts` | `tsc lib/lunchShiftCore.ts --ignoreConfig --outDir .expo/lunch-shift-test-build --module node16 --moduleResolution node16 --target es2020 --esModuleInterop --skipLibCheck && node --test tests/lunchShift.test.cjs` | Compiles the pure lunch-shift helper for Node 16 module resolution tests, then runs the pasted-JSON, code-matching, and lunch-split tests [@package-scripts] [@lunch-shift-core] [@lunch-shift-test]. |
| `test` | not defined | No all-purpose package test runner is declared [@package-scripts]. |
| `typecheck` | not defined | Type-checking is documented on [typecheck status](typecheck-status) as `npx tsc --noEmit`, not as a package script [@package-scripts]. |

Use [typecheck status](typecheck-status) for the TypeScript command. Use [local development](../../guides/development/local-development) for the broader development command surface.

## BLE Tests

`tests/bleTrackingCore.test.cjs` covers the deterministic code exported from the compiled BLE modules. It accepts valid OtaMaps advertisements without a device name, allows manufacturer data only when the OtaMaps service UUID is present, rejects weak, empty, `none`, and control-character payloads, prunes stale observations, checks that the beacon changes only after ten seconds and the floor after eight, that two equal beacons do not take turns, and that a brief iOS wake decides at once, switches away from stale selections, checks heartbeat and movement upload decisions, confirms latest-only location-fix coalescing, checks single-beacon and weighted-centroid estimates, and verifies single-flight catalog refresh plus batched missing-id lookup [@ble-core-test] [@ble-core] [@ble-types] [@ble-estimator] [@ble-catalog].

`tests/bleFloorCore.test.cjs` covers how the floor is counted, how recorded rooms are matched and when they are not believed, and the reading of saved recordings.

`tests/bleConfig.test.mjs` checks native configuration rather than runtime behavior. It reads `app.json`, `eas.json`, and `plugins/withNotifeeAndroid.js`; then it asserts that iOS enables only the Core Bluetooth `central` background role, Android declares a persistent connected-device foreground service with the expected permissions and max-SDK-30 background-location cap, and all EAS build profiles point at the canonical Supabase project [@ble-config-test].

## Queue Formatting Tests

`tests/queueFormatting.test.cjs` checks the pure queue helper used by [queue status](../../architecture/map/queue-status). It verifies Finnish reporting-window copy for the legacy weekday window, changed weekday/time configuration, fallback values for pre-migration status rows, configured slot-length text, elapsed-time labels for stale readings, structured canteen-report failure details, older message-based failure classification, and coercion of malformed configuration back to legacy defaults [@queue-formatting-test] [@queue-formatting-core].

## Lunch-Shift Tests

`tests/lunchShift.test.cjs` checks the pure lunch-shift helper used by [lunch-shift extraction via LLM paste, not a parser](../../decisions/mobile/lunch-shift-llm-extraction). It verifies Finnish-locale course-code normalization, fenced JSON stripping, hard validation errors, soft warnings for suspicious or duplicate rows, real Wilma code shapes with letter or three-digit suffixes, single-window matching, graceful no-match and ambiguous-match behavior, and `lunchSplit` behavior when lunch cuts through, misses, abuts, or consumes a lesson window [@lunch-shift-test] [@lunch-shift-core].

## Unwired Helper Tests

Several Node tests exist outside the package script table. `tests/networkErrors.test.cjs` checks Expo SDK 57 fetch-cancellation recognition, abort handling, ordinary network-error separation, and the stable `FetchTimeoutError` shape [@network-errors-test]. `tests/messageThread.test.cjs` checks original-message and reply ordering, metadata escaping while preserving Wilma HTML bodies, and Finnish reply-count labels [@message-thread-test]. `tests/scheduleDates.test.cjs` checks Monday-through-Friday school-week calculation, local ISO date formatting and parsing without UTC day shifts, Finnish day labels, the older week-picker's Sunday-to-Friday selection, and the single-day schedule helper that uses today on weekdays and the upcoming Monday on weekends [@schedule-dates-test]. `tests/lessonLabels.test.cjs` checks the shared Wilma lesson label helper, including duplicate course-code stripping, shorter-code safety, code-only fallback, and missing or padded values [@lesson-label-test] [@lesson-labels].

The social and Wilma helper tests cover data-shaping boundaries that are easy to break without touching route files. `tests/sharedSchedule.test.cjs` checks Monday-through-Friday schedule extraction, sanitized lesson fields, duplicate collapse, and time sorting [@shared-schedule-test]. `tests/scheduleSharingSchema.test.cjs` recognizes missing schedule-sharing schema and legacy consent-purpose constraint errors without swallowing unrelated database errors [@schedule-sharing-schema-test]. `tests/courseSelectionGrouping.test.cjs` checks split `Jakso` labels, selected-course grouping, natural sorting, and refreshed tray rematching when a session-scoped id changes [@course-selection-grouping-test]. `tests/friendPresence.test.cjs` checks the one rule for where a friend is: a live position up to 5 minutes old, a recent one up to 30, then this week's shared lesson, then unknown; and the Finnish labels for each [@friend-presence-test].

`tests/canteenMenu.test.cjs` checks the pure Compass parser behind [queue status](../../architecture/map/queue-status). It verifies extraction of the `window.__INITIAL_MENU__` payload, keeps only Otaniemen school lunch packages, supplies Finnish default section titles for known school sort orders, and returns `null` when the selected day has no school menu [@canteen-menu-test] [@canteen-menu-core].

`tests/todayCard.test.cjs` (`yarn test:today-card`) checks which friends count as being in the same lesson or free at the same time, what the Tänään card says at each point of a school day, that it never skips over a day still loading to name the next lesson, that two or more weekdays without a lesson read as a break ("Koulu jatkuu to 7.1.") rather than as that far-off lesson, and the Finnish wording of names and durations.

`tests/piazza.test.cjs` (`yarn test:piazza`) checks where Piazza, its pit, staircases, pillars, glass and furniture stand, and that nothing stands in the way of something else. `tests/floorMove.test.cjs` (`yarn test:floor-move`) checks the stages of a floor change, that nothing on floor 1 moves in any of them, how shapes are cut up for the models, and Otasali's seats and desk.

Six of these tests import compiled CommonJS files from `.expo/*-test-build` directories that no package script creates for them [@package-scripts]. A clean checkout therefore needs the matching helper compiled before the individual Node test can run.

| Test file | Compiled artifact it imports |
| --- | --- |
| `tests/networkErrors.test.cjs` | `.expo/network-test-build/networkErrors.js` [@network-errors-test] |
| `tests/messageThread.test.cjs` | `.expo/message-thread-test-build/messageThread.js` [@message-thread-test] |
| `tests/scheduleDates.test.cjs` | `.expo/schedule-dates-test-build/scheduleDates.js` [@schedule-dates-test] |
| `tests/scheduleSharingSchema.test.cjs` | `.expo/shared-schedule-test-build/scheduleSharingSchema.js` [@schedule-sharing-schema-test] |
| `tests/courseSelectionGrouping.test.cjs` | `.expo/course-selection-test-build/courseSelectionGrouping.js` [@course-selection-grouping-test] |
| `tests/canteenMenu.test.cjs` | `.expo/canteen-test-build/canteenMenuCore.js` [@canteen-menu-test] |

## Coverage Boundary

`test:ble` is useful evidence for the BLE parser, selection engine, estimator math, catalog cache behavior, retry coalescing helper, upload-decision helper, and native configuration when it is run in the current checkout [@package-scripts] [@ble-core-test] [@ble-config-test]. It is not an end-to-end proof that physical BLE scanning, Android foreground-service behavior, iOS restoration, Supabase uploads, or ESP32 beacon hardware work on devices [@package-scripts] [@ble-core-test] [@ble-config-test]. `test:queue` is useful evidence for queue copy and error-classification helpers, but it does not prove that Supabase migrations, PostgREST schema reloads, canteen RPC grants, or live reporting writes are deployed [@package-scripts] [@queue-formatting-test]. `test:lunch-shifts` is useful evidence for pure lunch-shift import and matching behavior, but it does not prove an admin reviewed the source PDF, the `replace_lunch_shifts` RPC is deployed, or the home and friend surfaces render live lunch rows [@package-scripts] [@lunch-shift-test]. The unwired helper tests are evidence for their focused pure-helper contracts, but they are not a repository-wide test command until a script or CI target runs them with the compiled `.expo/*-test-build` artifacts they import [@package-scripts] [@network-errors-test] [@message-thread-test] [@lesson-label-test] [@shared-schedule-test] [@canteen-menu-test].
