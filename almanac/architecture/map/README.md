---
title: "Map Architecture"
summary: "Map architecture is the reading hub for OtaMaps indoor-map work: Supabase room and feature data, Mapbox rendering, Algolia search, live-location overlays, queue status, and debug GeoJSON import."
topics: [architecture, map, search, location, queue, supabase]
sources:
  - id: map-screen
    type: file
    path: app/(tabs)/map.tsx
  - id: room-service
    type: file
    path: lib/roomService.ts
  - id: global-search
    type: file
    path: components/globalSearch.tsx
  - id: queue-service
    type: file
    path: lib/queueService.ts
  - id: friends-handler
    type: file
    path: lib/friendsHandler.ts
  - id: ble-scanner
    type: file
    path: components/functions/bleScanner.tsx
  - id: geojson-utils
    type: file
    path: components/functions/geoJson.ts
---

# Map Architecture

Map architecture in OtaMaps is the set of runtime paths that make the indoor campus map usable as a product surface. The map tab owns the selected floor, Mapbox camera, bottom sheets, room selection, friend selection, queue overlay, local BLE estimate display, and search handoff in one route-level state machine [@map-screen]. Room and feature records come from Supabase-backed stores, search results come from the global Algolia control, live friend rows come from the social/location helper, local position comes from the shared BLE scanner runtime, and queue status comes from its own Supabase RPC service [@room-service] [@global-search] [@friends-handler] [@ble-scanner] [@queue-service]. Use this page as the map neighborhood entry point before changing map rendering, data loading, search behavior, indoor location overlays, or Ruokalinjasto status.

## Reading Order

Start with [Campus map model](../../concepts/map/campus-map-model) for the shared vocabulary: rooms, features, numeric floors, `[longitude, latitude]` coordinates, and room-search identity. That page explains the model the rest of the map pages assume, including the nullable display-field caution around live room rows and the floor-`0` truthiness trap [@map-screen] [@room-service].

Read [Room and feature data](room-feature-data) next when the change touches Supabase fetches, AsyncStorage cache freshness, room modal lookup, Wilma room schedule linking, or map-data debug screens. The room and feature stores are the active source for map geometry; they are not replaced by the old GeoJSON cache path [@room-service] [@map-screen].

Then read [Geospatial rendering](geospatial-rendering) for the Mapbox layer stack. That page covers the bounded camera, room fill and label sources, WC symbols, structural feature extrusions, stairs icon, local and friend point overlays, queue polygon, bottom-sheet coupling, and the Mapbox/MapLibre replacement boundary [@map-screen].

Read [Room search flow](../search/room-search-flow) when changing Algolia records, search UI, floor switching, room ids, or the result-selection path. Search should continue to hand selected room ids back to the map screen because the map route owns selected floor, selected room, modal refs, and camera state [@global-search] [@map-screen].

Read [Live location overlays](../location/live-location-overlays) when changing the blue local dot, friend markers, friend bottom-sheet rows, location polling, or the privacy boundary around identified location rows. The map overlays local BLE estimates and accepted-friend server rows on the same selected-floor filter as rooms and features [@map-screen] [@friends-handler] [@ble-scanner].

Read [Queue status](queue-status) when changing Ruokalinjasto `Vilkkaus`, the people-tab canteen modal, canteen reports, anonymous crowd samples, admin queue ratings, or queue RPC permissions. Queue status is a map overlay and bottom-sheet feature, but its data, privacy, and deployment risks are owned by the queue service and Supabase migrations [@queue-service] [@map-screen].

Use [GeoJSON debug import](../../guides/map/geojson-debug-import) only for the debug picker/cache route. The helper stores imported documents under `@findoors:geojson`, while the active map screen renders Supabase room and feature stores [@geojson-utils] [@map-screen].

## Boundaries To Preserve

The active map has one selected numeric floor that must stay consistent across room polygons, feature extrusions, search hits, local BLE estimates, friend markers, and queue polygons [@map-screen]. A floor value of `0` is valid, so checks should distinguish `null` or `undefined` from falsy numeric floor values [@map-screen].

Room ids, floor values, and geometry records are shared contracts across separate subsystems. Algolia hits must resolve to Supabase room ids, room and feature stores must preserve numeric floors, and room camera focus still depends on geometry being present [@global-search] [@room-service] [@map-screen].

The old GeoJSON helper is not the production geometry source. It is a debug cache/import path that can inspect a picked document, while the production map uses rooms and features fetched through `lib/roomService.ts` [@geojson-utils] [@room-service] [@map-screen].

## Nearby References

Use [map, social, location, queue, and consent tables](../../reference/supabase/map-social-and-location-tables) for exact Supabase table, view, and RPC names. Use [client caches](../../reference/storage/client-caches) for AsyncStorage and SecureStore keys that affect map, location, social, queue, and debug import flows. Use [debug and disabled routes](../../reference/routes/debug-and-disabled-routes) before treating debug route files or disabled tab files as normal production navigation.
