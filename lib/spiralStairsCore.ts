/**
 * Yrityskylä and the spiral staircase up to it. The room is as high up as floor
 * 2, but the only way there is from floor 1, so the editor has it as a room of
 * floor 1 with a staircase in one corner. It is drawn on floor 1 as well, but
 * where it is: its floor starts from the top of the staircase.
 *
 * Farrukh said that the staircase is a spiral one that starts square to the
 * wall, turns half round, has steps that go all the way to the walls and is
 * open in the middle, with metal railings. So it fills the end of the room.
 * Which way it turns, its colours, and how big the hole in the middle is are
 * guesses, and so are the walls round the floor up there.
 */

import { type BarFace, barFaces, postFaces } from "./barCore";
import type { Vec3 } from "./glbCore";
import { type LngLat, ringCentre } from "./mapShapeCore";
import { STOREY_M, toMetres } from "./piazzaCore";
import type { WellFace } from "./wellCore";

/** The steps, the front edge of each, the floor that they lead to and the walls round that. */
export type SpiralKind = "spiralStep" | "spiralEdge" | "upperFloor" | "upperWall";

export type SpiralShape = {
  type: "Feature";
  geometry: { type: "Polygon"; coordinates: LngLat[][] };
  properties: { kind: SpiralKind; base: number; height: number };
};

type MapRoom = { id?: unknown; title?: unknown; floor?: number | null; geometry?: unknown };
type MapFeature = { id?: unknown; type?: unknown; floor?: number | null; geometry?: unknown };

export type SpiralStairs = {
  floor: number;
  /** The staircase in the database, which is drawn as this instead. */
  featureId: unknown;
  roomId: unknown;
  /** The middle of the floor up there, for the room's name. */
  beside: LngLat;
  /** How high that floor is. */
  up: number;
  shapes: SpiralShape[];
  /** That floor, which has the colour of the room and is what you tap. */
  floorShape: SpiralShape;
  /** The railings, and the sides of the hole in the middle, for a model. */
  facesFrom: (anchor: LngLat) => SpiralFace[];
};

export type SpiralFace = WellFace<"metalRail" | "spiralWell">;

/** Half round. With this many, one of them starts in each corner of the room, so all have four corners. */
const STEPS = 12;
const STEP_TURN = Math.PI / STEPS;
/** The open middle that you look down through, from its centre to the steps. */
const WELL_M = 0.42;
/** How much of its colour it loses at the bottom, and how far that is over the room's floor on floor 1. */
const WELL_DARKNESS = 0.78;
const WELL_BOTTOM_M = 0.11;
/** Every other corner of its round is one of a step. */
const HALF_TURN = STEP_TURN / 2;

const FLOOR_M = 0.15;
/** As tall and thick as the walls from the editor (`WALL_HEIGHT_M` in `floorModelCore`), and standing on those. */
const WALL_TOP_M = 1.2;
const WALL_M = 0.2;

/** How high the bars of the railings are over the steps and the floor. */
const RAIL_BARS_M = [0.6, 0.4, 0.2];
const RAIL_M = 0.05;
const LOW_BAR_M = 0.025;
const POST_M = 0.04;
const POST_EVERY_M = 0.5;
/** From the edge of the hole or the floor to the middle of the railing. */
const RAIL_FROM_EDGE_M = 0.05;
/** The front edge of a step, which tells it from the next one when you look straight down. */
const EDGE_TURN = (2.5 * Math.PI) / 180;
const EDGE_UP_M = 0.012;
const RISE_M = STOREY_M / STEPS;

const outerRing = (geometry: unknown): LngLat[] | undefined =>
  (geometry as { type?: string; coordinates?: LngLat[][] } | null)?.type === "Polygon"
    ? (geometry as { coordinates: LngLat[][] }).coordinates[0]
    : undefined;

/** How far a place is inside a ring with no corner pointing inwards; negative outside it. */
function depthIn(ring: LngLat[], place: LngLat): number {
  const corners = ring.map((corner) => toMetres(place, corner));
  const sides = corners.slice(1).flatMap(([x2, y2], i) => {
    const [x1, y1] = corners[i];
    const length = Math.hypot(x2 - x1, y2 - y1);
    return length < 0.01 ? [] : [(x1 * y2 - x2 * y1) / length];
  });
  return Math.max(Math.min(...sides), Math.min(...sides.map((side) => -side)));
}

