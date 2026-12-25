import { accessibleWcOpenings } from "./addedRoomsCore";
import { entranceWindows, missingWall } from "./entranceCore";
import { drawnCrossWall } from "./greenHallwayCore";
import { libraryOpenings } from "./libraryCore";
import { fewerCorners } from "./lightMapCore";
import type { LngLat } from "./mapShapeCore";
import { studioWalls } from "./studioCore";
import { theatreWalls, type TheatreWall } from "./theatreCore";
import { type Cutter, cutter, without, type Place, type Range } from "./wallCutCore";

/**
 * The rooms that have something else than a wall towards the hallway, which the
 * editor cannot tell: curtains with a gap in the middle, or glass. Farrukh
 * described them all. 3226 and 3227 come from his photo of the hallway, where
 * the glass is a window in the wall.
 */

type Side = "north" | "east" | "south" | "west";
type Front = {
  kind: "curtain" | "greenCurtain" | "glass";
  /** Where the hallway is. */
  side: Side;
  /** From where to where, in metres from the left as you face it. Otherwise the whole side. */
  part?: Range;
  /** The map data has no wall here, so what is left beside that part has to be drawn. */
  isWallMissing?: boolean;
};
/** The teachers' rooms have no number. There is one at the end of either hallway of floor 3. */
const TEACHERS = "opettajat";
const FRONTS: Record<string, Front[]> = {
  "1519": [{ kind: "curtain", side: "south" }],
  "1520": [{ kind: "glass", side: "south" }],
  // The solid part is longer at the end nearer the lifts, as in 3226 and 3227. That is a guess.
  "3142": [{ kind: "glass", side: "east", part: [2, 5.8], isWallMissing: true }],
  "3144": [{ kind: "glass", side: "east", part: [2, 6.4], isWallMissing: true }],
  "3145": [{ kind: "greenCurtain", side: "east" }],
  "3146": [{ kind: "greenCurtain", side: "east" }],
  "3225": [{ kind: "greenCurtain", side: "north" }],
  "3226": [{ kind: "glass", side: "north", part: [1, 5] }],
  "3227": [{ kind: "glass", side: "north", part: [1, 5] }],
  "4219": [{ kind: "glass", side: "south" }],
  "4223": [{ kind: "glass", side: "south" }],
  // The hallway goes past them as well as up to them.
  [TEACHERS]: [
    { kind: "glass", side: "south" },
    { kind: "glass", side: "west" },
  ],
};

export type FrontKind =
  /** Every other fold is darker, or a curtain this small looks like a flat wall. */
  | "curtain"
  | "curtainFold"
  | "greenCurtain"
  | "greenCurtainFold"
  | "pane"
  | "frontWall"
  /** What the curtains hang from. */
  | "curtainRail";

export type FrontShape = {
  type: "Feature";
  geometry: { type: "Polygon"; coordinates: LngLat[][] };
  properties: { kind: FrontKind; base: number; height: number };
};

type MapRoom = Parameters<typeof theatreWalls>[1][number] & {
  title?: unknown;
  room_number?: unknown;
};

const OUT: Record<Side, [east: number, north: number]> = {
  north: [0, 1],
  east: [1, 0],
  south: [0, -1],
  west: [-1, 0],
};
const METRES_PER_DEGREE = 111_320;
/** As tall as the walls from the editor (`WALL_HEIGHT_M` in `floorModelCore`). */
const TOP_M = 1.2;
/** What is left of the wall at both ends, where the walls between the rooms meet it. */
const END_M = 0.2;
/** A wall that reaches further out than this from the room's edge is not its front, but one that meets it. */
const REACH_M = 0.25;
/** As thick as the walls from the editor. */
const WALL_M = 0.2;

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

type Line = { kind: Front["kind"]; part: Range; place: Place; walls: Range[] };

