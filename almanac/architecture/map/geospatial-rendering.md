---
title: "Geospatial Rendering"
summary: "Geospatial rendering turns cached Supabase rooms, features, locations, and queue status into Mapbox sources and layers filtered by the selected indoor floor."
topics: [architecture, map, location, queue]
sources:
  - id: map-screen
    type: file
    path: app/(tabs)/map.tsx
  - id: map-ui-session
    type: conversation
    path: /Users/renesaarikko/.codex/sessions/2026/08/09/rollout-2026-08-09T01-56-35-019fe397-a8b7-7ea0-ac45-84bdfaa1f182.jsonl
  - id: map-bottom-sheet
    type: file
    path: components/mapBottomSheet.tsx
  - id: room-modal
    type: file
    path: components/sheets/roomModalSheet.tsx
  - id: stairs-icon
    type: file
    path: assets/icons/stairs.png
  - id: map-replacement-session
    type: conversation
    path: /Users/renesaarikko/.claude/projects/-Users-renesaarikko-projects-otamaps-app/679147b8-81da-4e6c-95ce-d83e13ea1246.jsonl
---

# Geospatial Rendering

Geospatial rendering in OtaMaps is owned by the map tab screen. It takes rooms, structural features, friend locations, and local BLE location state, filters the geospatial data to the selected numeric floor, and feeds Mapbox `ShapeSource` layers inside a single `MapView` [@map-screen]. The renderer depends on the [campus map model](../../concepts/map/campus-map-model): rooms are selectable polygons, features are structural geometry, and coordinates are active Mapbox coordinates in `[longitude, latitude]` order [@map-screen].

## Map Container And Camera

The map screen renders an `@rnmapbox/maps` `MapView` with dark and light MapTiler style URLs, bounded camera movement around the Otaniemi campus area, zoom limits from `13.5` to `21`, heading `180`, and pitch `35` (`MAP_PITCH`), opening at zoom `17.6` [@map-screen]. A 45-degree view with full-height walls was tried in December 2026 and turned down, and so was a flat plan; this gentler tilt with low walls came after both. The `MapView` explicitly enables zoom, scroll, rotate, pinch pan, pinch zoom, double-touch zoom-out, simultaneous rotate-and-pinch zoom, and `requestDisallowInterceptTouchEvent` because the map sits inside a gesture-heavy React Native screen and a reported zoom-out failure was fixed by giving the native map stronger ownership of two-finger gestures [@map-screen] [@map-ui-session]. The first beacon position heard after launch takes the map to you and your floor, unless the map has already been moved. Camera state is stored in `cameraConfig`, initially centered at `[24.818510511790645, 60.18394233125424]`, and room selection updates that state when the selected room has geometry [@map-screen]. Every move goes through `moveCamera`, for two reasons. The sheets cover the lower part of the map, so each move carries bottom padding for the sheet that is about to be open; without it a room was centred behind its own card. And React Native does not re-send props that have not changed, so the duration alternates by a millisecond; without it "Keskitä" did nothing after panning away from the room it had last gone to.

Room camera focus uses `ringCentre` in `lib/mapShapeCore.ts`, the centre by area of the first ring in `room.geometry.coordinates[0]`. It assumes a simple polygon: the code imports both `Polygon` and `MultiPolygon`, so support for complex MultiPolygons would start there.

## Room Layers

