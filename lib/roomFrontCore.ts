import { accessibleWcOpenings } from "./addedRoomsCore";
import { entranceWindows, missingWall } from "./entranceCore";
import { libraryOpenings } from "./libraryCore";
import type { LngLat } from "./mapShapeCore";
import { studioWalls } from "./studioCore";
import { theatreWalls, type TheatreWall } from "./theatreCore";
import { type Cutter, cutter, without, type Place, type Range } from "./wallCutCore";

/**
 * The rooms in the west of floor 1 that have something else than a wall
 * towards the hallway, which the editor cannot tell: 1519 has curtains with a
 * gap in the middle, and 1520 has glass. Farrukh described both. The hallway is
 * south of them.
 */

type Front = "curtain" | "glass";
const FRONTS: Record<string, Front> = { "1519": "curtain", "1520": "glass" };

export type FrontKind =
  /** Every other fold is darker, or a curtain this small looks like a flat wall. */
  | "curtain"
  | "curtainFold"
  | "pane"
  /** What the curtains hang from. */
  | "curtainRail";

export type FrontShape = {
  type: "Feature";
  geometry: { type: "Polygon"; coordinates: LngLat[][] };
  properties: { kind: FrontKind; base: number; height: number };
};

type MapRoom = Parameters<typeof theatreWalls>[1][number] & { room_number?: unknown };

const METRES_PER_DEGREE = 111_320;
/** As tall as the walls from the editor (`WALL_HEIGHT_M` in `floorModelCore`). */
const TOP_M = 1.2;
/** What is left of the wall at both ends, where the walls between the rooms meet it. */
const END_M = 0.2;
/** A wall that reaches further out than this from the room's edge is not its front, but one that meets it. */
const REACH_M = 0.25;

const GAP_M = 1.6;
const FOLD_M = 0.19;
/** Half as thick as a fold is deep, and how far every other one stands out. */
const CURTAIN_M = 0.06;
const FOLD_OUT_M = 0.05;
const CURTAIN_TOP_M = 1.08;
const RAIL_M = 0.06;

/** The panes stand side by side with no bars, so only the gap between them shows where one ends. */
const PANE_WIDTH_M = 1.5;
const PANE_M = 0.05;
const PANE_GAP_M = 0.03;

type Line = { front: Front; length: number; place: Place };

/** The southern edges of those rooms, which run along the middle of the wall there. */
function frontLines(floor: number | null, rooms: MapRoom[]): Line[] {
  return rooms.flatMap((room) => {
    const front = FRONTS[String(room.room_number ?? "").trim()];
    const ring = (room.geometry as { coordinates?: LngLat[][] } | null)?.coordinates?.[0];
    if (!front || room.floor !== floor || !ring || ring.length < 4) return [];
    const [lng, lat] = ring[0];
    const perLng = METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
    const points = ring.map(([x, y]) => [(x - lng) * perLng, (y - lat) * METRES_PER_DEGREE]);
    const edges = points.slice(1).map((end, i) => [points[i], end]);
    const southern = edges.reduce((a, b) => (b[0][1] + b[1][1] < a[0][1] + a[1][1] ? b : a));
    // From west to east, so that out of the room is to the right.
    const [[x0, y0], [x1, y1]] = southern.sort(([a], [b]) => a - b);
    const length = Math.hypot(x1 - x0, y1 - y0);
    if (length <= GAP_M + 2 * END_M) return [];
    const [cos, sin] = [(x1 - x0) / length, (y1 - y0) / length];
    const place: Place = (along, out) => [
      lng + (x0 + along * cos + out * sin) / perLng,
      lat + (y0 + along * sin - out * cos) / METRES_PER_DEGREE,
    ];
    return [{ front, length, place }];
  });
}

/** How far a place is out from a front. */
function outOf({ place }: Line, [lng, lat]: LngLat): number {
  const [origin, out] = [place(0, 0), place(0, 1)];
  const perLng = METRES_PER_DEGREE * Math.cos((origin[1] * Math.PI) / 180);
  return (
    (lng - origin[0]) * perLng * (out[0] - origin[0]) * perLng +
    (lat - origin[1]) * METRES_PER_DEGREE * (out[1] - origin[1]) * METRES_PER_DEGREE
  );
}

/**
 * The parts of a wall from the editor that are drawn: without the rooms' open
 * fronts, in the black of the theatre and of Studio where they are, and with
 * the sports hall's `opening` and the accessible WCs taken out of the blocks they
 * are in, the glass by the main entrance out of the outer wall, and the library's
 * door and glass out of the wall towards the hallway. One wall is not there at all.
 */
export function drawnWalls(
  floor: number | null,
  rooms: MapRoom[],
  opening?: Cutter,
): (rings: LngLat[][]) => TheatreWall[] {
  const inTheatre = theatreWalls(floor, rooms);
  const inStudio = studioWalls(floor, rooms);
  const lines = frontLines(floor, rooms);
  const withoutFronts = (rings: LngLat[][]) =>
    lines
      .filter((line) => rings[0].every((corner) => Math.abs(outOf(line, corner)) < REACH_M))
      .reduce(
        (walls, { length, place }) =>
          without(walls, cutter(place, [END_M, length - END_M], [-REACH_M, REACH_M])),
        [rings],
      )
      .flatMap(inTheatre)
      .flatMap(inStudio);
  const openings = [
    opening,
    ...accessibleWcOpenings(floor, rooms),
    ...entranceWindows(floor, rooms),
    ...missingWall(floor, rooms),
    ...libraryOpenings(floor, rooms),
  ].filter((area) => !!area);
  return (rings) => openings.reduce(without, [rings]).flatMap(withoutFronts);
}

/** What stands in those fronts instead of the wall. */
export function frontShapes(floor: number | null, rooms: MapRoom[]): FrontShape[] {
  return frontLines(floor, rooms).flatMap(({ front, length, place }) => {
    const shapes: FrontShape[] = [];
    const add = (kind: FrontKind, [x0, x1]: Range, [y0, y1]: Range, base: number, height: number) => {
      const ring = [place(x0, y0), place(x0, y1), place(x1, y1), place(x1, y0)];
      shapes.push({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] },
        properties: { kind, base, height },
      });
    };
    const [from, to] = [END_M, length - END_M];
    const centred = (thickness: number): Range => [-thickness / 2, thickness / 2];

    if (front === "curtain") {
      const middle = length / 2;
      for (const [start, end] of [
        [from, middle - GAP_M / 2],
        [middle + GAP_M / 2, to],
      ]) {
        const folds = Math.round((end - start) / FOLD_M);
        for (let i = 0; i < folds; i++) {
          const at = (n: number) => start + ((end - start) * n) / folds;
          const out = (i % 2) * FOLD_OUT_M;
          add(
            i % 2 ? "curtain" : "curtainFold",
            [at(i), at(i + 1)],
            [out - CURTAIN_M, out + CURTAIN_M],
            0,
            CURTAIN_TOP_M,
          );
        }
      }
      add("curtainRail", [from, to], centred(RAIL_M), CURTAIN_TOP_M, CURTAIN_TOP_M + RAIL_M);
    } else {
      const panes = Math.round((to - from) / PANE_WIDTH_M);
      const width = (to - from + PANE_GAP_M) / panes;
      for (let i = 0; i < panes; i++) {
        const at = from + i * width;
        add("pane", [at, at + width - PANE_GAP_M], centred(PANE_M), 0, TOP_M);
      }
    }
    return shapes;
  });
}
