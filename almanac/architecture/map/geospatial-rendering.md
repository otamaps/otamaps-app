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

`floorSlabSource` draws a plinth, a base and a fill from the floor's outline, and the rooms source puts a flat fill and a thin edge line on top. WCs have a tint of their own, open areas have the corridor's colour, a hand-picked colour is kept, and every other room on the floor is the same. The selected room and the next lesson's room get the accent tint, and their outlines are drawn again over the walls (`roomOutlinesSource`). Labels are points in their own source, `roomLabelsSource`, placed at `ringCentre`; a label moves up or down (`labelShift` in `lib/mapShapeCore.ts`) when a friend's pin stands on it. A room is labelled by its number, or by its name when it has none (Kanslia, Rehtori); WCs and lifts read "WC" and "Hissi", and a meaningful name, or whose WC it is, appears as a smaller second line from zoom `18.8`. Labels are a fixed screen size with collision detection, so crowded rooms wait for the next zoom level. This replaced an earlier per-room size fitted to the polygon, which made labels a pixel or two tall at the opening zoom.

Display fields are still treated as nullable: the helpers in `mapRoomStyleCore` accept `unknown` for titles and numbers, because a runtime map crash once showed a `null` `room_number` reaching label code [@map-ui-session].

## Light

The map has the same colours at any hour. A fixed white `Light` from the south tells one wall from another [@map-screen]. rnmapbox `10.3.5` converts the light's distance from degrees to radians on iOS by mistake; `LIGHT_DISTANCE` undoes that. It also turns any light colour red on iOS, white included (`mglStyleValueColorRaw` tests the wrong variable), so `WALL_LIGHT` sets no colour and gets the map's white default. Check both again when the package is upgraded.

For a day in December 2026 the light and a colour wash followed the real sun. They were removed on 2026-12-24, so do not bring them back unasked.

## Structural Features

The basemap's own `building` fill is recoloured (`buildings` in `mapColors`) when the MapTiler style is loaded. Hallways that nobody has drawn as rooms show that fill, and its brown looked like a hole in the floor. `baseMapLayer` in `lib/mapRoomStyleCore.ts` does this and the other changes to that style.

In dark mode the school is a lit building at night. Its floors, walls and furniture have the same colours as in light mode with a quarter of a dark blue mixed in (`night`), the labels stay dark, and the land and the buildings around it are dark (`basemap`). Farrukh chose this on 2026-12-24 over a map that is dark throughout. That was how it looked before: floor 1 could not be told from the land around it, and the yellow carpet of floor 2 turned a muddy green. A colour that is changed in `mapColors.light` has to be mixed again for `mapColors.dark`.

Structural features render through `featuresSource`, filtered to the selected floor. Records of type `floor-plan` are skipped: they describe the editor's traced image overlay, and one spans the whole campus, which used to be extruded into a blue slab over floor 1. Walls and furniture are extruded to `1.2` m and `0.5` m, well under their real height, so that no wall hides a room or its number. Stairs are a flat tint with a glyph (`assets/map/stairs-light.png`, in dark mode too, where the floors are light as well). The staircases either side of Piazza and the railings round it are drawn differently, as described next.

## Piazza And The Floors

Each floor has the colour of its real one (`floors` in `mapColors`): stone on floor 1 with an orange carpet in the west, light yellow carpet on 2, light green on 3, and grey on 4, which is a guess. All of them are much paler than the real ones. On 2026-12-25 the stone and the orange carpet had the colours of Farrukh's photos for a moment, and floor 1 was far too dark. The colour covers the floor's own outline, corridors included, from `lib/floorOutlineCore.ts`. The outlines were traced from the walls and rooms on 2026-12-24. The basemap's `building` fill cannot carry the colour, because it is one shape for every floor and is joined to the neighbouring buildings; it stays neutral. The hall round the lifts and the main stairs is stone on the carpeted floors too (`liftHall`), out to its walls. The orange carpet (`orangeCarpet`) starts where the women's WC by Temekäytävä does, and comes round the large block to the small room beside Editointi. An area you walk through, such as Temekäytävä itself, takes the colour of the floor it lies on (`isOnOrangeCarpet`); the classrooms stay grey, but for the three that have it too.

Some rooms have a colour of their own. Otasali is a black-box theatre, and it, its store Temevarasto, music room 1504 and Studio are dark grey with a light label (`isBlackRoom` in `lib/mapRoomStyleCore.ts`). Otasali is furnished as described below. Helmet has the orange that was picked for it in the editor, which the app mixes with white; the database keeps the original.

