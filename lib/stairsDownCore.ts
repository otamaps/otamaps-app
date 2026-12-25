/**
 * The wide staircase between Studio and the southern hallway, from floor 1 down
 * to floor 0. It is built from a photo that Farrukh took on 2026-12-25 from its
 * upper end: straight down and away from you, between Studio's wall and a low
 * white one towards the hallway, with two wooden handrails on each side, a wall
 * that ends over the foot of it, and red lockers along the hallway. Farrukh
 * added that the lockers go on to the women's WC and past it, with a single door
 * between the groups that is left out, and that the staircase has a flat landing
 * halfway. How long that is, how deep the lockers are, and where they end in
 * the west, are guesses.
 */

import { barFaces, halfOf } from "./barCore";
import type { Vec3 } from "./glbCore";
import { type LngLat, ringCentre } from "./mapShapeCore";
import { toMetres } from "./piazzaCore";
import { BASEMENT_M, dimmed, WALL_BACK_M, type WellFace, wellWall } from "./wellCore";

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
  /** Its middle, where floor 0 has it in the database too. */
  centre: LngLat;
  /** Where floor 1 is open. */
  hole: LngLat[];
  shapes: StairsDownShape[];
  /** What is under floor 1, for a model that the floor is drawn over. */
  facesFrom: (anchor: LngLat) => StairsDownFace[];
  /**
   * The staircase as it stands on floor 0, whose floor is at height 0: in the same
   * place, but in full light and between walls of its own, as no wall of floor 1 is round it.
   */
  risingFrom: (anchor: LngLat) => StairsDownFace[];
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
const RISE_M = BASEMENT_M / STEPS;
/** The sixth step is the landing. The staircase ends before the wall beside it on floor 0 does. */
const LANDING_STEP = 6;
const LANDING_M = 2.5;
/** Where a step starts, from the first one, 0. The one after the last is where the floor does. */
const edgeOf = (step: number) =>
  step * STEP_M + (step >= LANDING_STEP ? LANDING_M - STEP_M : 0);
/** Where you are down on floor 0. */
const FOOT_M = edgeOf(STEPS - 1);
/** The dark strip along the front edge of each step. */
const NOSING_M = 0.07;
const NOSING_UP_M = 0.005;
/** The wall over the foot ends as high as the ceiling down there, and you walk out under it. */
const END_WALL_M = 1.4;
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

/** How thick the walls beside it on floor 0 are, and how high over the steps: a little more than the rails. */
const SIDE_WALL_M = 0.15;
const SIDE_WALL_UP_M = 0.95;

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
      centre,
      hole: area,
      shapes: shapesOf(place, length, width),
      facesFrom: (anchor) => [
        ...facesOf(place, length, width, anchor),
        ...railFaces(place, width, anchor, -1),
      ],
      risingFrom: (anchor) =>
        [
          ...stepFaces(place, width, anchor),
          ...sideFaces(place, width, anchor),
          ...railFaces(place, width, anchor, -1),
        ].map((face) => ({
          ...face,
          corners: face.corners.map(([x, y, up]): Vec3 => [x, y, up + BASEMENT_M]),
          dark: face.dark.map(() => 0),
        })),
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