/** Yrityskylä's staircase, or `null` on a floor without it. */
export function spiralStairs(
  floor: number | null,
  rooms: MapRoom[],
  features: MapFeature[],
): SpiralStairs | null {
  const room = rooms.find(
    (candidate) =>
      candidate.floor === floor &&
      String(candidate.title ?? "").trim().toLowerCase() === "yrityskylä",
  );
  const walls = outerRing(room?.geometry);
  const middle = ringCentre(walls);
  if (floor === null || !room || !walls || !middle) return null;

  for (const { id, type, floor: at, geometry } of features) {
    if (at !== floor || type !== "stairs") continue;
    const centre = ringCentre(outerRing(geometry));
    if (!centre || depthIn(walls, centre) <= 0) continue;
    const { place, half, length } = roomFrom(walls, centre);
    return {
      floor,
      featureId: id,
      roomId: room.id,
      beside: place((half + length) / 2, half),
      up: STOREY_M,
      shapes: shapesOf(place, half, length),
      floorShape: floorOf(place, half, length),
      facesFrom: (anchor) => facesOf(place, half, anchor),
    };
  }
  return null;
}

type Place = (out: number, across: number) => LngLat;

/**
 * A four-cornered room in metres out from the end that the staircase is at, and
 * across from its northern side. `half` is half its width.
 */
function roomFrom(walls: LngLat[], stairs: LngLat): { place: Place; half: number; length: number } {
  const corners = walls.slice(0, 4);
  const distance = (a: LngLat, b: LngLat) => Math.hypot(...toMetres(a, b));
  const sides = corners.map((from, i) => {
    const to = corners[(i + 1) % 4];
    const middle: LngLat = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    return { i, width: distance(from, to), away: distance(stairs, middle) };
  });
  // Of the two ends of the room, the nearer one.
  const [end] = sides
    .sort((a, b) => a.width - b.width)
    .slice(0, 2)
    .sort((a, b) => a.away - b.away);
  const [a, b, c, d] = [0, 1, 2, 3].map((step) => corners[(end.i + step) % 4]);
  // The lowest steps are the nearest to you as the map opens, or the others would hide them.
  const [near, far, nearOut] = a[1] > b[1] ? [a, b, d] : [b, a, c];
  const length = distance(near, nearOut);
  return {
    half: end.width / 2,
    length,
    place: (out, across) =>
      [0, 1].map(
        (axis) =>
          near[axis] +
          ((nearOut[axis] - near[axis]) * out) / length +
          ((far[axis] - near[axis]) * across) / end.width,
      ) as LngLat,
  };
}

function shapeOf(kind: SpiralKind, corners: LngLat[], base: number, height: number): SpiralShape {
  return {
    type: "Feature",
    geometry: { type: "Polygon", coordinates: [[...corners, corners[0]]] },
    properties: { kind, base, height },
  };
}

/**
 * Round a middle that is as far from the end of the room as from its sides:
 * from 0, square to the northern wall, by way of the end of the room to the
 * southern one, half a turn on. The floor up there is on the other half.
 */
function roundOf(place: Place, half: number) {
  return (angle: number, out: number) =>
    place(half - out * Math.sin(angle), half - out * Math.cos(angle));
}

function shapesOf(place: Place, half: number, length: number): SpiralShape[] {
  const at = roundOf(place, half);
  const toWall = (angle: number) =>
    half / Math.max(Math.abs(Math.sin(angle)), Math.abs(Math.cos(angle)));
  const piece = (from: number, to: number) => [
    at(from, WELL_M),
    at(from, toWall(from)),
    at(to, toWall(to)),
    at(to, WELL_M),
  ];
  const steps = Array.from({ length: STEPS }, (_, i) => {
    const [from, to] = [i * STEP_TURN, (i + 1) * STEP_TURN];
    const top = (i + 1) * RISE_M;
    return [
      shapeOf("spiralStep", piece(from, to), top - RISE_M, top),
      shapeOf("spiralEdge", piece(from, from + EDGE_TURN), top, top + EDGE_UP_M),
    ];
  }).flat();
  const [width, end] = [2 * half, length + WALL_M];
  const walls = [
    [half, -WALL_M, end, 0],
    [half, width, end, width + WALL_M],
    [length, 0, end, width],
  ].map(([x0, y0, x1, y1]) =>
    shapeOf(
      "upperWall",
      [place(x0, y0), place(x1, y0), place(x1, y1), place(x0, y1)],
      WALL_TOP_M,
      STOREY_M + WALL_TOP_M,
    ),
  );
  return [...steps, ...walls];
}

