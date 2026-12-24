import { FillLayer, LineLayer, ModelLayer, Models, ShapeSource } from "@rnmapbox/maps";
import { useMemo } from "react";

import { GROWN_MODEL } from "@/components/map/FloorMoveLayers";
import { useTheme } from "@/components/ui";
import { courtColours, type FloorPalette, stairsDownColours } from "@/lib/floorColourCore";
import {
  type FloorModel,
  PLACE_ZOOM,
  railModel,
  sportsHallModel,
  stairsDownModel,
} from "@/lib/floorModelCore";
import { glbFromFaces } from "@/lib/glbCore";
import { type MapModel, storeMapModel } from "@/lib/mapModelFile";
import { mixedColour } from "@/lib/mapRoomStyleCore";
import type { LngLat } from "@/lib/mapShapeCore";
import {
  type CourtShape,
  HALL_FLOOR_DARKNESS,
  LINE_BLUR_M,
  type SportsHall,
} from "@/lib/sportsHallCore";
import type { Entrance } from "@/lib/entranceCore";
import type { SpiralStairs } from "@/lib/spiralStairsCore";
import { type StairsDown, STAIRS_DARKNESS } from "@/lib/stairsDownCore";

/**
 * A model that lies below the floor and is seen through a hole in it. Mount it
 * before the floor, which must have the `hole` cut in it: the map paints flat
 * layers over a model by their order, so the floor hides everything that is not
 * seen through the hole.
 */
export function SunkenLayers({
  id,
  hole,
  holeColour,
  files,
  shown,
  tileZoom,
}: {
  id: string;
  /** `undefined` on a floor without it. The layers stay, empty. */
  hole: LngLat[] | undefined;
  /** The bottom of the hole until the model has loaded, or if it cannot. */
  holeColour: string;
  /** All that this place ever shows, loaded at once so that changing floor shows them at once. */
  files: MapModel[];
  shown: Shown;
  /**
   * A model is drawn while the map tile at this zoom that holds its point is on
   * the screen. The smaller ones of a closer zoom would let it vanish while
   * part of it shows.
   */
  tileZoom: number;
}) {
  const holeShape = useMemo(
    () =>
      ({
        type: "FeatureCollection",
        features: hole
          ? [{ type: "Feature", geometry: { type: "Polygon", coordinates: [hole] }, properties: {} }]
          : [],
      }) as GeoJSON.FeatureCollection,
    [hole],
  );
  const place = useModelPlace(shown);

  return (
    <>
      <ShapeSource id={`${id}HoleSource`} shape={holeShape}>
        <FillLayer id={`${id}-hole`} style={{ fillColor: holeColour }} />
      </ShapeSource>
      {/* iOS reads the list once, when it is mounted, hence the key. */}
      <Models
        key={files.map((file) => file.id).join()}
        models={Object.fromEntries(files.map((file) => [file.id, file.url]))}
      />
      <ShapeSource id={`${id}ModelSource`} shape={place} maxZoomLevel={tileZoom}>
        <ModelLayer
          id={`${id}-model`}
          style={{
            modelId: ["get", "model"],
            // Its own light, so that its colours are those of the map beside it.
            modelEmissiveStrength: 1,
          }}
        />
      </ShapeSource>
    </>
  );
}

type Shown = { file: MapModel; anchor: LngLat } | undefined;

/** The point that a model stands at, or nothing while it is not to be seen. */
function useModelPlace(shown: Shown) {
  const model = shown?.file.id;
  const anchor = shown?.anchor;
  return useMemo(
    () =>
      ({
        type: "FeatureCollection",
        features:
          model && anchor
            ? [
                {
                  type: "Feature",
                  geometry: { type: "Point", coordinates: anchor },
                  properties: { model },
                },
              ]
            : [],
      }) as GeoJSON.FeatureCollection,
    [model, anchor],
  );
}

/** A model that is made once for each theme, whatever floor you are on. */
function useStoredModel<Place>(
  name: string,
  place: Place | null,
  build: (place: Place, palette: FloorPalette) => FloorModel,
) {
  const { map: palette } = useTheme();
  const stored = useMemo(() => {
    if (!place) return undefined;
    const { anchor, faces } = build(place, palette);
    const file = storeMapModel(name, glbFromFaces(faces));
    return file ? { file, anchor } : undefined;
  }, [name, place, build, palette]);
  const files = useMemo(() => (stored ? [stored.file] : []), [stored]);
  return { stored, files };
}

