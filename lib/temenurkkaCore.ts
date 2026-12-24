/**
 * What stands in Temenurkka, the open corner behind Otasali on floor 1, from two
 * photos that Farrukh sent on 2026-12-25. One looks west from the hallway, with
 * Otasali's black wall on the right. The other faces that wall and is mirrored,
 * as the writing on its posters shows. Every measure is estimated from them.
 * Farrukh added the large screen by the wall towards Yrityskylä and the sofa in
 * front of it, and asked to leave out the posters, the tables, a clothes rail, the
 * television over the grey sofa and a box drum.
 */

import type { LngLat } from "./mapShapeCore";
import { toMetres } from "./piazzaCore";
import type { Place, Range } from "./wallCutCore";

type MapRoom = { title?: unknown; floor?: unknown; geometry?: unknown };

export type CornerKind =
  | "greySofa"
  | "lightSofa"
  | "piano"
  | "pianoKeys"
  | "guitar"
  | "screen"
  | "screenStand"
  | "doormat"
  /** The same glass as in front of 1520. */
  | "pane";

export type CornerShape = {
  type: "Feature";
  geometry: { type: "Polygon"; coordinates: LngLat[][] };
  properties: { kind: CornerKind; base: number; height: number };
};

const FLOOR = 1;
/** As tall as the walls from the editor (`WALL_HEIGHT_M` in `floorModelCore`). */
const WALL_TOP_M = 1.2;
/** From the room's outline, which runs along the middle of the walls, to their faces. */
const IN_NORTH_M = 0.1;
const IN_WEST_M = 0.14;
const IN_SOUTH_M = 0.15;
const LEAST_LENGTH_M = 12;
const LEAST_DEPTH_M = 5;

/** As high as the sofas on floor 2. */
const SEAT_TOP_M = 0.2;
const BACK_TOP_M = 0.42;
const ARM_TOP_M = 0.31;
const EDGE_M = 0.18;
const SOFA_DEPTH_M = 0.85;

/** The large screen, by the wall towards Yrityskylä and facing away from it. */
const SCREEN_AT_M = 0.5;
const SCREEN_WIDTH_M = 2.2;
/** The sofa runs round this place in front of it, as far out as its middle is. */
const ROUND_M: [number, number] = [0.95, 3.4];
const ROUND_RADIUS_M = 2.55;
/** The two curved pieces, in degrees from straight ahead of the screen towards the windows. */
const CURVES: Range[] = [
  [-43, -8],
  [8, 43],
];
const CURVE_PIECES = 7;

/** The glass box round the outer door, on the side of the windows. */
const BOX: Range = [6.9, 10.6];
const BOX_DEPTH_M = 1.8;
/** Half a metre of glass on its other side: the map would leave out a narrower pane. */
const BOX_DOOR: Range = [8.6, 10.1];
const PANE_M = 0.05;
const MAT_M = 1.5;
const MAT_TOP_M = 0.015;

/** Metres from the western wall and out from Otasali's, inside the room. */
function cornerPlan(floor: number | null, rooms: MapRoom[]) {
  const room = rooms.find(
    (candidate) =>
      candidate.floor === floor &&
      String(candidate.title ?? "").trim().toLowerCase() === "temenurkka",
  );
  const ring = (room?.geometry as { coordinates?: LngLat[][] } | null | undefined)?.coordinates?.[0];
  if (floor !== FLOOR || ring?.length !== 5) return null;
  // Otasali is north of it, and the hallway that it is open to is in the east.
  const byLongitude = ring.slice(0, 4).sort((a, b) => a[0] - b[0]);
  const [west, east] = [byLongitude.slice(0, 2), byLongitude.slice(2)].map((pair) =>
    pair.sort((a, b) => b[1] - a[1]),
  );
  const distance = (a: LngLat, b: LngLat) => Math.hypot(...toMetres(a, b));
  const [length, depth] = [distance(west[0], east[0]), distance(west[0], west[1])];
  if (length < LEAST_LENGTH_M || depth < LEAST_DEPTH_M) return null;
  const place: Place = (along, out) =>
    [0, 1].map(
      (axis) =>
        west[0][axis] +
        ((east[0][axis] - west[0][axis]) * (along + IN_WEST_M)) / length +
        ((west[1][axis] - west[0][axis]) * (out + IN_NORTH_M)) / depth,
    ) as LngLat;
  return { place, depth: depth - IN_NORTH_M - IN_SOUTH_M };
}

