/**
 * The tables and chairs in the hall. The long white ones were first placed
 * from photographs, and then moved to where Farrukh drew them on a picture of
 * the map on 2026-12-24, as the photographs are older: double tables north of
 * Piazza and on its deck, a row down its west side, four and three under the
 * staircases, and three in the corner beside the canteen's counter. The small
 * round ones are a floor up, behind the pillars in the north, together with
 * two sofas and the lockers.
 *
 * Everything is in metres from Piazza's north-west corner, east and south.
 */

import type { LngLat } from "./mapShapeCore";

export type FurnitureKind =
  | "table"
  | "roundTable"
  | "chairWhite"
  | "chairRed"
  | "chairOrange"
  | "chairYellow"
  | "chairGrey"
  | "locker"
  | "lockerEdge"
  | "sofa";

/** One solid piece: its outline, and the heights it lies between. */
export type FurniturePart = {
  kind: FurnitureKind;
  part: "top" | "leg" | "seat" | "back" | "arm" | "body";
  ring: LngLat[];
  base: number;
  top: number;
};

/** Where a point lies on the map. */
export type Place = (east: number, south: number) => LngLat;

/** Under half the real heights, like the walls and staircases beside them. */
export const TABLE_TOP_M = 0.34;
export const TABLE_THICKNESS_M = 0.05;
const SEAT_TOP_M = 0.2;
const SEAT_THICKNESS_M = 0.04;
const BACK_TOP_M = 0.42;

const TABLE_LENGTH_M = 2.4;
const TABLE_WIDTH_M = 0.8;
const CHAIRS_PER_SIDE = 4;
const CHAIR_M = 0.42;
const CHAIR_BACK_M = 0.07;
/** How far a chair's middle stands outside the edge of its table. */
const CHAIR_OUT_M = 0.14;
export const LEG_M = 0.08;

/** `count` tables in line, `spacing` apart, with the middle one at `middle`. */
const inLine = (count: number, middle: number, spacing: number) =>
  Array.from({ length: count }, (_, i) => middle + (i - (count - 1) / 2) * spacing);

/** Piazza's middle, where the middle pillars stand. */
const MIDDLE_EAST_M = 7.15;
/** A double table is two set end to end. */
const double = (middle: number) => inLine(2, middle, TABLE_LENGTH_M);
/** North of Piazza: eight double tables. The ninth place, in the north-east corner, is empty. */
const NORTH_EAST_M = inLine(9, MIDDLE_EAST_M, 2.15).slice(0, -1);
const NORTH_SOUTH_M = double(-4.35);
/** On the deck: seven, which take up all but 25 cm at either end between its edge and the pit. */
const DECK_EAST_M = inLine(7, MIDDLE_EAST_M, 1.8);
const DECK_SOUTH_M = double(2.65);
/** Down the west side. */
const WEST_EAST_M = -1.6;
const WEST_SOUTH_M = inLine(6, 6.1, 2);
/**
 * Under either staircase, down to where it gets too low for the backs of the
 * chairs, with one end at the wall behind it. The western ones are level with
 * the row beside them, which puts the last one just past the top landing.
 */
const UNDER_STAIRS_M = [
  ...WEST_SOUTH_M.slice(-4).map((south) => [-5.45, south]),
  ...inLine(3, 7.3, 2).map((south) => [19, south]),
] as [number, number][];
/**
 * In the corner between Ruokalinjasto and room 1317, with one end at the
 * outer wall, which is not quite square with Piazza. They stop short of the
 * line of the pillars: from there to the wall of 1317 is a hallway.
 */
const CORNER_M: [number, number][] = [[33.14, 15.85], [33.18, 17.85], [33.21, 19.85]];

const ROUND_RADIUS_M = 0.48;
/** From the middle of a pillar to that of the round table beside it. A chair just fits between the two. */
const ROUND_BESIDE_M = 1.2;

const SOFA_LENGTH_M = 2.6;
const SOFA_DEPTH_M = 0.85;
/** The back and the arms. */
const SOFA_EDGE_M = 0.2;
const SOFA_ARM_TOP_M = 0.31;
/** Between the two. */
const SOFA_GAP_M = 0.5;

/** Lower than the walls and above the railings. */
const LOCKER_TOP_M = 1.05;
/** Two lockers back to back, with doors on both sides. */
const LOCKER_DEPTH_M = 1.2;
/** A group is one solid piece. The line between two columns of doors is painted on, just clear of its surface. */
const LOCKER_DOOR_M = 0.42;
const LOCKER_LINE_M = 0.02;
const LOCKER_LINE_RAISED_M = 0.005;
/** The two groups that part Datanurkka from the hallway of floor 2, with gaps to walk through. From the photographs. */
const DATANURKKA_LOCKERS: [from: [number, number], to: [number, number]][] = [
  [[23.65, 8], [23.68, 11.1]],
  [[23.71, 13.5], [23.74, 16.6]],
];

