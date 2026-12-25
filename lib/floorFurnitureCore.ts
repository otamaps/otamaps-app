/**
 * What stands on floors 3 and 4, in 3D. For floor 3 see `greenHallwayCore`. A student who goes to the school drew floor 4 on
 * the plan in `scripts/floor-editor` on 2026-12-25: the library, the kitchen,
 * the meeting rooms, the WC and the sofas. The doors are not here, as they are
 * being modelled for every floor at once.
 *
 * Everything is in metres from the corner that the floor's outline starts
 * from, along the building and across it to the south. A piece that was drawn
 * a little way into a wall stands against that wall instead.
 */

import { greenHallway } from "./greenHallwayCore";
import type { LngLat } from "./mapShapeCore";
import {
  block,
  type FurnitureKind,
  type FurniturePart,
  LEG_M,
  longTable,
  type Place,
  roundTable,
  sofa,
  TABLE_THICKNESS_M,
  TABLE_TOP_M,
} from "./piazzaFurnitureCore";

export type FloorFurnitureKind =
  | FurnitureKind
  /** Painted on the floor under a table. */
  | "shadow"
  | "shelf"
  | "bookRed"
  | "bookPlum"
  | "bookOrange"
  | "bookYellow"
  | "cabinet"
  | "worktop"
  | "fridge"
  | "partition"
  | "toilet"
  /** The hallways of floor 3: see `greenHallwayCore`. */
  | "pillar"
  | "coatShelf"
  | "coatShelfInside"
  | "wallBar"
  | "blackSofa"
  | "blackSofaSeat"
  /** The lifts and the staircase beside them: see `liftHallCore`. */
  | "liftWall"
  | "liftDoor"
  | "liftSeam"
  | "liftCabin"
  | "step"
  | "stepEdge"
  | "stairRail";

export type FloorFurniturePart = Omit<FurniturePart, "kind" | "part"> & {
  kind: FloorFurnitureKind;
  /** How much darker it is than its kind, from 0 to 1: a step far below the floor. */
  dark?: number;
};

type Spot = [along: number, across: number];

const FLOOR = 4;
/** The north-west corner of the floor's outline, and how far the building is turned from due east. */
const CORNER: LngLat = [24.818738, 60.18379];
const TURNED = (9.2616 * Math.PI) / 180;
const METRES_PER_DEGREE = 111_320;

/** Lower than the walls, like everything else on the map. */
const SHELF_TOP_M = 0.95;
const SHELF_BOARD_M = 0.05;
const SHELVES = 3;
/** How far the boards stand out in front of the books. */
const BOOKS_BEHIND_M = 0.05;
/** One colour of books, and the share of the space between two boards that they fill. */
const BOOKS_M = 0.32;
const BOOKS_FILL = [0.85, 0.7, 0.8, 0.6, 0.75];
const BOOKS: FloorFurnitureKind[] = ["bookRed", "bookPlum", "bookYellow", "bookOrange", "bookPlum"];

const CABINET_TOP_M = 0.4;
const WORKTOP_M = 0.05;
const WORKTOP_OUT_M = 0.04;
const FRIDGE_M = 0.7;
const FRIDGE_TOP_M = 0.9;

const PARTITION_M = 0.06;
const PARTITION_TOP_M = 0.9;
/** The opening in the front of a cubicle, where its door goes. */
const CUBICLE_OPENING_M = 0.7;
const BOWL_TOP_M = 0.2;
const CISTERN_TOP_M = 0.4;

const quarter = Math.PI / 2;

/** Where a point of the plan lies on the map. */
export const place: Place = (along, across) => {
  const [cos, sin] = [Math.cos(TURNED), Math.sin(TURNED)];
  const perLng = METRES_PER_DEGREE * Math.cos((CORNER[1] * Math.PI) / 180);
  return [
    CORNER[0] + (along * cos + across * sin) / perLng,
    CORNER[1] + (along * sin - across * cos) / METRES_PER_DEGREE,
  ];
};

export function box(
  kind: FloorFurnitureKind,
  at: Spot,
  [length, width]: [number, number],
  base: number,
  top: number,
  angle = 0,
): FloorFurniturePart {
  return { kind, ring: block(place, at, length, width, angle), base, top };
}

/** The table's own parts, and its shadow, without which a white table is lost on a pale floor. */
function withShadow(parts: FurniturePart[]): FloorFurniturePart[] {
  const shadows = parts
    .filter(({ part }) => part === "top")
    .map(({ ring }): FloorFurniturePart => ({ kind: "shadow", ring, base: 0, top: 0 }));
  return [...shadows, ...parts.map(({ kind, ring, base, top }) => ({ kind, ring, base, top }))];
}

function desk(at: Spot, length: number, width: number, angle: number): FloorFurniturePart[] {
  const under = TABLE_TOP_M - TABLE_THICKNESS_M;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const end = length / 2 - 0.1;
  return [
    { kind: "shadow", ring: block(place, at, length, width, angle), base: 0, top: 0 },
    box("table", at, [length, width], under, TABLE_TOP_M, angle),
    ...[-end, end].map((along) =>
      box("table", [at[0] + along * cos, at[1] + along * sin], [LEG_M, width * 0.8], 0, under, angle),
    ),
  ];
}

