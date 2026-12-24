/**
 * The wide staircase between Studio and the southern hallway, from floor 1 down
 * to floor 0. It is built from a photo that Farrukh took on 2026-12-25 from its
 * upper end: straight down and away from you, between Studio's wall and a low
 * white one towards the hallway, with two wooden handrails on each side, a wall
 * that ends over the foot of it, and red lockers along the hallway. Farrukh
 * added that the lockers go on to the women's WC and past it, with a single door
 * between the groups that is left out. How deep they are, and where they end in
 * the west, are guesses.
 */

import { barFaces, halfOf } from "./barCore";
import type { Vec3 } from "./glbCore";
import { type LngLat, ringCentre } from "./mapShapeCore";
import { STOREY_M, toMetres } from "./piazzaCore";
import { dimmed, WALL_BACK_M, type WellFace, wellWall } from "./wellCore";

type MapRoom = { title?: unknown; floor?: number | null; geometry?: unknown };
type MapFeature = { id?: unknown; type?: unknown; floor?: number | null; geometry?: unknown };

/** What stands on floor 1 round the staircase, for the layers that draw such things. */
export type StairsDownKind = "parapet" | "redLocker" | "redLockerEdge";

export type StairsDownShape = {
  type: "Feature";
  geometry: { type: "Polygon"; coordinates: LngLat[][] };
  properties: { kind: StairsDownKind; base: number; height: number };
};

export type StairsDownFace = WellFace<
  "wall" | "stairTread" | "stairRiser" | "stairNosing" | "stairRail" | "stairBottom"
>;

export type StairsDown = {
  /** The staircase in the database, which is drawn as this instead. */
  featureId: unknown;
  /** Where floor 1 is open. */
  hole: LngLat[];
  shapes: StairsDownShape[];
  /** What is under floor 1, for a model that the floor is drawn over. */
  facesFrom: (anchor: LngLat) => StairsDownFace[];
  /** The part of the handrails over floor 1, for one that is drawn over the floor. */
  railsFrom: (anchor: LngLat) => StairsDownFace[];
};

const FLOOR = 1;
/** Studio is this near to it, and no other staircase is. */
const NEAR_M = 12;

/** As much of its colour as Piazza's floor loses, seen from the floor above. */
export const STAIRS_DARKNESS = 0.42;

const STEPS = 12;
const STEP_M = 0.5;
const RISE_M = STOREY_M / STEPS;
/** The dark strip along the front edge of each step. */
const NOSING_M = 0.07;
const NOSING_UP_M = 0.005;
/** The wall over the foot ends as high as the ceiling down there, and you walk out under it. */
const END_WALL_M = 0.5;
const PAST_END_M = 1.4;

const PARAPET_M = 0.15;
/** Lower than the walls, as in the photo, and as high as the glass round Piazza. */
const PARAPET_TOP_M = 0.9;
/** It starts a little before the first step. */
const PARAPET_BEFORE_M = 0.35;

/** How high over the steps the two rails are. */
const RAILS_UP_M = [0.8, 0.5];
const RAIL_M = 0.08;
const RAIL_THICKNESS_M = 0.1;
/** Studio's wall starts here, a little after the first step. */
const RAIL_FROM_M = 0.33;

/** From the staircase over the hallway to the wall of the building. */
const HALLWAY_M = 1.87;
/** That wall comes nearer by this much a metre. */
const HALLWAY_NARROWS = 0.0175;
const LOCKER_M = 0.5;
const LOCKER_TOP_M = 1.05;
const LOCKER_DOOR_M = 0.42;
/**
 * Along the wall of the women's WC, where they have nine doors in Farrukh's
 * photo from in front of OPK-huone, from its corner, and along the staircase.
 * Between each two is a door, with 30 cm of wall on both sides.
 */
const LOCKER_ROWS = [
  [-12.64, -8.86],
  [-7.3, -1.2],
  [0.3, 7.44],
];
/** Any narrower and the map would leave some of them out. */
const LOCKER_LINE_M = 0.05;
const LOCKER_LINE_RAISED_M = 0.005;