/** The long tables' chairs: as mixed as in the hall, and the same every time the map is drawn. */
const CHAIRS: FurnitureKind[] = [
  "chairWhite", "chairRed", "chairWhite", "chairOrange", "chairWhite", "chairRed", "chairOrange",
];

/** A box `length` along its own direction and `width` across it, turned by `angle` from east to south. */
export function block(
  place: Place,
  [east, south]: [number, number],
  length: number,
  width: number,
  angle = 0,
): LngLat[] {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const corner = (along: number, across: number) =>
    place(
      east + (along * cos * length - across * sin * width) / 2,
      south + (along * sin * length + across * cos * width) / 2,
    );
  return [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), corner(-1, -1)];
}

/** A chair whose sitter looks along `angle`. */
function chair(
  place: Place,
  at: [number, number],
  angle: number,
  kind: FurnitureKind,
): FurniturePart[] {
  const behind = (CHAIR_M - CHAIR_BACK_M) / 2;
  const back: [number, number] = [
    at[0] - Math.cos(angle) * behind,
    at[1] - Math.sin(angle) * behind,
  ];
  return [
    {
      kind,
      part: "seat",
      ring: block(place, at, CHAIR_M, CHAIR_M, angle),
      base: SEAT_TOP_M - SEAT_THICKNESS_M,
      top: SEAT_TOP_M,
    },
    {
      kind,
      part: "back",
      ring: block(place, back, CHAIR_BACK_M, CHAIR_M, angle),
      base: SEAT_TOP_M,
      top: BACK_TOP_M,
    },
  ];
}

/** A long table with its chairs. `angle` is the way its long side runs. */
export function longTable(
  place: Place,
  [east, south]: [number, number],
  angle: number,
  index: number,
  length = TABLE_LENGTH_M,
  chairsPerSide = CHAIRS_PER_SIDE,
): FurniturePart[] {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const at = (along: number, across: number): [number, number] => [
    east + along * cos - across * sin,
    south + along * sin + across * cos,
  ];
  const under = TABLE_TOP_M - TABLE_THICKNESS_M;
  const spacing = length / chairsPerSide;
  const seats = Array.from({ length: chairsPerSide }, (_, i) => (i + 0.5) * spacing);
  return [
    {
      kind: "table",
      part: "top",
      ring: block(place, [east, south], length, TABLE_WIDTH_M, angle),
      base: under,
      top: TABLE_TOP_M,
    },
    ...[-1, 1].map((end): FurniturePart => ({
      kind: "table",
      part: "leg",
      ring: block(place, at(end * (length / 2 - 0.3), 0), LEG_M, TABLE_WIDTH_M * 0.7, angle),
      base: 0,
      top: under,
    })),
    ...[-1, 1].flatMap((side) =>
      seats.flatMap((along, i) =>
        chair(
          place,
          at(along - length / 2, side * (TABLE_WIDTH_M / 2 + CHAIR_OUT_M)),
          angle - (side * Math.PI) / 2,
          CHAIRS[(index * 5 + (side > 0 ? chairsPerSide : 0) + i) % CHAIRS.length],
        ),
      ),
    ),
  ];
}

/** A small round table with a chair in each of the directions, from east to south: yellow, or as `kindOf` says. */
export function roundTable(
  place: Place,
  [east, south]: [number, number],
  directions: number[],
  kindOf: (chair: number) => FurnitureKind = () => "chairYellow",
): FurniturePart[] {
  const under = TABLE_TOP_M - TABLE_THICKNESS_M;
  const round = Array.from({ length: 13 }, (_, i) => {
    const angle = ((i % 12) * Math.PI) / 6;
    return place(
      east + Math.cos(angle) * ROUND_RADIUS_M,
      south + Math.sin(angle) * ROUND_RADIUS_M,
    );
  });
  return [
    { kind: "roundTable", part: "top", ring: round, base: under, top: TABLE_TOP_M },
    {
      kind: "roundTable",
      part: "leg",
      ring: block(place, [east, south], LEG_M * 2, LEG_M * 2),
      base: 0,
      top: under,
    },
    ...directions.flatMap((angle, i) => {
      const out = ROUND_RADIUS_M + CHAIR_OUT_M;
      return chair(
        place,
        [east + Math.cos(angle) * out, south + Math.sin(angle) * out],
        angle + Math.PI,
        kindOf(i),
      );
    }),
  ];
}

/** The long tables of floor 1 that show from floor 2 as well, down through the opening. */
export function hallTables(place: Place): FurniturePart[] {
  // The way the long side runs: away from Piazza or along its north side.
  const [away, along] = [Math.PI / 2, 0];
  const long: { at: [number, number]; angle: number }[] = [
    ...NORTH_SOUTH_M.flatMap((south) =>
      NORTH_EAST_M.map((east) => ({ at: [east, south] as [number, number], angle: away })),
    ),
    ...DECK_SOUTH_M.flatMap((south) =>
      DECK_EAST_M.map((east) => ({ at: [east, south] as [number, number], angle: away })),
    ),
    ...WEST_SOUTH_M.map((south) => ({ at: [WEST_EAST_M, south] as [number, number], angle: along })),
    ...UNDER_STAIRS_M.map((at) => ({ at, angle: along })),
  ];
  return long.flatMap(({ at, angle }, i) => longTable(place, at, angle, i));
}