Rooms render through a `roomsSource` `ShapeSource` [@map-screen]. Every source on the map stays mounted and is empty when it has nothing to draw, because Mapbox stacks layers in the order they are added: one that came and went would return on top of the labels. The `rooms.type` column is empty in production, so each room's kind comes from `roomCategory` in `lib/mapRoomStyleCore.ts`, which reads the title and the editor's saved fill: the editor only saves three default fills (room, WC, open area), and any other colour was chosen by hand for that room and is kept (Helmet's orange). The category picks a tint from `theme.map` (`mapColors` in `constants/theme.ts`), and the finished colour travels on the feature as `fill` [@map-screen].

The floors source draws a plinth and a pale base under all the rooms, as wide lines round each one, then a flat fill and a thin edge line. WCs and open areas have a tint of their own, a hand-picked colour is kept, and every other room is the same grey. The selected room and the next lesson's room get the accent tint, and their outlines are drawn again over the walls (`roomOutlinesSource`). Labels are points in their own source, `roomLabelsSource`, placed at `ringCentre`; a label moves up or down (`labelShift` in `lib/mapShapeCore.ts`) when a friend's pin stands on it. A room is labelled by its number, or by its name when it has none (Kanslia, Rehtori); WCs and lifts read "WC" and "Hissi", and a meaningful name, or whose WC it is, appears as a smaller second line from zoom `18.8`. Labels are a fixed screen size with collision detection, so crowded rooms wait for the next zoom level. This replaced an earlier per-room size fitted to the polygon, which made labels a pixel or two tall at the opening zoom.

Display fields are still treated as nullable: the helpers in `mapRoomStyleCore` accept `unknown` for titles and numbers, because a runtime map crash once showed a `null` `room_number` reaching label code [@map-ui-session].

## Light

The map has the same colours at any hour. A fixed white `Light` from the south tells one wall from another [@map-screen]. rnmapbox `10.3.5` converts the light's distance from degrees to radians on iOS by mistake; `LIGHT_DISTANCE` undoes that. It also turns any light colour red on iOS, white included (`mglStyleValueColorRaw` tests the wrong variable), so `WALL_LIGHT` sets no colour and gets the map's white default. Check both again when the package is upgraded.

For a day in December 2026 the light and a colour wash followed the real sun. They were removed on 2026-12-24, so do not bring them back unasked.

## Structural Features

The basemap's own `building` fill is recoloured to the open-area floor when the MapTiler style is loaded. Hallways that nobody has drawn as rooms show that fill, and its brown looked like a hole in the floor.

Structural features render through `featuresSource`, filtered to the selected floor. Records of type `floor-plan` are skipped: they describe the editor's traced image overlay, and one spans the whole campus, which used to be extruded into a blue slab over floor 1. Walls and furniture are extruded to `1.2` m and `0.5` m, well under their real height, so that no wall hides a room or its number. Stairs are a flat tint with a glyph (`assets/map/stairs-light.png` and `stairs-dark.png`).

## Location And Queue Overlays

Friend and local user locations are rendered as point GeoJSON overlays on top of the room and feature layers. Where a friend is comes from one rule, `friendPlace` in `lib/friendPresenceCore.ts`, shared by the map, the list, the cards and the dots on the floor stepper: a position under 5 minutes old is drawn in full, one under 30 faded, and with no newer position the room of this week's shared lesson is used, drawn with a dashed ring in place of the white one. Older positions are not drawn. The pins are filtered to the selected floor, grouped by rounded coordinate key, and spread in a small circle when multiple friends share the same coordinate [@map-screen]. The friend source enables Mapbox clustering and draws clustered circles, cluster counts, individual circles, and initial labels [@map-screen].

Local user location is built from BLE scanner state. The renderer emits an empty feature collection unless the location has coordinates, a non-null floor, and a floor matching `selectedFloor`; when present, it draws an accuracy circle and an accent dot with a white ring and a soft shadow. Friends are drawn the same way in their own colour, as Find My draws people [@map-screen].

Queue status is a polygon overlay, not a point overlay. The map builds `queueGeoJSON` only when the Ruokalinjasto queue status exists, reporting is open, and the queue floor matches `selectedFloor`, then draws a translucent fill plus a `Vilkkaus` label from the same room geometry used by ordinary room rendering [@map-screen]. The bottom-sheet queue entry can remain visible outside the reporting window without emitting a map polygon [@map-screen]. The data and admin rules for that overlay are described in [queue status](queue-status).

## UI Coupling

The rendering layer is tightly coupled to the map screen's bottom sheets. `MapBottomSheet` exposes imperative `snapToMax`, `snapToMid`, and `snapToMin` methods with fixed min, mid, and max snap heights, and the map screen collapses it before opening room or friend detail sheets [@map-bottom-sheet] [@map-screen]. One search field floats over the top of the map (`components/globalSearch.tsx`) and finds both rooms and friends; focusing it lowers the sheet and closes any card, and closing it returns the sheet to the mid snap point unless something was picked. Above the sheet ride two pills, the next lesson and the canteen queue, and `FloorStepper`, whose arrows carry a dot when friends are on a floor in that direction. The pills hide while the map is being panned [@map-screen].

The result is one map-centered interaction model: [room search](../search/room-search-flow), room-list taps, and direct polygon taps all converge on the same selected room state and modal opening behavior [@map-screen]. The canteen pill opens the canteen queue sheet [@map-screen]. [Room and feature data](room-feature-data) explains the store and cache path that feeds the renderer, and [GeoJSON debug import](../../guides/map/geojson-debug-import) explains the older debug cache path that is separate from the active rendering source.

## Map Library Replacement Boundary

The current renderer depends on Mapbox-style vector sources and expression-backed layers more than it depends on the visual 3D extrusion effect. A 2026 replacement review compared this screen with `react-native-maps` and `expo-maps` and found that the hard requirements are `ShapeSource` data-driven styling, `SymbolLayer` text labels, zoom-dependent label sizing, built-in source clustering, custom MapTiler style URLs, camera bounds, and layered indoor floor filtering [@map-replacement-session] [@map-screen]. Dropping `FillExtrusionLayer` would remove wall height, but it would not remove the main dependency on Mapbox-compatible layer semantics [@map-replacement-session] [@map-screen].

Treat `react-native-maps` and `expo-maps` as rewrites, not near replacements, for this screen. Room polygons would have to become many native polygon components, room numbers and room titles would have to become marker-hosted text views, and zoom-responsive labels would need React re-renders instead of map-engine expressions [@map-replacement-session] [@map-screen]. `expo-maps` is an even thinner fit because the current map is organized around GeoJSON sources and layers rather than imperative marker and overlay children [@map-replacement-session] [@map-screen].

If the goal is to leave Mapbox billing or token handling while preserving the renderer, evaluate MapLibre React Native before `react-native-maps` or `expo-maps`. The review identified MapLibre as the compatible path because it keeps the same component vocabulary and style-expression model, while still requiring verification for rnmapbox-specific props such as `styleURL`, `gestureSettings`, `requestDisallowInterceptTouchEvent`, `setAccessToken`, and the `UserLocation` subclass in `components/customUserLocation.tsx` [@map-replacement-session] [@map-screen]. This does not remove the native-build requirement; it only changes the mapping engine boundary [@map-replacement-session].