Piazza is drawn from photographs of the hall by `lib/piazzaCore.ts` and `components/map/PiazzaLayers.tsx`: the wooden deck with its stepped pit, the columns, the pillars round the hall, and the two wooden staircases, which are extruded on floor 1 with their underside climbing along with the steps. The staircases are worked out from their outlines in the map data, so they follow if those are moved. The staircases and railings are found by feature id, so one that is deleted and drawn again in the editor turns into an ordinary staircase or wall until its new id is added. The south side of the pit is in no photograph and is drawn without steps.

Piazza's own place comes from the building's grid and not from the room's outline, which is two metres too far west and three too far south, and goes on under the hallway of floor 2. The grid has a line every 7.15 m; the walls of the rooms on floors 2 and 3 follow it. Solving the photographs for the camera, with the pillars on that grid as fixed points, puts Piazza's round columns on it too: it is two bays wide with the middle pillars at its centre, and ends at the balcony's edge. The outline in the database is unchanged, and is only drawn when floor 2's railings are not recognised.

The square pillars go through both floors, so one list places them on the two. Three of them would stand inside rooms 1315 and 1318 on floor 1 and are left out there. Along the opening they follow the grid; across it they stand 5 cm behind the glass, with the wooden rail running between. The photographs show the ones in the north and east; the west and south follow the grid. The rail is 4 cm thick, less than what the map rounds off in a shape before you are zoomed in, which is why the source it is in sets `tolerance`.

The staircases have tall sides and are closed at the end of their top landing. You step off sideways, on the side away from Piazza, through the gap in floor 2's glass. On floor 1 there is a wall between the two pillars beside the western staircase and glass between the pillars south of Piazza. Farrukh described both; no photograph shows them. The editor has a wall of its own 1.8 m west of that one, which is still drawn.

The tables and chairs come from `lib/piazzaFurnitureCore.ts`: long white ones on floor 1, and small round ones on floor 2, in the hallway beside the northern pillars and up against the glass. The long ones were first placed from the photographs and then moved to where Farrukh drew them on 2026-12-24, as the hall has been rearranged since: eight double tables north of Piazza, seven double ones on its deck, six single ones down its west side, four under the western staircase, level with that row, and three under the eastern one, and three at the outer wall in the corner between Ruokalinjasto and 1317. Those leave the strip between 1317 and the line of the pillars free, as it is a hallway. The chairs of floor 1 are red, orange and white in turn, with the white of the tables; those of floor 2 have yellow fabric, a little softer than the lockers' paint. They are extruded, and only from zoom 17, as there are over 300 tables and chairs.

The shadows under the tables and staircases are thin solid sheets on the floor, in the floor's own colour made darker. They were a see-through flat layer at first. The map puts a layer that is mounted or renamed while it is open on top of everything, and the shadows then showed through the pillars and tables in front of them. Naming the layer they belong under (`belowLayerID`) made them vanish on the phone. A solid sheet does not depend on the order of the layers.

Floor 2 also has the yellow lockers. They stand back to back, 1.2 metres deep, in groups that run straight out from the glass: one behind each of the three pillars south of Piazza, and one behind the pillar by the foot of the western staircase. A pillar and its lockers block a little over half of the hallway. Two more groups part Datanurkka from the hallway. Their places are worked out from the photographs. Two light grey sofas stand with their backs to the glass between the two pillars of the north-west corner.

On floor 2 the area inside the railings is an opening, and you look down through it at floor 1's hall. The railing is also drawn from `piazzaCore` rather than from the editor's walls, brought in to touch the staircases, with gaps where you step off them.

### Otasali

`lib/theatreCore.ts` furnishes the theatre from the room's own four corners: thirteen rows of 25 red, orange and plum seats that climb from an empty black floor, steps up both sides, a control desk on a deck behind the last row, and black curtains round the stage. It is built from two photographs of 2026-12-24. Farrukh gave what they do not show: the stage is at the end beside the music room 1504, a row has 25 seats, the seating is fifteen rows deep, and the desk stands in place of the last two and takes 30 to 40 percent of a row. On the audience's left a way runs behind the stairs, on the floor of the stage, to a back door into the hallway between Yrityskylä, the WC and Elisa IT-tuki. Which spot in the back wall the door has is a guess: the short wall in that hallway leaves one place for it near the corner. There are three double doors as well, where Farrukh pointed them out: the main one in the side hallway just in front of the first row, another beside the stage, and one at the stage end next to 1504 that is hardly used. Only the main one is drawn open. Their widths are guesses. Farrukh described how they look: wood painted black all over, without windows, with black metal handles to press down, and OTASALI written from bottom to top along the outer edge of the main door's left half. In the hallway, on the wall across from Otasali, stand three dark red sofas without a back, which you pass on the way from Temenurkka to the main door. Their sizes are guesses.