/** Shelves that run across the building, open to the west and east, or only to the west. */
function bookshelf(
  [along, across]: Spot,
  depth: number,
  length: number,
  open: "both" | "west",
  index: number,
): FloorFurniturePart[] {
  const west = along - depth / 2;
  const back = open === "both" ? along : along + depth / 2 - SHELF_BOARD_M / 2;
  const each = SHELF_TOP_M / SHELVES;
  const inside = length - 2 * SHELF_BOARD_M;
  const groups = Math.floor(inside / BOOKS_M);
  const sides = open === "both" ? [-1, 1] : [-1];
  const deep = back - west - SHELF_BOARD_M / 2 - BOOKS_BEHIND_M;
  return [
    box("shelf", [back, across], [SHELF_BOARD_M, length], 0, SHELF_TOP_M),
    ...[-1, 1].map((end) =>
      box(
        "shelf",
        [along, across + (end * (length - SHELF_BOARD_M)) / 2],
        [depth, SHELF_BOARD_M],
        0,
        SHELF_TOP_M,
      ),
    ),
    // No board over the top row: from above it hid every book, and the shelf looked like a crate.
    ...Array.from({ length: SHELVES }, (_, i) =>
      box("shelf", [along, across], [depth, inside], i * each, i * each + SHELF_BOARD_M),
    ),
    ...sides.flatMap((side) =>
      Array.from({ length: SHELVES * groups }, (_, i) => {
        const level = Math.floor(i / groups);
        const mixed = i * 3 + level * 2 + index + (side > 0 ? 2 : 0);
        const base = level * each + SHELF_BOARD_M;
        const fill = BOOKS_FILL[(i + level + index) % BOOKS_FILL.length];
        return box(
          BOOKS[mixed % BOOKS.length],
          [
            back + side * (SHELF_BOARD_M / 2 + deep / 2),
            across + ((i % groups) - (groups - 1) / 2) * (inside / groups),
          ],
          [deep, inside / groups],
          base,
          base + (each - SHELF_BOARD_M) * fill,
        );
      }),
    ),
  ];
}

/** Cabinets along the kitchen's west wall, with the fridge at their northern end. */
function kitchen([west, north]: Spot, depth: number, length: number): FloorFurniturePart[] {
  const middle = west + depth / 2;
  const cabinets = length - FRIDGE_M;
  const across = north + FRIDGE_M + cabinets / 2;
  return [
    box("fridge", [middle, north + FRIDGE_M / 2], [depth, FRIDGE_M], 0, FRIDGE_TOP_M),
    box("cabinet", [middle, across], [depth, cabinets], 0, CABINET_TOP_M),
    box(
      "worktop",
      [middle + WORKTOP_OUT_M / 2, across],
      [depth + WORKTOP_OUT_M, cabinets],
      CABINET_TOP_M,
      CABINET_TOP_M + WORKTOP_M,
    ),
  ];
}

/**
 * WC cubicles in a line across the building, from `north` on, with the
 * toilets at the wall `back` and the openings towards `front`.
 */
function cubicles(
  back: number,
  front: number,
  north: number,
  width: number,
  count: number,
): FloorFurniturePart[] {
  const way = Math.sign(front - back);
  const middle = (back + front) / 2;
  const depth = Math.abs(front - back);
  const post = (width - CUBICLE_OPENING_M) / 2;
  return [
    ...Array.from({ length: count + 1 }, (_, i) =>
      box("partition", [middle, north + i * width], [depth, PARTITION_M], 0, PARTITION_TOP_M),
    ),
    ...Array.from({ length: count }, (_, i) => {
      const across = north + (i + 0.5) * width;
      return [
        ...[-1, 1].map((side) =>
          box(
            "partition",
            [front - (way * PARTITION_M) / 2, across + (side * (width - post)) / 2],
            [PARTITION_M, post],
            0,
            PARTITION_TOP_M,
          ),
        ),
        box("toilet", [back + way * 0.12, across], [0.2, 0.42], 0, CISTERN_TOP_M),
        box("toilet", [back + way * 0.43, across], [0.42, 0.34], 0, BOWL_TOP_M),
      ];
    }).flat(),
  ];
}

/** Everything that stands on this floor. */
export function floorFurniture(floor: number): FloorFurniturePart[] {
  if (floor === 3) return greenHallway();
  if (floor !== FLOOR) return [];
  return [
    // The library.
    ...bookshelf([20.6, 13.6], 0.9, 1.9, "both", 0),
    ...bookshelf([22.2, 13.6], 0.9, 2, "both", 1),
    ...bookshelf([24.27, 14], 0.45, 3.1, "west", 2),
    ...desk([23.3, 16.4], 1.4, 0.7, quarter),
    ...sofa(place, [20.1, 16.72], Math.PI),
    // Hengailu, and the hallway between 4219 and 4223.
    ...sofa(place, [18.2, 2.9], -quarter, 3, 1.5),
    ...sofa(place, [41.67, 1.68], -quarter, 2.4, 0.9),
    ...sofa(place, [41.67, 4.12], -quarter, 2.4, 0.9),
    // The WC beside the library, and the one beside 4270, whose door is between its two rows.
    ...cubicles(17.36, 19.25, 6.55, 1.32, 3),
    ...cubicles(22.93, 21.05, 6.55, 1.32, 3),
    ...cubicles(46.02, 47.65, 6.5, 1.26, 3),
    ...cubicles(50.45, 48.82, 6.5, 1.26, 3),
    // The kitchen.
    ...kitchen([24.76, 6.6], 0.8, 3.78),
    ...withShadow(longTable(place, [27.5, 8.5], -quarter, 0, 2.1, 3)),
    // The meeting rooms.
    ...withShadow(longTable(place, [30.05, 8.5], 0, 1, 1.4, 2)),
    ...withShadow(longTable(place, [33.75, 8.5], 0, 2, 2.9, 4)),
    ...withShadow(longTable(place, [42.5, 8.5], 0, 3, 2.9, 4)),
    ...withShadow(roundTable(place, [52.1, 8], [0, 1, 2, 3].map((turn) => turn * quarter))),
  ];
}
