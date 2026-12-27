/**
 * What stands on floors 3 and 4, in 3D, and the buffet on floor 1. For floor 3 see `greenHallwayCore`. A student who goes to the school drew floor 4 on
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
  /** The buffet in Ruokalinjasto. */
  | "buffet"
  | "buffetTop"
  | "plate"
  | "foodGreen"
  | "foodRed"
  | "foodOrange"
  | "foodYellow"
  | "foodBrown"
  | "foodWhite"
  | "water"
  | "milk"
  | "woodenTable"
  | "bread"
  | "butter"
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

/**
 * The two buffets in Ruokalinjasto, with people along both sides of each
 * (`lunchLineCore`). Farrukh told that, and the order of the food on
 * 2026-12-26: salads, a gap, the dry part of the main course, its sauce or a
 * second main course, and water and milk. The sizes and places are made up.
 */
const BUFFETS_ACROSS = [7.4, 10.4];
/** The end where people come in. What follows is in metres from it. */
const BUFFET_EAST_M = 52;
const BUFFET_DEPTH_M = 0.95;
const BUFFET_COUNTERS: [from: number, to: number][] = [[0, 4.1], [5.1, 11]];
const BUFFET_TOP_M = 0.4;
const BUFFET_BOARD_M = 0.04;
/** Where the trays slide, along both sides. */
const TRAY_RAIL_M = 0.24;
const TRAY_RAIL_TOP_M = 0.32;
/** What stands on the counters: its middle, its length, how far across it reaches and how tall it is. */
type Dish = [kind: FloorFurnitureKind, from: number, length: number, width: number, height: number];
const DISHES: Dish[] = [
  ["foodGreen", 1.25, 0.66, 0.65, 0.05],
  ["foodRed", 2.05, 0.66, 0.65, 0.05],
  ["foodGreen", 2.85, 0.66, 0.65, 0.05],
  ["foodOrange", 3.65, 0.66, 0.65, 0.05],
  // Pasta, rice and potatoes.
  ["foodYellow", 5.6, 0.66, 0.65, 0.05],
  ["foodWhite", 6.4, 0.66, 0.65, 0.05],
  ["foodYellow", 7.2, 0.66, 0.65, 0.05],
  // The sauce and the second main course.
  ["foodBrown", 8, 0.66, 0.65, 0.05],
  ["foodOrange", 8.8, 0.66, 0.65, 0.05],
  // Dispensers.
  ["water", 9.7, 0.45, 0.5, 0.3],
  ["milk", 10.4, 0.45, 0.5, 0.3],
];
const PLATES_FROM_M = 0.45;
const PLATE_M = 0.34;
const PLATES_TOP_M = 0.16;
/**
 * The wooden table with bread and butter in the hallway, between the pillar by
 * the red lockers and Piazza's corner. Its place and size are measured from
 * the circle Farrukh drew on a screenshot on 2026-12-26.
 */
const BREAD_TABLE = { at: [43.1, -0.17] as Spot, length: 1.4, width: 1.8 };
const BREAD_BOARD_M = 0.03;
const BREAD_TOP_M = 0.1;
const BUTTER_TOP_M = 0.06;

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

function buffet(across: number): FloorFurniturePart[] {
  const top = BUFFET_TOP_M + BUFFET_BOARD_M;
  const at = (from: number, out = 0): Spot => [BUFFET_EAST_M - from, across + out];
  const rail = (BUFFET_DEPTH_M + TRAY_RAIL_M) / 2;
  return [
    ...BUFFET_COUNTERS.flatMap(([from, to]) => {
      const middle = (from + to) / 2;
      const length = to - from;
      return [
        box("buffet", at(middle), [length - 0.1, BUFFET_DEPTH_M - 0.1], 0, BUFFET_TOP_M),
        box("buffetTop", at(middle), [length, BUFFET_DEPTH_M], BUFFET_TOP_M, top),
        ...[-rail, rail].map((out) =>
          box("buffetTop", at(middle, out), [length, TRAY_RAIL_M], TRAY_RAIL_TOP_M - BUFFET_BOARD_M, TRAY_RAIL_TOP_M),
        ),
      ];
    }),
    ...[-0.23, 0.23].map((out) =>
      box("plate", at(PLATES_FROM_M, out), [PLATE_M, PLATE_M], top, top + PLATES_TOP_M),
    ),
    ...DISHES.map(([kind, from, length, width, height]) =>
      box(kind, at(from), [length, width], top, top + height),
    ),
  ];
}

/** Bread on a white board at either end, and two tubs of butter between them. */
function breadTable(): FloorFurniturePart[] {
  const { at: [along, across], length, width } = BREAD_TABLE;
  const under = TABLE_TOP_M - TABLE_THICKNESS_M;
  const board = TABLE_TOP_M + BREAD_BOARD_M;
  return [
    ...[-1, 1].map((side) =>
      box("woodenTable", [along, across + side * (width / 2 - 0.12)], [length * 0.85, LEG_M], 0, under),
    ),
    box("woodenTable", BREAD_TABLE.at, [length, width], under, TABLE_TOP_M),
    ...[-0.57, 0.57].flatMap((out) => [
      box("plate", [along, across + out], [1.1, 0.48], TABLE_TOP_M, board),
      ...[-0.34, 0, 0.34].map((east) =>
        box("bread", [along + east, across + out], [0.22, 0.38], board, board + BREAD_TOP_M),
      ),
    ]),
    ...[-0.25, 0.25].map((east) =>
      box("butter", [along + east, across], [0.26, 0.2], TABLE_TOP_M, TABLE_TOP_M + BUTTER_TOP_M),
    ),
  ];
}

/** Everything that stands on this floor. */
export function floorFurniture(floor: number): FloorFurniturePart[] {
  if (floor === 1) return [...BUFFETS_ACROSS.flatMap(buffet), ...breadTable()];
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