The map leaves out a shape whose area, as a share of the whole world, rounds to nothing. That starts under about 0.02 m² and depends on the exact spot, so half the strokes of that name went missing, at every zoom and whatever the source's settings. A finer tile grid does not help. Handles and letters are therefore one shape each with a core hidden inside the door, and a test keeps everything in `theatreCore` and `roomFrontCore` above `LEAST_DRAWN_M2`.

Behind the stage Otasali's wall goes on past its corner and shuts off a short hallway, with a double door of which only the right half is open. Across that hallway is Temevarasto, the theatre's store, which is one solid block in the map data, and beside both is music room 1504. All of it is black, as Farrukh described it. The door between the hallway and the store, drawn shut, is a guess. Temevarasto is not in the database: `withAddedRooms` (`lib/addedRoomsCore.ts`) adds it to the rooms in `lib/roomService.ts` as they are downloaded, so that it can be opened and searched for like any other. It steps aside once the editor has a room by that name. The accessible WC beside the men's in Temekäytävä is added in the same way, inside the solid square behind the pocket there, and `drawnWalls` takes that square out of the block it is part of.

`theatreWalls` cuts the doors and the inside of the store out of the editor's walls, both on the map and in floor 1's model, and says which parts are black: the walls of these rooms inside, and Otasali's towards the hallways too. The outer half towards the WC, room 1518 or the yard stays as light as every other wall, and so does Temevarasto's where it ends the side hallway. `TheatreLayers` draws the rest on floor 1.

The rooms 1518, 1519 and 1520 across the hallway have its orange carpet. Towards the hallway 1519 has curtains with a gap in the middle in place of a wall, and 1520 has panes of glass side by side without bars. The editor cannot say either, so `lib/roomFrontCore.ts` finds the two rooms by number, takes that wall away (`drawnWalls`) and puts these there (`frontShapes`). The width of the gap and of a pane are guesses. Farrukh remembered the curtains as red or green, and they are drawn red. `lib/wallCutCore.ts` cuts the walls for this and for the theatre.

### Below The Floor

Piazza's pit lies below the ground, where the map clamps every extrusion to zero. A 3D model is the one thing it does draw there. `piazzaCore` lists the surfaces (`sunken`), `lib/glbCore.ts` turns them into a GLB file with a colour at each corner, `lib/mapModelFile.ts` puts the file in the cache folder, and `PiazzaSunkenLayers` shows it. These were found by testing Mapbox 11.23.1 on 2026-12-24:

- Flat layers cover a model by their order, whatever its depth. So the model is mounted before the `building-floor` fill, and that fill has the model's `hole` cut in it. Nothing outside the hole can show through the floor.
- The first version worked out flat polygons for the camera's angle in JavaScript. They reached the map a moment after each movement, and the lower half of the staircases swung about under the upper half. Do not go back to anything that has to follow the camera.
- A model is loaded from a file. A `data:` address leaves the map waiting for ever, and an address given straight to `modelId` shows nothing: it has to be registered with `Models` first, which iOS reads only when it is mounted.
- `modelEmissiveStrength: 1` with corner colours in linear light gives the theme's colours exactly. Without it the map's own light changes them.
- A model is drawn only while the tile that holds its point is on the screen, so the source of the point has `maxZoomLevel={16}`. That is enough for Piazza. The edge between two such tiles runs through the school, between Otasali and Piazza, so a whole floor has its point in a tile of zoom 14, moved to the grid that tile rounds points to (`placeOf` in `lib/floorModelCore.ts`).

Liikuntasali is the other place where you see down through floor 1. It is a room of floor 0 that is two floors high, and on floor 1 the editor has one solid block in its place, as Farrukh explained on 2026-12-24. `lib/sportsHallCore.ts` finds the hall by its name and the opening by the hole in the walls that floor 1 has round the block, takes the block away inside it, and builds the hall under it. The part of the block south of it stays. The hall's floor lies five metres down, not one storey (1.8 m): with that it looked like a floor of floor 1. It is much darker than Piazza is from floor 2. The walls get there little by little, from nothing at the opening to as dark as the floor at their foot, because walls that were dark from the top drew a hard line round the opening. It has no name and cannot be tapped from floor 1, as it belongs to another floor. On floor 0 it is an ordinary room with a grey-blue floor.

Both show the lines on that floor (`courts`): four courts for badminton, three small ones for basketball across the hall and a big one along it, as Farrukh described. The blue of the floor and the white, yellow, red and green of the lines come from a photo of 2026-12-25, which also shows more lines than are drawn. The lines are paler than in the photo and a little blurred, as Farrukh asked. The map can blur a line but not a fill, so on floor 0 they are a `LineLayer` with `lineBlur`, and in the models each line is three strips that fade out at the sides (`courtFaces`). A court for volleyball, where each court lies and which court has which colour are guesses. `SunkenLayers` draws the hall, Piazza's pit and the staircase below. Without the walls or the room in the map data the block stays as it was.

