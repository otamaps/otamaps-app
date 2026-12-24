import { ModelLayer, Models } from "@rnmapbox/maps";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "react-native-reanimated";

import { ShapeSource } from "@/components/map/MapSource";
import type { MapColours } from "@/constants/theme";
import { floorModel, PLACE_ZOOM } from "@/lib/floorModelCore";
import {
  type FloorMove,
  hallLook,
  isRaised,
  liftHeight,
  type ModelLook,
  modelLook,
  moveTo,
  nextStage,
  resting,
  STAGE_MS,
} from "@/lib/floorMoveCore";
import { mapModel, type PlacedModel } from "@/lib/mapModelFile";
import { dataHash } from "@/lib/mapModelKeyCore";
import type { PiazzaModel } from "@/lib/piazzaCore";

/** The walls grow as the map zooms in, and so must a model that stands among them. */
export const GROWN_MODEL = [
  "interpolate",
  ["linear"],
  ["zoom"],
  16,
  ["literal", [1, 1, 0.01]],
  17.3,
  ["literal", [1, 1, 1]],
] as any;

/** Piazza's hall as floor 2 sees it, or a whole floor. */
type Part = "hall" | number;
export type FloorFiles = Partial<Record<Part, PlacedModel>>;

/**
 * Every floor that has a source and a layer here, whether or not it has a
 * model. They are mounted once and stay: see the note on sources in `map.tsx`.
 */
const FLOORS = [0, 1, 2, 3, 4, 5];
/** The hall comes first, so that floor 2 is drawn over it. */
const PARTS: Part[] = ["hall", ...FLOORS];
/** Building the models can wait until the map itself has been drawn. */
const BUILD_AFTER_MS = 800;

/**
 * A model of each floor: what the floors above the first are drawn with, and
 * what floats in and out when you change floor. The one you are on is built
 * first. Those of the old colours stay for the moment that it takes to build
 * new ones when the phone goes into or out of dark mode.
 */
export function useFloorModels(
  rooms: Parameters<typeof floorModel>[1],
  features: Parameters<typeof floorModel>[2],
  piazzas: Partial<Record<number, PiazzaModel>>,
  palette: MapColours,
  shown: number,
): FloorFiles {
  const [files, setFiles] = useState<FloorFiles>({});
  const first = useRef(shown);
  useEffect(() => {
    first.current = shown;
  }, [shown]);

  useEffect(() => {
    if (!rooms.length || !features.length) return;
    // The floor of the hall and what shows of it, when there is one.
    const [above, opening] = Object.entries(piazzas).find(([, model]) => model?.under) ?? [];
    const modelOf = (part: Part) => {
      if (part !== "hall") return floorModel(part, rooms, features, piazzas[part], palette);
      const below = Number(above) - 1;
      return opening
        ? floorModel(below, rooms, features, piazzas[below], palette, opening.under)
        : null;
    };
    const isFirst = (part: Part) =>
      isRaised(first.current) &&
      (part === first.current || (part === "hall" && first.current === Number(above)));
    const left = PARTS.filter(
      (part) => part === "hall" || rooms.some((room) => room.floor === part),
    ).sort((a, b) => Number(isFirst(b)) - Number(isFirst(a)));
    const built: FloorFiles = {};
    // Once for all the floors. Piazza is worked out from the same rooms.
    let source: string | undefined;
    // One at a time, so that a scroll or a tap in between is not held up.
    const buildNext = () => {
      const part = left.shift();
      if (part === undefined) return setFiles(built);
      source ??= dataHash([rooms, features, palette]);
      const file = mapModel(`floor-${part}`, source, () => modelOf(part));
      if (file) built[part] = file;
      if (part === first.current && isFirst(part)) setFiles((others) => ({ ...others, ...built }));
      timer = setTimeout(buildNext, 0);
    };
    let timer = setTimeout(buildNext, isFirst(left[0]) ? 0 : BUILD_AFTER_MS);
    return () => clearTimeout(timer);
  }, [rooms, features, piazzas, palette]);

  return files;
}

/**
 * Takes the map from floor to floor. With Reduce Motion on, or before the
 * models are ready, the floor changes at once.
 */
export function useFloorMove(
  floor: number,
  files: FloorFiles,
  zoom: RefObject<number>,
): FloorMove {
  const reduceMotion = useReducedMotion();
  const [move, setMove] = useState(() => resting(floor, false));

  useEffect(() => {
    setMove((current) =>
      moveTo(current, floor, liftHeight(zoom.current), (at) => Boolean(files[at]), !reduceMotion),
    );
  }, [floor, files, zoom, reduceMotion]);

  useEffect(() => {
    if (move.stage === "still") return;
    const timer = setTimeout(() => setMove(nextStage), STAGE_MS[move.stage]);
    return () => clearTimeout(timer);
  }, [move]);

  return move;
}

/**
 * The floors above the first, and any that floats in or out. Mount it above
 * everything that stands on floor 1, and below the outlines, names and pins.
 */
export function FloorMoveLayers({ files, move }: { files: FloorFiles; move: FloorMove }) {
  return PARTS.map((part) => (
    <FloorMoveLayer
      key={part}
      part={part}
      file={files[part]}
      look={part === "hall" ? hallLook(move) : modelLook(move, part)}
    />
  ));
}

function FloorMoveLayer({
  part,
  file,
  look: { up, opacity, upMs, opacityMs },
}: {
  part: Part;
  file: PlacedModel | undefined;
  look: ModelLook;
}) {
  const place = useMemo(
    () =>
      ({
        type: "FeatureCollection",
        features: file
          ? [
              {
                type: "Feature",
                geometry: { type: "Point", coordinates: file.anchor },
                properties: { model: file.id },
              },
            ]
          : [],
      }) as GeoJSON.FeatureCollection,
    [file],
  );

  return (
    <>
      {/* iOS reads the list once, when it is mounted, hence the key. */}
      {file && <Models key={file.id} models={{ [file.id]: file.url }} />}
      <ShapeSource id={`floorMoveSource-${part}`} shape={place} maxZoomLevel={PLACE_ZOOM}>
        <ModelLayer
          id={`floor-move-${part}`}
          style={{
            modelId: ["get", "model"],
            modelEmissiveStrength: 1,
            modelTranslation: [0, 0, up],
            modelTranslationTransition: { duration: upMs, delay: 0 },
            modelOpacity: opacity,
            modelOpacityTransition: { duration: opacityMs, delay: 0 },
            modelScale: GROWN_MODEL,
          }}
        />
      </ShapeSource>
    </>
  );
}