/** Those sides of the rooms, which run along the middle of the wall there. */
function frontLines(floor: number | null, rooms: MapRoom[]): Line[] {
  return rooms.flatMap((room) => {
    const number = String(room.room_number ?? "").trim();
    const fronts = FRONTS[number || String(room.title ?? "").trim().toLowerCase()];
    const ring = (room.geometry as { coordinates?: LngLat[][] } | null)?.coordinates?.[0];
    if (!fronts || room.floor !== floor || !ring || ring.length < 4) return [];
    const [lng, lat] = ring[0];
    const perLng = METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
    const points = ring.map(([x, y]) => [(x - lng) * perLng, (y - lat) * METRES_PER_DEGREE]);
    const edges = points.slice(1).map((end, i) => [points[i], end]);
    return fronts.flatMap(({ kind, side, part, isWallMissing }): Line[] => {
      const [east, north] = OUT[side];
      const out = ([[ax, ay], [bx, by]]: number[][]) => (ax + bx) * east + (ay + by) * north;
      const edge = edges.reduce((a, b) => (out(b) > out(a) ? b : a));
      // So that out of the room is to the right, which is from west to east in the south.
      const along = ([x, y]: number[]) => y * east - x * north;
      const [[x0, y0], [x1, y1]] = [...edge].sort((a, b) => along(a) - along(b));
      const length = Math.hypot(x1 - x0, y1 - y0);
      if (length <= GAP_M + 2 * END_M) return [];
      const [cos, sin] = [(x1 - x0) / length, (y1 - y0) / length];
      const place: Place = (x, y) => [
        lng + (x0 + x * cos + y * sin) / perLng,
        lat + (y0 + x * sin - y * cos) / METRES_PER_DEGREE,
      ];
      const [from, to] = part ?? [END_M, length - END_M];
      const walls: Range[] = isWallMissing ? [[0, from], [to, length]] : [];
      return [{ kind, part: [from, to], place, walls }];
    });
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
 * door and glass out of the wall towards the hallway. One wall is not there at all,
 * and one on floor 3 is drawn again in another size. The lighter map's have fewer corners.
 */
export function drawnWalls(
  floor: number | null,
  rooms: MapRoom[],
  opening?: Cutter,
  isLight = false,
): (rings: LngLat[][]) => TheatreWall[] {
  const inTheatre = theatreWalls(floor, rooms);
  const inStudio = studioWalls(floor, rooms);
  const lines = frontLines(floor, rooms);
  const withoutFronts = (rings: LngLat[][]) =>
    lines
      .filter((line) => rings[0].every((corner) => Math.abs(outOf(line, corner)) < REACH_M))
      .reduce(
        (walls, { part, place }) => without(walls, cutter(place, part, [-REACH_M, REACH_M])),
        [rings],
      )
      .flatMap(inTheatre)
      .flatMap(inStudio);
  const openings = [
    opening,
    ...accessibleWcOpenings(floor, rooms),
    ...entranceWindows(floor, rooms),
    ...missingWall(floor, rooms),
    ...drawnCrossWall(floor),
    ...libraryOpenings(floor, rooms),
  ].filter((area) => !!area);
  const parts = (rings: LngLat[][]) => openings.reduce(without, [rings]).flatMap(withoutFronts);
  // After the cuts, which are made to fit the walls as they are.
  return isLight
    ? (rings) => parts(rings).map((wall) => ({ ...wall, rings: wall.rings.map(fewerCorners) }))
    : parts;
}

/** What stands in those fronts instead of the wall. */
export function frontShapes(floor: number | null, rooms: MapRoom[]): FrontShape[] {
  return frontLines(floor, rooms).flatMap(({ kind: front, part: [from, to], place, walls }) => {
    const shapes: FrontShape[] = [];
    const add = (kind: FrontKind, [x0, x1]: Range, [y0, y1]: Range, base: number, height: number) => {
      const ring = [place(x0, y0), place(x0, y1), place(x1, y1), place(x1, y0)];
      shapes.push({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] },
        properties: { kind, base, height },
      });
    };
    const centred = (thickness: number): Range => [-thickness / 2, thickness / 2];

    for (const along of walls) add("frontWall", along, centred(WALL_M), 0, TOP_M);
    if (front !== "glass") {
      const middle = (from + to) / 2;
      for (const [start, end] of [
        [from, middle - GAP_M / 2],
        [middle + GAP_M / 2, to],
      ]) {
        const folds = Math.round((end - start) / FOLD_M);
        for (let i = 0; i < folds; i++) {
          const at = (n: number) => start + ((end - start) * n) / folds;
          const out = (i % 2) * FOLD_OUT_M;
          add(
            i % 2 ? front : `${front}Fold`,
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