The staircase between Studio and the southern hallway is the third. `lib/stairsDownCore.ts` builds it from a photo that Farrukh took on 2026-12-25 from its upper end, the one towards OPK-huone: steps with a dark front edge that go straight down between Studio's wall and a low white one, two wooden handrails on each side, a wall that ends over its foot, and red lockers along the hallway. The lockers go on to the women's WC, past a single door that Farrukh asked to leave out. How deep they are, and where they end in the west, are guesses. On floor 0 the staircase is still a flat tint. `lib/wellCore.ts` has what the hall and this staircase share: walls that get darker little by little.

A handrail crosses the floor on its way down. The first one was made of short level extrusions over floor 1, and looked like a saw. It is now one sloping bar (`lib/barCore.ts`), cut at the ground: what is below is in the sunken model, and what is above is in a second model, `RailLayers`, that is mounted after the walls. A model and the extrusions hide each other by where they stand, whichever is mounted first. Only the flat layers go by their order, so nothing below the ground can be in that second model.

Studio is black inside, with a green screen that hangs in front of the wall towards this staircase, as Farrukh described. `lib/studioCore.ts` turns the inner half of its walls black and leaves the outer half light. The size of the screen is a guess.

### Yrityskylä

Yrityskylä is as high up as floor 2, but the only way there is a spiral staircase from floor 1, so the editor has it as a room of floor 1. `lib/spiralStairsCore.ts` draws it where it is: the staircase in place of the flat tint of the map data, and the room's floor from its top step, a storey up, with walls round it that stand on those below. The staircase starts square to the long wall, turns half round, has steps that go all the way to the walls, and winds round an open hole with metal railings, as Farrukh described. The railings are in `RailLayers`. Which way it turns, the colours, the size of the hole and the walls up there are guesses.

The floor up there covers the room's own fill, so `UpperFloorLayer` gets the room's colour and is tapped by itself, and the room's name and outline are lifted by `up`.

### Marked Rooms

The room you opened and the room of your lesson get a pale blue floor and a blue outline. A black room gets a dark blue floor instead, and keeps its light label, and Liikuntasali keeps its own floor (`markedColourOfRoom` in `lib/floorColourCore.ts`): a pale floor under Otasali's black furniture looked like a mistake.

### Changing Floor

Floor 1 lies on the ground and is drawn by the flat layers and extrusions described above. Every floor above it is one GLB model of the whole floor, standing 1.8 m up (`STOREY_M`), which is where floor 1's staircases end. `lib/floorModelCore.ts` builds the models from the same shapes and colours, with the map's own light worked into them (`lit`), as a model with `modelEmissiveStrength: 1` has none. Going up, the next floor comes down from above, and going down, the one you were on lifts away. Farrukh asked for that on 2026-12-24, and for nothing on floor 1 to move meanwhile, the staircases above all. While floor 2 was drawn on the ground with a copy of the hall sunk under it, the staircases jumped along the screen at each change. No camera or offset hid that, as the two floors lay at the same height.

`lib/floorMoveCore.ts` has the stages of a change and how each model looks in them, and `components/map/FloorMoveLayers.tsx` sends that to the map, which does the animation itself. Things to know before you change it:

- The models are built one at a time after the map has opened, and loaded all at once, so that a change never waits. Until a floor has its model the flat layers draw it on the ground, and the change to it is immediate. It is immediate with Reduce Motion as well.
- The hall seen from floor 2 is a model too: floor 1 cut to the opening and 6 m round it (`under`). It has its own layer, as it stays still while floor 2 moves over it, and fades with floor 2 on the way to floor 3.
- The darkness in the opening belongs to floor 2 and moves with it. It is a stack of sixteen thin black sheets, one between each step of the staircases and the next, so that it fades from the hall's floor up to nothing at floor 2. One dark sheet left a hard line across the staircases.
- What stands on a raised floor has to be lifted with it. Names use `symbolZOffset` and outlines `lineZOffset`. A circle has no height, so pins are pushed up the screen (`pushedUp`) by the camera's pitch. That is right in the middle of the screen and a few points out at its edges.
- `queryRenderedFeatures` and `onPress` know nothing about models. An unseen fill on the ground (`room-touch`) takes the taps.
- `convexPieces` cuts shapes up for the models. A hole that touches its outline is cut a millimetre smaller: Piazza's pit does, and rounding decided whether half of it was filled in.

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