/** Liikuntasali under floor 1, while that floor is on the ground. */
export function SportsHallLayers({ hall, floor }: { hall: SportsHall | null; floor: number | null }) {
  const { map: palette } = useTheme();
  const { stored, files } = useStoredModel("sports-hall", hall, sportsHallModel);
  const isOpen = hall !== null && hall.floor === floor;

  return (
    <SunkenLayers
      id="sportsHall"
      hole={isOpen ? hall.hole : undefined}
      holeColour={mixedColour(palette.sportsFloor, "#000000", HALL_FLOOR_DARKNESS)}
      files={files}
      shown={isOpen ? stored : undefined}
      tileZoom={PLACE_ZOOM}
    />
  );
}

/** The staircase down by the studio, while floor 1 is on the ground. `isOpen` then, and on no other floor. */
export function StairsDownLayers({ stairs, isOpen }: { stairs: StairsDown | null; isOpen: boolean }) {
  const { map: palette } = useTheme();
  const { stored, files } = useStoredModel("stairs-down", stairs, stairsDownModel);

  return (
    <SunkenLayers
      id="stairsDown"
      hole={isOpen ? stairs?.hole : undefined}
      holeColour={mixedColour(stairsDownColours(palette).stairBottom, "#000000", STAIRS_DARKNESS)}
      files={files}
      shown={isOpen ? stored : undefined}
      tileZoom={PLACE_ZOOM}
    />
  );
}

/**
 * The railings of the staircases, and the thin sloping parts of what is inside
 * the main entrance, while floor 1 is on the ground. Mount it
 * after the walls: a model and the walls hide each other by where they stand,
 * but the flat floor would be painted over one that is mounted before it.
 */
export function RailLayers({
  stairs,
  spiral,
  hallway,
  isOpen,
}: {
  stairs: StairsDown | null;
  spiral: SpiralStairs | null;
  hallway: Entrance | null;
  isOpen: boolean;
}) {
  const railed = useMemo(
    () => (stairs || spiral || hallway ? { stairs, spiral, hallway } : null),
    [stairs, spiral, hallway],
  );
  const { stored } = useStoredModel("rails", railed, railModel);
  const place = useModelPlace(isOpen ? stored : undefined);
  return (
    <>
      {/* iOS reads the list once, when it is mounted, hence the key. */}
      {stored && (
        <Models key={stored.file.id} models={{ [stored.file.id]: stored.file.url }} />
      )}
      <ShapeSource id="railsSource" shape={place} maxZoomLevel={PLACE_ZOOM}>
        <ModelLayer
          id="rails"
          style={{ modelId: ["get", "model"], modelEmissiveStrength: 1, modelScale: GROWN_MODEL }}
        />
      </ShapeSource>
    </>
  );
}

/** How many pixels a metre is at the school on a map at zoom 0. It doubles with each zoom. */
const PIXELS_PER_METRE = 512 / (40_075_017 * Math.cos((60.184 * Math.PI) / 180));
const inMetres = (metres: unknown) =>
  [
    "interpolate",
    ["exponential", 2],
    ["zoom"],
    ...[14, 24].flatMap((zoom) => [zoom, ["*", metres, PIXELS_PER_METRE * 2 ** zoom]]),
  ] as any;

/**
 * The lines on Liikuntasali's own floor, while you are on it, a little blurred
 * at their sides. Mount it after the rooms' floors.
 */
export function CourtLayers({ shapes }: { shapes: CourtShape[] }) {
  const { map: palette } = useTheme();
  const shape = useMemo(
    () => ({ type: "FeatureCollection", features: shapes }) as GeoJSON.FeatureCollection,
    [shapes],
  );
  const { bigBasketball, ...others } = courtColours(palette);
  return (
    // Unsimplified, or the circles would get corners.
    <ShapeSource id="courtsSource" shape={shape} tolerance={0.01}>
      <LineLayer
        id="courts"
        style={{
          lineColor: [
            "match",
            ["get", "kind"],
            ...Object.entries(others).flat(),
            bigBasketball,
          ] as any,
          // The map blurs a line from its edge inwards.
          lineWidth: inMetres(["+", ["get", "width"], LINE_BLUR_M]),
          lineBlur: inMetres(LINE_BLUR_M),
        }}
      />
    </ShapeSource>
  );
}
