import { FillExtrusionLayer } from "@rnmapbox/maps";
import { type ComponentProps, useMemo } from "react";

import { ShapeSource } from "@/components/map/MapSource";
import { grown } from "@/components/map/PiazzaLayers";
import { useTheme } from "@/components/ui";
import {
  cornerColours,
  entranceColours,
  libraryColours,
  frontColours,
  spiralColours,
  stairsDownColours,
  studioColours,
  theatreColours,
} from "@/lib/floorColourCore";
import type { EntranceShape } from "@/lib/entranceCore";
import type { LibraryShape } from "@/lib/libraryCore";
import type { FrontShape } from "@/lib/roomFrontCore";
import type { SpiralShape, SpiralStairs } from "@/lib/spiralStairsCore";
import type { StairsDownShape } from "@/lib/stairsDownCore";
import type { StudioShape } from "@/lib/studioCore";
import type { CornerShape } from "@/lib/temenurkkaCore";
import type { TheatreShape } from "@/lib/theatreCore";

/** The seats and the desk show only up close, as Piazza's do; the steps under them, the curtains and the staircase from further away. */
const SEATS_FROM_ZOOM = 17;
const FINEST_TILES_ZOOM = 20;
/** At the same height, the two would flicker. */
const OVER_THE_MODEL_M = 0.02;
const LARGE_KINDS = [
  "riser",
  "riserEdge",
  "black",
  "floor",
  "curtain",
  "curtainFold",
  "curtainRail",
  "spiralStep",
  "upperWall",
  "greenScreen",
  "parapet",
  "redLocker",
  "greySofa",
  "lightSofa",
  "screen",
  "doormat",
  "swingMat",
  "desk",
  "deskFoot",
  "deskTop",
  "pillar",
  "bench",
  "benchBack",
  "poolTable",
  "poolCloth",
  "windowSill",
  "windowPost",
  "shelfFrame",
  "shelfInside",
  "libraryPlatform",
  "librarySofa",
  "libraryTable",
  "libraryWall",
  "libraryDoor",
];
const IS_LARGE = ["in", ["get", "kind"], ["literal", LARGE_KINDS]] as any;

const IS_GLASS = ["==", ["get", "kind"], "pane"] as any;

/**
 * Otasali's seats, desk, curtains and doors, the curtains and glass of the
 * rooms near it, Yrityskylä's staircase and walls, what stands round the
 * staircase by the studio, Studio's green screen, and what is in Temenurkka, the
 * library and inside the main entrance, while the flat layers draw floor 1.
 */
export function TheatreLayers({
  shapes,
}: {
  shapes: (
    | TheatreShape
    | FrontShape
    | SpiralShape
    | StairsDownShape
    | StudioShape
    | CornerShape
    | EntranceShape
    | LibraryShape
  )[];
}) {
  const { map: palette } = useTheme();
  const shape = useMemo(
    () => ({ type: "FeatureCollection", features: shapes }) as GeoJSON.FeatureCollection,
    [shapes],
  );
  const colour = useMemo(
    () =>
      [
        "match",
        ["get", "kind"],
        ...Object.entries({
          ...theatreColours(palette),
          ...frontColours(palette),
          ...spiralColours(palette),
          ...stairsDownColours(palette),
          ...studioColours(palette),
          ...cornerColours(palette),
          ...entranceColours(palette),
          ...libraryColours(palette),
        }).flat(),
        palette.theatreDark,
      ] as any,
    [palette],
  );
  const style = {
    fillExtrusionColor: colour,
    fillExtrusionBase: grown("base"),
    fillExtrusionHeight: grown("height"),
    fillExtrusionVerticalGradient: false,
  };

  return (
    // Unsimplified, like Piazza's: a seat is smaller than what the map rounds off.
    // It rounds places to a centimetre as well, at the zoom it cuts its last tiles
    // at, which is 18 by itself. The name stands out from the door by as little.
    <ShapeSource
      id="theatreSource"
      shape={shape}
      tolerance={0.01}
      maxZoomLevel={FINEST_TILES_ZOOM}
    >
      <FillExtrusionLayer
        id="theatre"
        filter={IS_LARGE}
        minZoomLevel={15.5}
        maxZoomLevel={24}
        style={style}
      />
      <FillExtrusionLayer
        id="theatre-seats"
        filter={["all", ["!", IS_LARGE], ["!", IS_GLASS]]}
        minZoomLevel={SEATS_FROM_ZOOM}
        maxZoomLevel={24}
        style={style}
      />
      <FillExtrusionLayer
        id="theatre-glass"
        filter={IS_GLASS}
        minZoomLevel={15.5}
        maxZoomLevel={24}
        style={{ ...style, fillExtrusionOpacity: 0.55 }}
      />
    </ShapeSource>
  );
}

/**
 * Yrityskylä's floor at the top of its staircase, in `colour`, while you are on
 * floor 1. It lies on that of the model, and is tapped by itself, as it is seen further up the screen
 * than the room's outline on the ground.
 */
export function UpperFloorLayer({
  spiral,
  colour,
  onPress,
}: {
  spiral: SpiralStairs | null;
  colour: string;
  onPress: ComponentProps<typeof ShapeSource>["onPress"];
}) {
  const shape = useMemo(
    () =>
      ({
        type: "FeatureCollection",
        features: spiral
          ? [
              {
                ...spiral.floorShape,
                properties: { ...spiral.floorShape.properties, id: spiral.roomId },
              },
            ]
          : [],
      }) as GeoJSON.FeatureCollection,
    [spiral],
  );
  return (
    <ShapeSource
      id="upperFloorSource"
      shape={shape}
      tolerance={0.01}
      maxZoomLevel={FINEST_TILES_ZOOM}
      onPress={onPress}
    >
      <FillExtrusionLayer
        id="upper-floor"
        minZoomLevel={15.5}
        maxZoomLevel={24}
        style={{
          fillExtrusionColor: colour,
          fillExtrusionBase: grown("base"),
          fillExtrusionHeight: grown("height", OVER_THE_MODEL_M),
          fillExtrusionVerticalGradient: false,
        }}
      />
    </ShapeSource>
  );
}