/** The handrails over floor 1 (1) or under it (-1), which are level along the landing. */
function railFaces(place: Place, width: number, anchor: LngLat, side: 1 | -1): StairsDownFace[] {
  const middles = [PARAPET_M + RAIL_M / 2, width - RAIL_M / 2];
  return RAILS_UP_M.flatMap((over) =>
    middles.flatMap((across) => {
      const path = [
        [RAIL_FROM_M, RAIL_FROM_M / STEP_M],
        [LANDING_STEP * STEP_M, LANDING_STEP],
        [edgeOf(LANDING_STEP), LANDING_STEP],
        [FOOT_M, STEPS - 1],
      ].map(
        ([along, steps]): Vec3 => [...toMetres(anchor, place(along, across)), over - steps * RISE_M],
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
  return dimmed(STAIRS_DARKNESS, Math.min(Math.max(-up / BASEMENT_M, 0), 1));
}

/** From one side of the steps to the other. */
const sidesOf = (width: number) => [PARAPET_M - WALL_BACK_M, width + WALL_BACK_M];

/** Surfaces that get darker further down, from places along the stairs. */
function drawing(place: Place, width: number, anchor: LngLat) {
  const [low, high] = sidesOf(width);
  const flat = (along: number, across: number) => toMetres(anchor, place(along, across));
  const at = (along: number, across: number, up: number): Vec3 => [...flat(along, across), up];
  const face = (kind: StairsDownFace["kind"], corners: Vec3[], facing: Vec3): StairsDownFace => ({
    kind,
    corners,
    dark: corners.map(([, , up]) => darknessAt(up)),
    facing,
  });
  const level = (kind: StairsDownFace["kind"], x0: number, x1: number, up: number) =>
    face(kind, [at(x0, low, up), at(x1, low, up), at(x1, high, up), at(x0, high, up)], [0, 0, 1]);
  const [[x0, y0], [x1, y1], [x2, y2]] = [flat(0, 0), flat(1, 0), flat(0, 1)];
  return {
    flat,
    at,
    face,
    level,
    /** The way down, and from the hallway towards Studio, as steps of one metre. */
    down: [x1 - x0, y1 - y0, 0] as Vec3,
    towardsStudio: [x2 - x0, y2 - y0, 0] as Vec3,
  };
}

function stepFaces(place: Place, width: number, anchor: LngLat): StairsDownFace[] {
  const { at, face, level, down } = drawing(place, width, anchor);
  const [low, high] = sidesOf(width);
  return Array.from({ length: STEPS }, (_, i) => {
    // The first one stands back under the edge of the floor.
    const edge = i === 0 ? -WALL_BACK_M : edgeOf(i);
    const [up, next] = [-i * RISE_M, -(i + 1) * RISE_M];
    const riser = face(
      "stairRiser",
      [at(edge, low, next), at(edge, high, next), at(edge, high, up), at(edge, low, up)],
      down,
    );
    // The last one goes down to floor 0 itself.
    if (i === STEPS - 1) return [riser];
    const end = edgeOf(i + 1);
    return [
      riser,
      level("stairTread", edge, end, next),
      level("stairNosing", end - NOSING_M, end, next + NOSING_UP_M),
    ];
  }).flat();
}

/**
 * The walls the staircase stands between on floor 0: one along each side, that
 * goes down with the steps and carries the handrails, and one across the upper
 * end. In the school they go all the way up, but then you would not see the steps.
 */
function sideFaces(place: Place, width: number, anchor: LngLat): StairsDownFace[] {
  const { at, face, down, towardsStudio } = drawing(place, width, anchor);
  const [low, high] = sidesOf(width);
  const away = ([x, y]: Vec3): Vec3 => [-x, -y, 0];
  const start = -WALL_BACK_M;
  const outer = start - SIDE_WALL_M;
  // No higher than floor 1, where its own walls go on.
  const levelAt = SIDE_WALL_UP_M / (RISE_M / STEP_M);
  const top: [along: number, up: number][] = [
    [outer, 0],
    [levelAt, 0],
    [LANDING_STEP * STEP_M, SIDE_WALL_UP_M - LANDING_STEP * RISE_M],
    [edgeOf(LANDING_STEP), SIDE_WALL_UP_M - LANDING_STEP * RISE_M],
    [FOOT_M, SIDE_WALL_UP_M - (STEPS - 1) * RISE_M],
  ];
  const across = (along: number, y0: number, y1: number, up: number, facing: Vec3) =>
    face(
      "wall",
      [at(along, y0, -BASEMENT_M), at(along, y1, -BASEMENT_M), at(along, y1, up), at(along, y0, up)],
      facing,
    );
  const walls = [
    [low - SIDE_WALL_M, low],
    [high, high + SIDE_WALL_M],
  ].flatMap(([y0, y1]) => [
    ...top.slice(1).flatMap(([x1, up1], i) => {
      const [x0, up0] = top[i];
      const panel = (across: number, facing: Vec3) =>
        face(
          "wall",
          [at(x0, across, -BASEMENT_M), at(x1, across, -BASEMENT_M), at(x1, across, up1), at(x0, across, up0)],
          facing,
        );
      return [
        panel(y0, away(towardsStudio)),
        panel(y1, towardsStudio),
        face("wall", [at(x0, y0, up0), at(x1, y0, up1), at(x1, y1, up1), at(x0, y1, up0)], [0, 0, 1]),
      ];
    }),
    across(FOOT_M, y0, y1, top[top.length - 1][1], down),
  ]);
  return [
    ...walls,
    across(outer, low - SIDE_WALL_M, high + SIDE_WALL_M, 0, away(down)),
    face("wall", [at(outer, low, 0), at(start, low, 0), at(start, high, 0), at(outer, high, 0)], [0, 0, 1]),
  ];
}

function facesOf(place: Place, length: number, width: number, anchor: LngLat): StairsDownFace[] {
  const { flat, level } = drawing(place, width, anchor);
  const [low, high] = sidesOf(width);
  const start = -WALL_BACK_M;
  const middle = flat(length / 2, width / 2);
  const past = length + PAST_END_M;
  const walls = [
    ...wellWall(flat(start, low), flat(past, low), middle, BASEMENT_M, STAIRS_DARKNESS),
    ...wellWall(flat(start, high), flat(past, high), middle, BASEMENT_M, STAIRS_DARKNESS),
    ...wellWall(flat(past, low), flat(past, high), middle, BASEMENT_M, STAIRS_DARKNESS),
    ...wellWall(
      flat(length + WALL_BACK_M, low),
      flat(length + WALL_BACK_M, high),
      middle,
      BASEMENT_M,
      STAIRS_DARKNESS,
      END_WALL_M,
    ),
  ];

  return [...walls, level("stairBottom", FOOT_M, past, -BASEMENT_M), ...stepFaces(place, width, anchor)];
}
