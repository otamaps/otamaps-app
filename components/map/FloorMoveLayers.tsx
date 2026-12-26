import { ModelLayer, Models } from "@rnmapbox/maps";
import { memo, type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { ShapeSource } from "@/components/map/MapSource";
import type { MapColours } from "@/constants/theme";
import { floorModel, PLACE_ZOOM, wellsModel } from "@/lib/floorModelCore";
import {
  blended,
  type FloorMove,
  hallLook,
  isOnGround,
  liftHeight,
  type ModelLook,
  modelLook,
  moveTo,
  NAMES_AFTER_MS,
  nextStage,
  resting,
  RISE_MS,
  riseAfter,
  riseStart,
  shownFloor,
  stageMs,
  wellLook,
} from "@/lib/floorMoveCore";
import { mapModel, type PlacedModel } from "@/lib/mapModelFile";
import { dataHash } from "@/lib/mapModelKeyCore";
import { useMapAnimated, useMapSettings } from "@/lib/mapSettings";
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

/** Piazza's hall as floor 2 sees it, what floor 1 sees of floor 0, or a whole floor. */
type Part = "hall" | "wells" | number;
export type FloorFiles = Partial<Record<Part, PlacedModel>>;

/**
 * Every floor that has a source and a layer here, whether or not it has a
 * model. They are mounted once and stay: see the note on sources in `map.tsx`.
 */
const FLOORS = [1, 2, 3, 4, 5];
/** What you see down into comes before the floor that you see it from, which is drawn over it. */
const PARTS: Part[] = ["hall", 0, "wells", ...FLOORS];
const ONE_FRAME_MS = 1000 / 60;
/** Building the models can wait until the map itself has been drawn. */
const BUILD_AFTER_MS = 800;

/**
 * A model of each floor: what it is drawn with once that is ready, whether it
 * moves or not. The one you are on is built first, unless it looks right without. Those of the old colours stay for the moment that it takes to build
 * new ones when the phone goes into or out of dark mode, or the map's settings change.
 */
export function useFloorModels(
  rooms: Parameters<typeof floorModel>[1],
  features: Parameters<typeof floorModel>[2],
  piazzas: Partial<Record<number, PiazzaModel>>,
  palette: MapColours,
  shown: number,
): FloorFiles {
  const [files, setFiles] = useState<FloorFiles>({});
  const isLight = useMapSettings()?.isLight;
  const first = useRef(shown);
  useEffect(() => {
    first.current = shown;
  }, [shown]);

  useEffect(() => {
    if (!rooms.length || !features.length || isLight === undefined) return;
    // The floor of the hall and what shows of it, when there is one.
    const [above, opening] = Object.entries(piazzas).find(([, model]) => model?.under) ?? [];
    const modelOf = (part: Part) => {
      if (part === "wells") return wellsModel(rooms, features, palette);
      if (part !== "hall") return floorModel(part, rooms, features, piazzas[part], palette, { isLight });
      const below = Number(above) - 1;
      return opening
        ? floorModel(below, rooms, features, piazzas[below], palette, { area: opening.under, isLight })
        : null;
    };
    const isFirst = (part: Part) =>
      !isOnGround(first.current) &&
      (part === first.current || (part === "hall" && first.current === Number(above)));
    const left = PARTS.filter(
      (part) => typeof part === "string" || rooms.some((room) => room.floor === part),
    ).sort((a, b) => Number(isFirst(b)) - Number(isFirst(a)));
    const built: FloorFiles = {};
    // Once for all the floors. Piazza is worked out from the same rooms.
    let source: string | undefined;
    // One at a time, so that a scroll or a tap in between is not held up.
    const buildNext = () => {
      const part = left.shift();
      if (part === undefined) return setFiles(built);
      source ??= dataHash([rooms, features, palette, isLight]);
      const file = mapModel(`floor-${part}`, source, () => modelOf(part));
      if (file) built[part] = file;
      if (part === first.current && isFirst(part)) setFiles((others) => ({ ...others, ...built }));
      timer = setTimeout(buildNext, 0);
    };
    let timer = setTimeout(buildNext, isFirst(left[0]) ? 0 : BUILD_AFTER_MS);
    return () => clearTimeout(timer);
  }, [rooms, features, piazzas, palette, isLight]);

  return files;
}

/**
 * Takes the map from floor to floor. With animations off, or before the
 * models are ready, the floor changes at once. `shown` is the floor whose names
 * and pins are on the map, if any.
 */
export function useFloorMove(
  floor: number,
  files: FloorFiles,
  zoom: RefObject<number>,
): { move: FloorMove; shown: number | null } {
  const isAnimated = useMapAnimated();
  const [move, setMove] = useState(() => resting(floor, false));
  /** The move that is nearly over. */
  const [ending, setEnding] = useState<FloorMove | null>(null);

  // Before the screen is drawn again, or the change would wait for that first.
  useLayoutEffect(() => {
    setMove((current) =>
      moveTo(current, floor, liftHeight(zoom.current), (at) => Boolean(files[at]), isAnimated),
    );
  }, [floor, files, zoom, isAnimated]);

  useEffect(() => {
    if (move.stage === "still") return;
    const names = setTimeout(() => setEnding(move), NAMES_AFTER_MS);
    const end = setTimeout(() => setMove(nextStage), stageMs(move));
    return () => {
      clearTimeout(names);
      clearTimeout(end);
    };
  }, [move]);

  return { move, shown: shownFloor(move, ending === move) };
}

/**
 * Every floor that has its model, still or on its way. Mount it above
 * everything that the flat layers draw, and below the outlines, names and pins.
 */
export function FloorMoveLayers({ files, move }: { files: FloorFiles; move: FloorMove }) {
  const frame = useRise(move);
  return PARTS.map((part) => (
    <FloorMoveLayer
      key={part}
      part={part}
      file={files[part]}
      {...(frame ? lookIn(frame, part) : lookOf(move, part))}
    />
  ));
}

type Frame = {
  move: FloorMove;
  progress: number;
  /** Since the move began. */
  ms: number;
  /** How everything looked when this move cut another one short. */
  old: Map<Part, ModelLook> | null;
};

/**
 * Where a move has got to, anew for each frame. The map's own transitions all slow
 * down at their end, so the two floors cannot part in the middle of one, and with
 * one after the other they stopped in between.
 */
function useRise(move: FloorMove): Frame | null {
  const [frame, setFrame] = useState<Frame | null>(null);
  /** For a move that starts in the middle of another one. */
  const last = useRef<Frame | null>(null);

  useEffect(() => {
    if (move.stage !== "move") {
      last.current = null;
      // Or a later one would start with where this one was.
      const cleared = requestAnimationFrame(() => setFrame(null));
      return () => cancelAnimationFrame(cleared);
    }
    const before = last.current;
    const isTurnedRound = before?.move.from === move.to && before.move.to === move.from;
    const start = isTurnedRound ? before.progress : riseStart(move);
    const old = before && new Map(PARTS.map((part) => [part, lookIn(before, part)]));
    // From the frame before the first, so that the first one moves already.
    let since: number | null = null;
    let next = requestAnimationFrame(function draw(now) {
      if (since === null) since = now - ONE_FRAME_MS;
      const ms = now - since;
      last.current = { move, progress: riseAfter(move, start, ms), ms, old };
      setFrame(last.current);
      if (ms < RISE_MS) next = requestAnimationFrame(draw);
    });
    return () => cancelAnimationFrame(next);
  }, [move]);

  // Until a move that cuts another one short has a frame of its own, the last one of that stays.
  return move.stage === "move" ? frame : null;
}

function lookIn({ move, progress, ms, old }: Frame, part: Part): ModelLook {
  const look = lookOf(move, part, progress);
  const before = old?.get(part);
  return before ? blended(before, look, ms, part === "hall") : look;
}

function lookOf(move: FloorMove, part: Part, progress?: number): ModelLook {
  if (part === "hall") return hallLook(move, progress);
  return part === "wells" ? wellLook(move, progress) : modelLook(move, part, progress);
}

/** Only those that change are drawn again, as that is up to once for each frame. */
const FloorMoveLayer = memo(function FloorMoveLayer({
  part,
  file,
  up,
  opacity,
  upMs,
  opacityMs,
}: {
  part: Part;
  file: PlacedModel | undefined;
} & ModelLook) {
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
            // Nothing under floor 1 grows, neither here nor below the flat floor.
            modelScale: part === "wells" ? [1, 1, 1] : GROWN_MODEL,
          }}
        />
      </ShapeSource>
    </>
  );
});