/** The long tables of floor 1 that have the balcony over them. */
export function cornerTables(place: Place): FurniturePart[] {
  return CORNER_M.flatMap((at, i) => longTable(place, at, 0, i));
}

/**
 * The round tables of floor 2. `backPillars` are the middles of the pillars
 * along the north side, from west to east: a table stands on either side of
 * each gap between two of them, right by the pillar and up against the glass,
 * which is `toGlass` south of the pillars' middles. Every other chair is grey.
 */
export function roundTables(
  place: Place,
  backPillars: [number, number][],
  toGlass: number,
): FurniturePart[] {
  const behind = ROUND_RADIUS_M - toGlass;
  // All the way along, as a table can have an odd number of them.
  let count = 0;
  return backPillars
    .slice(1)
    .flatMap(([east, south], i): [number, number][] => [
      [backPillars[i][0] + ROUND_BESIDE_M, backPillars[i][1] - behind],
      [east - ROUND_BESIDE_M, south - behind],
    ])
    .flatMap((at, i) => {
      // Three or four chairs, all on the northern half, as the glass is right to the south.
      const chairs = i % 2 ? 3 : 4;
      const directions = Array.from(
        { length: chairs },
        (_, chair) => Math.PI + (Math.PI * chair) / (chairs - 1),
      );
      return roundTable(place, at, directions, () => (count++ % 2 ? "chairGrey" : "chairYellow"));
    });
}

/** A sofa that is `length` along `angle`. Whoever sits in it looks a quarter turn on from there. */
export function sofa(
  place: Place,
  [east, south]: [number, number],
  angle: number,
  length = SOFA_LENGTH_M,
  depth = SOFA_DEPTH_M,
): FurniturePart[] {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  /** `along` from its middle, `out` from its back. */
  const at = (along: number, out: number): [number, number] => [
    east + along * cos + (depth / 2 - out) * sin,
    south + along * sin - (depth / 2 - out) * cos,
  ];
  return [
    {
      kind: "sofa",
      part: "seat",
      ring: block(place, at(0, depth / 2), length, depth, angle),
      base: 0,
      top: SEAT_TOP_M,
    },
    {
      kind: "sofa",
      part: "back",
      ring: block(place, at(0, SOFA_EDGE_M / 2), length, SOFA_EDGE_M, angle),
      base: SEAT_TOP_M,
      top: BACK_TOP_M,
    },
    ...[-1, 1].map((end): FurniturePart => ({
      kind: "sofa",
      part: "arm",
      ring: block(
        place,
        at((end * (length - SOFA_EDGE_M)) / 2, (SOFA_EDGE_M + depth) / 2),
        SOFA_EDGE_M,
        depth - SOFA_EDGE_M,
        angle,
      ),
      base: SEAT_TOP_M,
      top: SOFA_ARM_TOP_M,
    })),
  ];
}

/**
 * Two sofas in the gap between two pillars of floor 2, with their backs to
 * the glass. That is on the left as you go from one pillar to the other, and
 * `toGlass` away from the line between their middles.
 */
export function sofas(
  place: Place,
  from: [number, number],
  to: [number, number],
  toGlass: number,
): FurniturePart[] {
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const fromLine = toGlass - SOFA_DEPTH_M / 2;
  return inLine(2, 0, SOFA_LENGTH_M + SOFA_GAP_M).flatMap((along) =>
    sofa(
      place,
      [
        (from[0] + to[0]) / 2 + along * cos + fromLine * sin,
        (from[1] + to[1]) / 2 + along * sin - fromLine * cos,
      ],
      angle,
    ),
  );
}

/** A group of lockers in a line from one point to another. */
export function lockerGroup(
  place: Place,
  from: [number, number],
  to: [number, number],
): FurniturePart[] {
  const [east, south] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(east, south);
  const angle = Math.atan2(south, east);
  const at = (share: number): [number, number] => [from[0] + east * share, from[1] + south * share];
  const doors = Math.round(length / LOCKER_DOOR_M);
  return [
    {
      kind: "locker",
      part: "body",
      ring: block(place, at(0.5), length, LOCKER_DEPTH_M, angle),
      base: 0,
      top: LOCKER_TOP_M,
    },
    ...Array.from({ length: doors - 1 }, (_, i): FurniturePart => ({
      kind: "lockerEdge",
      part: "body",
      ring: block(
        place,
        at((i + 1) / doors),
        LOCKER_LINE_M,
        LOCKER_DEPTH_M + 2 * LOCKER_LINE_RAISED_M,
        angle,
      ),
      base: 0,
      top: LOCKER_TOP_M + LOCKER_LINE_RAISED_M,
    })),
  ];
}

export function datanurkkaLockers(place: Place): FurniturePart[] {
  return DATANURKKA_LOCKERS.flatMap(([from, to]) => lockerGroup(place, from, to));
}
