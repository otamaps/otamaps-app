/**
 * The three lifts and the main staircase beside them, in 3D. They stand in the
 * same place on every floor from 1 to 4: the lifts side by side with their
 * doors to the north, and the staircase behind them, which climbs from east to
 * west. Floor 4 is the top one, so there you look down into the stairwell.
 *
 * In the metres of `floorFurnitureCore`, along the building and across it.
 */

import { box, type FloorFurniturePart, place } from "./floorFurnitureCore";
import type { LngLat } from "./mapShapeCore";
import { STOREY_M } from "./piazzaCore";

const FIRST_FLOOR = 1;
const TOP_FLOOR = 4;

/**
 * The editor's records for this staircase, one to a floor, by id for the same
 * reason as Piazza's. They are not drawn: the steps are.
 */
const MAIN_STAIRS = new Set([
  "9ef7bc1b-27c2-4b64-9b07-e49f16c89d8c",
  "19754ac3-986c-4b6c-9031-e636ce298074",
  "f3ad7ec0-38b6-49bc-b6a7-059d033a5737",
  "2da23f10-967e-4202-b1ed-1c78b94147ae",
]);

/** Inside the walls round the lifts, which floor 1 has none of in the database. */
const WEST_M = 5.38;
const EAST_M = 12.67;
const LIFTS_NORTH_M = 7.5;
const LIFTS_SOUTH_M = 9.19;
const WALL_M = 0.22;

const LIFTS = 3;
const BETWEEN_LIFTS_M = 0.14;
const LIFT_TOP_M = 1.18;
const LIFT_FRONT_M = 0.12;
const DOORWAY_M = 1.3;
const DOOR_TOP_M = 0.98;
/** The doors stand a little inside the front, and meet in a dark line. */
const DOOR_M = 0.05;
const SEAM_M = 0.04;
const CABIN_FLOOR_M = 0.08;
/**
 * On floor 1 the outline's wall in the database runs right through the lifts.
 * There they have a roof just above it, and walls that stand out of the roof.
 */
const ROOF_M = 1.23;
const ROOFED_TOP_M = 1.27;

/** Inside the stone floor of the hall, so that it can be cut out of it. */
const STAIRS_NORTH_M = 9.45;
const STAIRS_SOUTH_M = 11.95;
/** Fewer than the real steps, as in Piazza. */
const STEPS = 14;
const NOSING_M = 0.08;
/** Where the flight to the floor above is cut off, so that its rail ends about level with the walls. */
const CLIMB_M = 0.95;
const RAIL_M = 0.07;
const RAIL_ABOVE_STEP_M = 0.28;
const GUARD_TOP_M = 0.6;
/** How much darker the lowest step of the stairwell is than the floor you look from. */
const BELOW_DARKNESS = 0.45;

const has = (floor: number) => floor >= FIRST_FLOOR && floor <= TOP_FLOOR;

/** Whether a record from the database is this staircase, on any floor. */
export function isMainStairs(id: unknown): boolean {
  return typeof id === "string" && MAIN_STAIRS.has(id);
}

/** A box between two places along the building and two across it. */
const between = (
  kind: FloorFurniturePart["kind"],
  [west, east]: [number, number],
  [north, south]: [number, number],
  base: number,
  top: number,
): FloorFurniturePart =>
  box(kind, [(west + east) / 2, (north + south) / 2], [east - west, south - north], base, top);