/** Metres down along the stairs from the first step, and from the hallway's side towards Studio's. */
type Place = (along: number, across: number) => LngLat;

const ringOf = (geometry: unknown): LngLat[] | undefined => {
  const { type, coordinates } = (geometry ?? {}) as { type?: string; coordinates?: LngLat[][] };
  return type === "Polygon" ? coordinates?.[0] : undefined;
};
const distance = (a: LngLat, b: LngLat) => Math.hypot(...toMetres(a, b));

/** The staircase, or `null` when it or one of the rooms that tell its ends apart is not in the map data. */
export function stairsDown(
  floor: number | null,
  rooms: MapRoom[],
  features: MapFeature[],
): StairsDown | null {
  if (floor !== FLOOR) return null;
  const centreOf = (title: string) =>
    ringCentre(
      ringOf(
        rooms.find(
          (room) => room.floor === FLOOR && String(room.title ?? "").trim().toLowerCase() === title,
        )?.geometry,
      ),
    );
  const [studio, opk] = [centreOf("studio"), centreOf("opk-huone")];
  if (!studio || !opk) return null;
  for (const { id, type, floor: at, geometry } of features) {
    const ring = at === FLOOR && type === "stairs" ? ringOf(geometry) : undefined;
    const centre = ringCentre(ring);
    if (ring?.length !== 5 || !centre || distance(centre, studio) > NEAR_M) continue;
    // You start at the end towards OPK-huone, and Studio is on the other side from the hallway.
    const [first, second] = ring.slice(0, 4).sort((a, b) => distance(a, opk) - distance(b, opk));
    const [low, high] =
      distance(first, studio) > distance(second, studio) ? [first, second] : [second, first];
    const at0 = ring.indexOf(low);
    const lowFoot = [ring[(at0 + 1) % 4], ring[(at0 + 3) % 4]].find((corner) => corner !== high);
    if (!lowFoot) continue;
    const [length, width] = [distance(low, lowFoot), distance(low, high)];
    const place: Place = (along, across) =>
      [0, 1].map(
        (axis) =>
          low[axis] +
          ((lowFoot[axis] - low[axis]) * along) / length +
          ((high[axis] - low[axis]) * across) / width,
      ) as LngLat;
    const area = rectangle(place, 0, PARAPET_M, length, width);
    return {
      featureId: id,
      hole: area,
      shapes: shapesOf(place, length, width),
      facesFrom: (anchor) => [
        ...facesOf(place, length, width, anchor),
        ...railFaces(place, width, anchor, -1),
      ],
      railsFrom: (anchor) => railFaces(place, width, anchor, 1),
    };
  }
  return null;
}

function rectangle(place: Place, x0: number, y0: number, x1: number, y1: number): LngLat[] {
  return [place(x0, y0), place(x1, y0), place(x1, y1), place(x0, y1), place(x0, y0)];
}

function shape<Kind extends string>(kind: Kind, ring: LngLat[], base: number, height: number) {
  return {
    type: "Feature" as const,
    geometry: { type: "Polygon" as const, coordinates: [ring] },
    properties: { kind, base, height },
  };
}

/** A group of red lockers, from one place to another along a wall and out from it. */
export function redLockers(place: Place, from: number, to: number) {
  const block = (kind: "redLocker" | "redLockerEdge", x0: number, x1: number, raised: number) =>
    shape(kind, rectangle(place, x0, 0, x1, LOCKER_M + raised), 0, LOCKER_TOP_M + raised);
  const doors = Math.round((to - from) / LOCKER_DOOR_M);
  return [
    block("redLocker", from, to, 0),
    ...Array.from({ length: doors - 1 }, (_, i) => {
      const at = from + ((to - from) * (i + 1)) / doors - LOCKER_LINE_M / 2;
      return block("redLockerEdge", at, at + LOCKER_LINE_M, LOCKER_LINE_RAISED_M);
    }),
  ];
}

function shapesOf(place: Place, length: number, width: number): StairsDownShape[] {
  /** Against the wall, which is not quite in line with the staircase. */
  const byWall: Place = (along, out) => place(along, along * HALLWAY_NARROWS - HALLWAY_M + out);
  const lockers = LOCKER_ROWS.flatMap(([from, to]) => redLockers(byWall, from, to));
  const parapet = rectangle(place, -PARAPET_BEFORE_M, 0, length, PARAPET_M);
  return [shape("parapet", parapet, 0, PARAPET_TOP_M), ...lockers];
}