export function cornerShapes(floor: number | null, rooms: MapRoom[]): CornerShape[] {
  const plan = cornerPlan(floor, rooms);
  if (!plan) return [];
  const { place, depth } = plan;
  const shapes: CornerShape[] = [];
  const add = (
    kind: CornerKind,
    [x0, x1]: Range,
    [y0, y1]: Range,
    base: number,
    height: number,
  ) => {
    const ring = [place(x0, y0), place(x0, y1), place(x1, y1), place(x1, y0)];
    shapes.push({
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] },
      properties: { kind, base, height },
    });
  };

  // Along Otasali's wall from the west: the piano, and the sofa.
  add("piano", [2.1, 3.5], [0.06, 0.36], 0, 0.5);
  add("piano", [2.1, 3.5], [0.36, 0.62], 0, 0.27);
  add("pianoKeys", [2.2, 3.4], [0.42, 0.6], 0.27, 0.3);
  const [sofaFrom, sofaTo] = [4.45, 6.85];
  add("greySofa", [sofaFrom, sofaTo], [0.06, SOFA_DEPTH_M], 0, SEAT_TOP_M);
  add("greySofa", [sofaFrom, sofaTo], [0.06, 0.06 + EDGE_M], SEAT_TOP_M, BACK_TOP_M);
  for (const at of [sofaFrom, sofaTo - EDGE_M]) {
    add("greySofa", [at, at + EDGE_M], [0.06 + EDGE_M, SOFA_DEPTH_M], SEAT_TOP_M, ARM_TOP_M);
  }
  // On the wall.
  for (const at of [3.62, 3.98]) {
    // The body, and the neck over it, which goes into the wall: the map leaves out anything as small.
    add("guitar", [at, at + 0.26], [0, 0.13], 0.5, 0.72);
    add("guitar", [at + 0.085, at + 0.175], [-0.18, 0.1], 0.72, 0.95);
  }

  const middle = ROUND_M[1];
  const across = (width: number): Range => [middle - width / 2, middle + width / 2];
  add("screenStand", [SCREEN_AT_M - 0.3, SCREEN_AT_M + 0.3], across(1), 0, 0.03);
  add("screenStand", [SCREEN_AT_M - 0.08, SCREEN_AT_M], across(0.3), 0.03, 0.6);
  add("screen", [SCREEN_AT_M, SCREEN_AT_M + 0.08], across(SCREEN_WIDTH_M), 0.4, 1.12);

  // In pieces with a gap between them: a straight one against the outer wall, and two curved ones.
  const straight: Range = [0.6, 2.4];
  add("lightSofa", straight, [depth - SOFA_DEPTH_M, depth], 0, SEAT_TOP_M);
  add("lightSofa", straight, [depth - EDGE_M, depth], SEAT_TOP_M, BACK_TOP_M);
  const curved = ([start, end]: Range, from: number, to: number, base: number, height: number) => {
    const arc = (radius: number) =>
      Array.from({ length: CURVE_PIECES + 1 }, (_, i) => {
        const degrees = start + ((end - start) * i) / CURVE_PIECES;
        const angle = (degrees * Math.PI) / 180;
        return place(ROUND_M[0] + Math.cos(angle) * radius, middle + Math.sin(angle) * radius);
      });
    const ring = [...arc(from), ...arc(to).reverse()];
    shapes.push({
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] },
      properties: { kind: "lightSofa", base, height },
    });
  };
  const outside = ROUND_RADIUS_M + SOFA_DEPTH_M / 2;
  for (const curve of CURVES) {
    curved(curve, outside - SOFA_DEPTH_M, outside, 0, SEAT_TOP_M);
    curved(curve, outside - EDGE_M, outside, SEAT_TOP_M, BACK_TOP_M);
  }

  const front = depth - BOX_DEPTH_M;
  for (const x of BOX) add("pane", [x - PANE_M / 2, x + PANE_M / 2], [front, depth], 0, WALL_TOP_M);
  add("pane", [BOX[0], BOX_DOOR[0]], [front - PANE_M / 2, front + PANE_M / 2], 0, WALL_TOP_M);
  add("pane", [BOX_DOOR[1], BOX[1]], [front - PANE_M / 2, front + PANE_M / 2], 0, WALL_TOP_M);
  // One in front of the door, and one that covers the floor inside.
  add("doormat", BOX_DOOR, [front - PANE_M - MAT_M, front - PANE_M], 0, MAT_TOP_M);
  add("doormat", [BOX[0] + PANE_M, BOX[1] - PANE_M], [front + PANE_M, depth], 0, MAT_TOP_M);
  return shapes;
}