function lifts(floor: number): FloorFurniturePart[] {
  const each = (EAST_M - WEST_M) / LIFTS;
  const isFirst = floor === FIRST_FLOOR;
  const top = isFirst ? ROOFED_TOP_M : LIFT_TOP_M;
  const front: [number, number] = [LIFTS_NORTH_M, LIFTS_NORTH_M + LIFT_FRONT_M];
  const inside: [number, number] = [front[1], LIFTS_SOUTH_M];
  const deep: [number, number] = [LIFTS_NORTH_M, LIFTS_SOUTH_M];
  return [
    ...(isFirst
      ? [
          between("liftWall", [WEST_M - WALL_M, WEST_M], deep, 0, top),
          between("liftWall", [EAST_M, EAST_M + WALL_M], deep, 0, top),
          between(
            "liftWall",
            [WEST_M - WALL_M, EAST_M + WALL_M],
            [LIFTS_SOUTH_M, LIFTS_SOUTH_M + WALL_M],
            0,
            top,
          ),
        ]
      : []),
    ...Array.from({ length: LIFTS - 1 }, (_, i) => {
      const at = WEST_M + (i + 1) * each;
      const wall: [number, number] = [at - BETWEEN_LIFTS_M / 2, at + BETWEEN_LIFTS_M / 2];
      return between("liftWall", wall, inside, 0, top);
    }),
    ...Array.from({ length: LIFTS }, (_, i) => {
      const [west, east] = [WEST_M + i * each, WEST_M + (i + 1) * each];
      const middle = (west + east) / 2;
      const doorway: [number, number] = [middle - DOORWAY_M / 2, middle + DOORWAY_M / 2];
      const doors: [number, number] = [front[0] + 0.03, front[0] + 0.03 + DOOR_M];
      return [
        between("liftCabin", [west, east], inside, 0, isFirst ? ROOF_M : CABIN_FLOOR_M),
        between("liftWall", [west, doorway[0]], front, 0, top),
        between("liftWall", [doorway[1], east], front, 0, top),
        between("liftWall", doorway, front, DOOR_TOP_M, top),
        between("liftDoor", [doorway[0], middle - SEAM_M / 2], doors, 0, DOOR_TOP_M),
        between("liftDoor", [middle + SEAM_M / 2, doorway[1]], doors, 0, DOOR_TOP_M),
        // Behind both doors, and not only the line between them, which the map rounded away.
        between("liftSeam", doorway, [doors[1], front[1]], 0, DOOR_TOP_M),
      ];
    }).flat(),
  ];
}

/** Steps from `bottom` in the east up to one step short of `top` in the west. */
function flight(bottom: number, top: number, darkest: number): FloorFurniturePart[] {
  const deep = (EAST_M - WEST_M) / STEPS;
  return Array.from({ length: STEPS }, (_, i) => {
    const east = EAST_M - i * deep;
    const up = bottom + ((top - bottom) * (i + 1)) / (STEPS + 1);
    const dark = darkest * (1 - (i + 1) / (STEPS + 1));
    const across: [number, number] = [STAIRS_NORTH_M, STAIRS_SOUTH_M];
    return [
      { ...between("stepEdge", [east - NOSING_M, east], across, bottom, up), dark },
      { ...between("step", [east - deep, east - NOSING_M], across, bottom, up), dark },
    ];
  }).flat();
}

function stairs(floor: number): FloorFurniturePart[] {
  if (floor === TOP_FLOOR) {
    return [
      ...flight(-STOREY_M, 0, BELOW_DARKNESS),
      // Where you would fall furthest. The lifts and the outer wall close the long sides.
      between(
        "stairRail",
        [EAST_M, EAST_M + RAIL_M],
        [STAIRS_NORTH_M, STAIRS_SOUTH_M],
        0,
        GUARD_TOP_M,
      ),
    ];
  }
  const deep = (EAST_M - WEST_M) / STEPS;
  return [
    ...flight(0, CLIMB_M, 0),
    ...Array.from({ length: STEPS }, (_, i) => {
      const up = (CLIMB_M * (i + 1)) / (STEPS + 1);
      const along: [number, number] = [EAST_M - (i + 1) * deep, EAST_M - i * deep];
      return between(
        "stairRail",
        along,
        [STAIRS_SOUTH_M, STAIRS_SOUTH_M + RAIL_M],
        0,
        up + RAIL_ABOVE_STEP_M,
      );
    }),
  ];
}

/** The lifts and the staircase, on the floors that have them. */
export function liftHallParts(floor: number): FloorFurniturePart[] {
  return has(floor) ? [...lifts(floor), ...stairs(floor)] : [];
}

/** The hole in the floor that the staircase comes up through, as a closed ring, where you see into it. */
export function stairwell(floor: number): LngLat[] | null {
  if (floor !== TOP_FLOOR) return null;
  return (
    [
      [WEST_M, STAIRS_NORTH_M],
      [EAST_M, STAIRS_NORTH_M],
      [EAST_M, STAIRS_SOUTH_M],
      [WEST_M, STAIRS_SOUTH_M],
      [WEST_M, STAIRS_NORTH_M],
    ] as [number, number][]
  ).map(([along, across]) => place(along, across));
}