/** The handrails over floor 1 (1) or under it (-1). */
function railFaces(place: Place, width: number, anchor: LngLat, side: 1 | -1): StairsDownFace[] {
  const middles = [PARAPET_M + RAIL_M / 2, width - RAIL_M / 2];
  return RAILS_UP_M.flatMap((over) =>
    middles.flatMap((across) => {
      const path = [RAIL_FROM_M, (STEPS - 1) * STEP_M].map(
        (along): Vec3 => [...toMetres(anchor, place(along, across)), over - (along / STEP_M) * RISE_M],
      );
      return barFaces(path, RAIL_M, RAIL_THICKNESS_M)
        .flatMap((face) => halfOf(face, side))
        .map(({ corners, facing }) => ({
          kind: "stairRail" as const,
          corners,
          dark: corners.map(([, , up]) => darknessAt(up)),
          facing,
        }));
    }),
  );
}

/** Of what is `up` metres over floor 1. */
function darknessAt(up: number): number {
  return dimmed(STAIRS_DARKNESS, Math.min(Math.max(-up / STOREY_M, 0), 1));
}

function facesOf(place: Place, length: number, width: number, anchor: LngLat): StairsDownFace[] {
  const flat = (along: number, across: number) => toMetres(anchor, place(along, across));
  const at = (along: number, across: number, up: number): Vec3 => [...flat(along, across), up];
  const face = (kind: StairsDownFace["kind"], corners: Vec3[], facing: Vec3): StairsDownFace => ({
    kind,
    corners,
    dark: corners.map(([, , up]) => darknessAt(up)),
    facing,
  });
  const [low, high] = [PARAPET_M - WALL_BACK_M, width + WALL_BACK_M];
  const start = -WALL_BACK_M;
  const UP: Vec3 = [0, 0, 1];
  const [from, to] = [flat(0, 0), flat(length, 0)];
  const down: Vec3 = [(to[0] - from[0]) / length, (to[1] - from[1]) / length, 0];
  const level = (kind: StairsDownFace["kind"], x0: number, x1: number, up: number) =>
    face(kind, [at(x0, low, up), at(x1, low, up), at(x1, high, up), at(x0, high, up)], UP);

  const steps = Array.from({ length: STEPS }, (_, i) => {
    const [edge, up] = [i * STEP_M, -i * RISE_M];
    const next = up - RISE_M;
    const riser = face(
      "stairRiser",
      [at(edge, low, next), at(edge, high, next), at(edge, high, up), at(edge, low, up)],
      down,
    );
    // The last one goes down to floor 0 itself.
    if (i === STEPS - 1) return [riser];
    return [
      i === 0 ? { ...riser, corners: riser.corners.map(([x, y, z]): Vec3 => [x + down[0] * start, y + down[1] * start, z]) } : riser,
      level("stairTread", i === 0 ? start : edge, edge + STEP_M, next),
      level("stairNosing", edge + STEP_M - NOSING_M, edge + STEP_M, next + NOSING_UP_M),
    ];
  }).flat();

  const middle = flat(length / 2, width / 2);
  const past = length + PAST_END_M;
  const walls = [
    ...wellWall(flat(start, low), flat(past, low), middle, STOREY_M, STAIRS_DARKNESS),
    ...wellWall(flat(start, high), flat(past, high), middle, STOREY_M, STAIRS_DARKNESS),
    ...wellWall(flat(past, low), flat(past, high), middle, STOREY_M, STAIRS_DARKNESS),
    ...wellWall(
      flat(length + WALL_BACK_M, low),
      flat(length + WALL_BACK_M, high),
      middle,
      STOREY_M,
      STAIRS_DARKNESS,
      END_WALL_M,
    ),
  ];

  const foot = (STEPS - 1) * STEP_M;
  return [...walls, level("stairBottom", foot, past, -STOREY_M), ...steps];
}