/** From the last step to the other end of the room, with its half of the hole cut out. */
function floorOf(place: Place, half: number, length: number): SpiralShape {
  const at = roundOf(place, half);
  const hole = Array.from({ length: 2 * STEPS + 1 }, (_, i) => at(Math.PI + i * HALF_TURN, WELL_M));
  const corners = [place(half, 0), place(length, 0), place(length, 2 * half), place(half, 2 * half)];
  return shapeOf("upperFloor", [...corners, ...hole], STOREY_M - FLOOR_M, STOREY_M);
}

function facesOf(place: Place, half: number, anchor: LngLat): SpiralFace[] {
  const at = roundOf(place, half);
  const flat = (angle: number, out: number) => toMetres(anchor, at(angle, out));

  // The sides of the hole, up to each step and to the floor, darker further down.
  const darkAt = (up: number) => WELL_DARKNESS * (1 - (up - WELL_BOTTOM_M) / (STOREY_M - WELL_BOTTOM_M));
  const middle = flat(0, 0);
  const round = Array.from({ length: 4 * STEPS }, (_, i) => flat(i * HALF_TURN, WELL_M));
  const sides = round.flatMap((from, i): SpiralFace[] => {
    const to = round[(i + 1) % round.length];
    const step = Math.floor(i / 2);
    const top = step < STEPS ? (step + 1) * RISE_M : STOREY_M;
    if (top <= WELL_BOTTOM_M) return [];
    const [x, y] = [0, 1].map((axis) => middle[axis] - (from[axis] + to[axis]) / 2);
    const length = Math.hypot(x, y);
    const corners: Vec3[] = [
      [from[0], from[1], WELL_BOTTOM_M],
      [to[0], to[1], WELL_BOTTOM_M],
      [to[0], to[1], top],
      [from[0], from[1], top],
    ];
    const dark = corners.map(([, , up]) => darkAt(up));
    return [{ kind: "spiralWell", corners, dark, facing: [x / length, y / length, 0] }];
  });
  const bottom: SpiralFace = {
    kind: "spiralWell",
    corners: round.map(([x, y]) => [x, y, WELL_BOTTOM_M]),
    dark: round.map(() => WELL_DARKNESS),
    facing: [0, 0, 1],
  };

  // One railing: up along the steps, round the hole, and along the edge of the
  // floor to the northern wall. Where you step off the last step is open.
  const out = WELL_M + RAIL_FROM_EDGE_M;
  const corner = 2 * Math.PI - RAIL_FROM_EDGE_M / out;
  const turns = Array.from({ length: 4 * STEPS }, (_, i) => i * HALF_TURN).filter(
    (angle) => angle < corner - HALF_TURN / 2,
  );
  const standsOn = (angle: number) => Math.min((angle / STEP_TURN + 0.5) * RISE_M, STOREY_M);
  const wall = toMetres(anchor, place(half + RAIL_FROM_EDGE_M, 0.02));
  const path: Vec3[] = [
    ...[...turns, corner].map((angle): Vec3 => [...flat(angle, out), standsOn(angle)]),
    [wall[0], wall[1], STOREY_M],
  ];
  const bars = RAIL_BARS_M.flatMap((over, i) => {
    const thick = i ? LOW_BAR_M : RAIL_M;
    return barFaces(path.map(([x, y, up]) => [x, y, up + over]), thick, thick);
  });

  let since = 0;
  const posts = path.flatMap((spot, i) => {
    const before = path[i - 1];
    since += before ? Math.hypot(spot[0] - before[0], spot[1] - before[1]) : 0;
    const isEnd = !before || i >= path.length - 2;
    if (!isEnd && since < POST_EVERY_M) return [];
    since = 0;
    // A little into the step or the floor, as the steps go up in jumps.
    return postFaces(spot, spot[2] - RISE_M / 2, spot[2] + RAIL_BARS_M[0], POST_M);
  });
  // The last stretch is one straight piece, so its posts are counted from its ends.
  const [from, to] = path.slice(-2);
  const stretch = Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / POST_EVERY_M);
  for (let i = 1; i < stretch; i++) {
    const spot = [0, 1].map((axis) => from[axis] + ((to[axis] - from[axis]) * i) / stretch);
    posts.push(...postFaces(spot, STOREY_M, STOREY_M + RAIL_BARS_M[0], POST_M));
  }

  const metal = ({ corners, facing }: BarFace): SpiralFace => ({
    kind: "metalRail",
    corners,
    dark: corners.map(() => 0),
    facing,
  });
  return [...sides, bottom, ...[...bars, ...posts].map(metal)];
}
