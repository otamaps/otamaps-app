import { FillExtrusionLayer, FillLayer, ModelLayer, Models, ShapeSource } from "@rnmapbox/maps";
import { useMemo } from "react";

import { useTheme } from "@/components/ui";
import { piazzaColours } from "@/lib/floorColourCore";
import { sunkenFaces } from "@/lib/floorModelCore";
import { glbFromFaces } from "@/lib/glbCore";
import { storeMapModel } from "@/lib/mapModelFile";
import { mixedColour } from "@/lib/mapRoomStyleCore";
import type { FlatShape, PiazzaModel, RaisedShape } from "@/lib/piazzaCore";

function collection(features: FlatShape[] | RaisedShape[] | GeoJSON.Feature[]) {
  return { type: "FeatureCollection", features } as GeoJSON.FeatureCollection;
}

/**
 * What lies below the floor: Piazza's pit on floor 1. Mount it before the
 * floor, which must have the model's `hole` cut in it: the map paints flat
 * layers over a model by their order, so the floor hides everything that is not
 * seen through the hole.
 *
 * It is a model and not shapes worked out for the camera's angle, which is
 * what it was at first. Those reached the map a moment after every movement,
 * and the lower half of the staircases swung about under the upper half.
 */
export function PiazzaSunkenLayers({
  models,
  floor,
}: {
  /** By floor. All that go below it are loaded at once, so that changing floor shows them at once. */
  models: Partial<Record<number, PiazzaModel>>;
  floor: number | null;
}) {
  const { map: palette } = useTheme();
  const files = useMemo(
    () =>
      Object.entries(models).flatMap(([at, model]) => {
        if (!model?.sunken.length) return [];
        const file = storeMapModel(`piazza-${at}`, glbFromFaces(sunkenFaces(model, palette)));
        return file ? [{ ...file, floor: Number(at) }] : [];
      }),
    [models, palette],
  );

  const model = floor === null ? undefined : models[floor];
  const file = files.find((entry) => entry.floor === floor);
  const hole = useMemo(
    () =>
      collection(
        model
          ? [
              {
                type: "Feature",
                geometry: { type: "Polygon", coordinates: [model.hole] },
                properties: {},
              },
            ]
          : [],
      ),
    [model],
  );
  const place = useMemo(
    () =>
      collection(
        model && file
          ? [
              {
                type: "Feature",
                geometry: { type: "Point", coordinates: model.anchor },
                properties: { model: file.id },
              },
            ]
          : [],
      ),
    [model, file],
  );

  return (
    <>
      {/* The bottom of the hole until the model has loaded, or if it cannot.
          Floor 2 has only this while the map draws it flat. */}
      <ShapeSource id="piazzaHoleSource" shape={hole}>
        <FillLayer
          id="piazza-hole"
          style={{
            fillColor: model?.fromAbove
              ? mixedColour(palette.floors[1]?.hall ?? palette.open, "#000000", 0.45)
              : palette.woodDeep,
          }}
        />
      </ShapeSource>
      {/* iOS reads the list once, when it is mounted, hence the key. */}
      <Models
        key={files.map(({ id }) => id).join()}
        models={Object.fromEntries(files.map(({ id, url }) => [id, url]))}
      />
      {/* A model is drawn while the map tile that holds its point is on the
          screen. At zoom 16 a tile is the size of the school; the smaller ones
          of a closer zoom would let Piazza vanish while part of it shows. */}
      <ShapeSource id="piazzaModelSource" shape={place} maxZoomLevel={16}>
        <ModelLayer
          id="piazza-model"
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

/** The tables and chairs show only up close: from further away they are specks. */
const FURNITURE_FROM_ZOOM = 17;
/** The lines between the lockers. From further away they are thinner than a pixel, and break up into flickering dots. */
const LOCKER_LINES_FROM_ZOOM = 19.5;

/**
 * Piazza's deck round the pit. Mount it above the room floors and below
 * everything else. It has no `onPress`, so a tap goes through to the room
 * under it.
 */
export function PiazzaFlatLayers({ model }: { model: PiazzaModel | undefined }) {
  const { map: palette } = useTheme();
  const shape = useMemo(() => collection(model?.flat ?? []), [model]);

  return (
    <ShapeSource id="piazzaFlatSource" shape={shape}>
      <FillLayer id="piazza-deck" style={{ fillColor: palette.wood }} />
    </ShapeSource>
  );
}

/** Rises from nothing as the map zooms in, together with the walls. */
export function grown(property: "base" | "height") {
  return ["interpolate", ["linear"], ["zoom"], 16, 0, 17.3, ["get", property]] as any;
}

const FURNITURE = [
  "table",
  "roundTable",
  "chairWhite",
  "chairRed",
  "chairOrange",
  "chairYellow",
  "sofa",
  "tableShadow",
  "deckShadow",
];
const IS_FURNITURE = ["in", ["get", "kind"], ["literal", FURNITURE]] as any;

/** What stands up: the staircases, the columns and pillars, the furniture, and the glass with its wooden rail. */
export function PiazzaRaisedLayers({ model }: { model: PiazzaModel | undefined }) {
  const { map: palette } = useTheme();
  const shape = useMemo(() => collection(model?.raised ?? []), [model]);
  const colour = useMemo(() => {
    const byKind = Object.entries(piazzaColours(palette, model?.fromAbove ? 2 : 1));
    return ["match", ["get", "kind"], ...byKind.flat(), palette.wood] as any;
  }, [palette, model]);

  return (
    // The map simplifies shapes until you are close, which took pieces out of
    // the wooden rail: it is thinner than what the map rounds off.
    <ShapeSource id="piazzaRaisedSource" shape={shape} tolerance={0.01}>
      <FillExtrusionLayer
        id="piazza-raised"
        filter={[
          "all",
          ["!=", ["get", "kind"], "railing"],
          ["!=", ["get", "kind"], "lockerEdge"],
          ["!", IS_FURNITURE],
        ]}
        minZoomLevel={15.5}
        // The typings ask for both ends; the map itself stops at 21.
        maxZoomLevel={24}
        style={{
          fillExtrusionColor: colour,
          fillExtrusionBase: grown("base"),
          fillExtrusionHeight: grown("height"),
          fillExtrusionVerticalGradient: false,
        }}
      />
      <FillExtrusionLayer
        id="piazza-furniture"
        filter={IS_FURNITURE}
        minZoomLevel={FURNITURE_FROM_ZOOM}
        maxZoomLevel={24}
        style={{
          fillExtrusionColor: colour,
          fillExtrusionBase: grown("base"),
          fillExtrusionHeight: grown("height"),
          fillExtrusionVerticalGradient: false,
        }}
      />
      <FillExtrusionLayer
        id="piazza-locker-lines"
        filter={["==", ["get", "kind"], "lockerEdge"]}
        minZoomLevel={LOCKER_LINES_FROM_ZOOM}
        maxZoomLevel={24}
        style={{
          fillExtrusionColor: palette.lockerEdge,
          fillExtrusionHeight: grown("height"),
          fillExtrusionVerticalGradient: false,
        }}
      />
      {/* Glass, so that you see Piazza over the edge. */}
      <FillExtrusionLayer
        id="piazza-railing"
        filter={["==", ["get", "kind"], "railing"]}
        minZoomLevel={15.5}
        maxZoomLevel={24}
        style={{
          fillExtrusionColor: palette.wall,
          fillExtrusionOpacity: 0.55,
          fillExtrusionHeight: grown("height"),
          fillExtrusionVerticalGradient: false,
        }}
      />
    </ShapeSource>
  );
}
