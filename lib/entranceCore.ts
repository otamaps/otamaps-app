/**
 * The hall inside the main entrance on floor 1, from two photos that Farrukh
 * sent on 2026-12-25: tall round tables to stand at in front of you as you come
 * in, and to your left a ring of swings and red benches along an outer wall that
 * is glass. Farrukh added that a pool table stands in front of the WC past them,
 * that two rows of coat racks stand on each side of the entrance, square to the
 * outer wall, and that some of the tables are further to the left. The other
 * tables' places are worked out from the first photo, with the two pillars in it
 * as a measure. Where exactly the rest is, and what the racks look like, is a guess.
 * The outer wall is glass on the other side of the entrance too. At the far end of
 * the hall, two groups of red lockers stand in line with the pillar by 1317 and 1318.
 * Harrin koppi has no walls towards the hall but desks, whose heights he described,
 * and a pillar at the corner where they meet.
 */

import { type BarFace, barFaces } from "./barCore";
import type { Vec3 } from "./glbCore";
import type { LngLat } from "./mapShapeCore";
import { isPiazza, STOREY_M, toMetres } from "./piazzaCore";
import { redLockers } from "./stairsDownCore";
import { type Cutter, cutter, type Place, type Range } from "./wallCutCore";
import type { WellFace } from "./wellCore";

type MapRoom = { title?: unknown; floor?: unknown; geometry?: unknown };

export type EntranceKind =
  | "standingTable"
  | "swingMat"
  | "swingFrame"
  | "swingSeat"
  | "bench"
  | "benchBack"
  | "poolTable"
  | "poolCloth"
  | "poolPocket"
  | "coatRack"
  | "coatHook"
  | "redLocker"
  | "redLockerEdge"
  | "desk"
  /** What is left of its wall near the floor, further in and in the shade of the rest. */
  | "deskFoot"
  | "deskTop"
  | "pillar"
  /** The low wall under the glass, and the posts between the panes. */
  | "windowSill"
  | "windowPost"
  | "pane";

export type EntranceShape = {
  type: "Feature";
  geometry: { type: "Polygon"; coordinates: LngLat[][] };
  properties: { kind: EntranceKind; base: number; height: number };
};

export type EntranceFace = WellFace<"tableLeg" | "swingFrame" | "glassStand">;

export type Entrance = {
  /** A corner of the hall, to put the model at. */
  corner: LngLat;
  shapes: EntranceShape[];
  /** The tables' sloping legs, what the seats hang from and the thin stands of the glass, for a model. */
  facesFrom: (anchor: LngLat) => EntranceFace[];
};

const FLOOR = 1;
const METRES_PER_DEGREE = 111_320;
/**
 * The middle of the outer wall from the corner by the entrance to the WC in the
 * east. It is part of one long wall in the map data, which says nothing about glass.
 */
const WALL: [LngLat, LngLat] = [
  [24.81917156, 60.18413711],
  [24.81943516, 60.18415867],
];
/** And of the piece of it on the other side of the entrance, from Harrin koppi's store on. */
const WEST_WALL: [LngLat, LngLat] = [
  [24.81895193, 60.18412024],
  [24.81903914, 60.18412783],
];
/**
 * The middle of a wall in the map data that the school does not have, between
 * the staircase and the men's WC and on towards Viraston linjasto.
 */
const NO_WALL: [LngLat, LngLat] = [
  [24.81896740, 60.18395713],
  [24.81901526, 60.18381137],
];
/** Piazza is this near, or the map is of something else. */
const NEAR_M = 60;

/** As tall as the walls from the editor (`WALL_HEIGHT_M` in `floorModelCore`). */
const WALL_TOP_M = 1.2;
/** What is left of the wall at both ends. */
const END_M = 0.25;
/** 40 cm, lowered as much as everything else that stands on the floor. */
const SILL_TOP_M = 0.17;
const SILL_M = 0.2;
const WINDOWS: { wall: [LngLat, LngLat]; panes: number }[] = [
  { wall: WALL, panes: 5 },
  { wall: WEST_WALL, panes: 2 },
];
const WINDOW_POST_M = 0.13;
const PANE_M = 0.05;

/** From the corner by the entrance, along the wall to the east and in from it to the south. */
const TABLES_M: [number, number][] = [
  // In front of the long tables that are furthest to the left.
  [8.3, 11.8],
  [6.3, 10.7],
  [4.4, 11.9],
  [2.2, 11.5],
  [-0.25, 11.5],
  [-3.25, 11.25],
  [-4.65, 12],
  [-7.8, 11.6],
];
const TABLE_RADIUS_M = 0.65;
/** Twice as tall as the ones you sit at, which are 0.34. True to scale, 0.52, they looked too low. */
const TABLE_TOP_M = 0.68;
const TABLE_THICKNESS_M = 0.04;
/** The legs lean outwards. */
const LEG_TOP_M = 0.36;
const LEG_FOOT_M = 0.55;
const LEG_M = 0.07;

/** Nearer to the pool table than to the entrance, which leaves room for the coat racks. */
const SWINGS_M: [number, number] = [6.6, 3.7];
const MAT_RADIUS_M = 1.75;
const MAT_TOP_M = 0.015;
const FRAME_RADIUS_M = 1.45;
const FRAME_TOP_M = 1.1;
const FRAME_POST_M = 0.17;
const FRAME_BAR_M = 0.07;
const SEATS = 6;
const SEAT_FROM_M = 0.62;
const SEAT_TO_M = 1.02;
const SEAT_WIDTH_M = 0.5;
const SEAT_UP_M = 0.16;
const SEAT_TOP_M = 0.21;
const SEAT_BACK_TOP_M = 0.44;
const SEAT_BACK_M = 0.08;
const HANGER_M = 0.035;

const BENCHES = 4;
const BENCH_LENGTH_M = 1.9;
const BENCH_DEPTH_M = 0.75;
const BENCH_BACK_M = 0.18;
const BENCH_TOP_M = 0.2;
const BENCH_BACK_TOP_M = 0.4;
/** Spread evenly from the wall by the entrance to the WC's, with this much left at both ends. */
const BENCHES_FROM_M = 0.4;

/** Its long side along the WC's wall, with room to play all round it. */
const POOL_M: [number, number] = [12.7, 3.6];
const POOL_LENGTH_M = 2.5;
const POOL_WIDTH_M = 1.4;
const POOL_TOP_M = 0.4;
/** Down from the top to the cloth, and from there to under the table. */
const POOL_RAIL_M = 0.03;
const POOL_BODY_M = 0.17;
const POOL_EDGE_M = 0.13;
const POOL_LEG_M = 0.18;
const POCKET_M = 0.17;

/**
 * The entrance is the part of the outer wall that is set back, west of the corner.
 * The middle of each rack, and from where to where it goes in from the wall. The
 * eastern two leave room for your legs on the bench behind them, and the western
 * two end where Harrin koppi does.
 */
const COAT_RACKS_M: { along: number; into: Range }[] = [
  { along: -10.8, into: [0.5, 6.45] },
  { along: -9, into: [0.5, 6.45] },
  { along: 1.1, into: [1.6, 4] },
  { along: 2.9, into: [1.6, 4] },
];
/** A shelf of three bars for hats, with the hooks on both sides under it. */
const RACK_TOP_M = 0.96;
const RACK_WIDTH_M = 0.5;
const RACK_BAR_M = 0.08;
const RACK_POST_M = 0.15;
const RACK_FOOT_TOP_M = 0.05;
const HOOKS_TOP_M = 0.8;
const HOOK_EVERY_M = 0.3;
/** A longer one has another post in the middle. */
const RACK_POSTS_EVERY_M = 3;

/**
 * From the pillar in front of 1318 to the east, in line with it: its side towards the
 * classrooms, which leaves the hallway between them as wide as it was.
 */
const BY_PILLAR: [LngLat, LngLat] = [
  [24.81955087, 60.1838555],
  [24.81972903, 60.18387048],
];
/** Ten doors each. The second ends before the tables in the corner. */
const LOCKERS_M: Range[] = [
  [0.1, 4.3],
  [5.4, 9.6],
];

/**
 * Harrin koppi: a desk as high as your chest along the side with the coat racks and
 * round the corner to halfway along the front, and from there to Helmet's wall one
 * as high as your hip, with free space under it. Short panes of glass stand on the
 * higher one, whose wall goes further in near the floor.
 */
const KOPPI: { along: Range; into: Range } = { along: [-17.28, -12.35], into: [2.4, 6.45] };
const HIGH_DESK = { top: 0.6, depth: 0.45 };
const LOW_DESK = { top: 0.4, depth: 0.65 };
const DESK_TOP_M = 0.04;
/** How much further out the top is than what is under it. */
const DESK_OVER_M = 0.06;
/** Any deeper or lower and the wall above would hide it, as the map is seen from above. */
const DESK_FOOT_TOP_M = 0.19;
const DESK_FOOT_IN_M = 0.13;
const LOW_DESK_THICKNESS_M = 0.06;
/** The stands hold the glass a little above the desk. */
const DESK_GLASS_FROM_M = HIGH_DESK.top + 0.07;
const DESK_GLASS_TOP_M = 0.91;
/** In from the outer edge of the desk to the middle of the glass. */
const DESK_GLASS_IN_M = 0.1;
/** About as wide as a pane is, and the stands at both ends of each. */
const DESK_PANE_M = 1.2;
const GLASS_STAND_M = 0.07;
/** As thick as the others in the hall. */
const PILLAR_M = 0.6;
/** How much further out than the desks, or their sides would flicker in its. */
const PILLAR_OUT_M = 0.03;

/** The middles of the stands on the two sides of the higher desk, from its ends to the pillar. */
const DESK_GLASS = (() => {
  const [[west, east], [back, front]] = [KOPPI.along, KOPPI.into];
  const toPillar = PILLAR_M - PILLAR_OUT_M;
  const stands = (start: number, stop: number) => {
    const [from, to] = [start + GLASS_STAND_M / 2, stop - GLASS_STAND_M / 2];
    const panes = Math.round((to - from) / DESK_PANE_M);
    return Array.from({ length: panes + 1 }, (_, i) => from + ((to - from) * i) / panes);
  };
  return [
    { isFront: false, at: east - DESK_GLASS_IN_M, stands: stands(back, front - toPillar) },
    { isFront: true, at: front - DESK_GLASS_IN_M, stands: stands((west + east) / 2, east - toPillar) },
  ];
})();

const lengthOf = (wall: [LngLat, LngLat]) => Math.hypot(...toMetres(...wall));
const LENGTH_M = lengthOf(WALL);

/** Metres along a wall and in from its middle. */
function placeBy(wall: [LngLat, LngLat]): Place {
  const [[lng, lat]] = wall;
  const [east, north] = toMetres(...wall).map((metres) => metres / lengthOf(wall));
  const perLng = METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
  return (along, into) => [
    lng + (along * east + into * north) / perLng,
    lat + (along * north - into * east) / METRES_PER_DEGREE,
  ];
}
const place = placeBy(WALL);

function isHere(floor: number | null, rooms: MapRoom[]): boolean {
  return (
    floor === FLOOR &&
    rooms.some((room) => {
      const corner = (room.geometry as { coordinates?: LngLat[][] } | null)?.coordinates?.[0]?.[0];
      return (
        room.floor === FLOOR &&
        isPiazza(room.title) &&
        !!corner &&
        Math.hypot(...toMetres(WALL[0], corner)) < NEAR_M
      );
    })
  );
}

/** The parts of the outer wall that are glass, to take out of the wall from the editor. */
export function entranceWindows(floor: number | null, rooms: MapRoom[]): Cutter[] {
  if (!isHere(floor, rooms)) return [];
  return WINDOWS.map(({ wall }) =>
    cutter(placeBy(wall), [END_M, lengthOf(wall) - END_M], [-END_M, END_M]),
  );
}

/** The whole of the wall that is not there, to take away. */
export function missingWall(floor: number | null, rooms: MapRoom[]): Cutter[] {
  if (!isHere(floor, rooms)) return [];
  return [cutter(placeBy(NO_WALL), [-END_M, lengthOf(NO_WALL) + END_M], [-END_M, END_M])];
}

export function entrance(floor: number | null, rooms: MapRoom[]): Entrance | null {
  return isHere(floor, rooms) ? { corner: WALL[0], shapes: shapesOf(), facesFrom: facesOf } : null;
}

/** Round the middle of the swings: `out` from it at an angle, and `beside` that line. */
function atSwings(angle: number, out: number, beside: number): [number, number] {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [SWINGS_M[0] + out * cos - beside * sin, SWINGS_M[1] + out * sin + beside * cos];
}
/** The posts are at every sixth of the round, and the seats halfway between them. */
const postAngle = (i: number) => (i * Math.PI * 2) / SEATS;
const seatAngle = (i: number) => postAngle(i + 0.5);
/** How far out the bars between the posts are at their middle, where the seats hang. */
const BAR_OUT_M = FRAME_RADIUS_M * Math.cos(Math.PI / SEATS);

function shapesOf(): EntranceShape[] {
  const shapes: EntranceShape[] = [];
  const add = (
    kind: EntranceKind,
    corners: [number, number][],
    base: number,
    height: number,
    by = place,
  ) => {
    const ring = corners.map(([along, into]) => by(along, into));
    shapes.push({
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] },
      properties: { kind, base, height },
    });
  };
  const block = (
    kind: EntranceKind,
    [x0, x1]: Range,
    [y0, y1]: Range,
    base: number,
    height: number,
    by = place,
  ) => add(kind, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], base, height, by);
  const round = (kind: EntranceKind, [x, y]: [number, number], radius: number, base: number, height: number) =>
    add(
      kind,
      Array.from({ length: 24 }, (_, i): [number, number] => {
        const angle = (i * Math.PI) / 12;
        return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
      }),
      base,
      height,
    );

  for (const { wall, panes } of WINDOWS) {
    const by = placeBy(wall);
    const [from, to] = [END_M, lengthOf(wall) - END_M];
    const width = (to - from) / panes;
    const [sill, glass]: Range[] = [[-SILL_M / 2, SILL_M / 2], [-PANE_M / 2, PANE_M / 2]];
    block("windowSill", [from, to], sill, 0, SILL_TOP_M, by);
    for (let i = 0; i < panes; i++) {
      const start = from + i * width;
      const post = i ? WINDOW_POST_M / 2 : 0;
      const last = i < panes - 1 ? WINDOW_POST_M / 2 : 0;
      if (i) block("windowPost", [start - post, start + post], sill, SILL_TOP_M, WALL_TOP_M, by);
      block("pane", [start + post, start + width - last], glass, SILL_TOP_M, WALL_TOP_M, by);
    }
  }

  shapes.push(...LOCKERS_M.flatMap(([from, to]) => redLockers(placeBy(BY_PILLAR), from, to)));

  for (const at of TABLES_M) {
    round("standingTable", at, TABLE_RADIUS_M, TABLE_TOP_M - TABLE_THICKNESS_M, TABLE_TOP_M);
  }

  round("swingMat", SWINGS_M, MAT_RADIUS_M, 0, MAT_TOP_M);
  for (let i = 0; i < SEATS; i++) {
    const [post, seat] = [postAngle(i), seatAngle(i)];
    const box = (angle: number, [near, far]: Range, wide: number): [number, number][] => [
      atSwings(angle, near, -wide / 2),
      atSwings(angle, far, -wide / 2),
      atSwings(angle, far, wide / 2),
      atSwings(angle, near, wide / 2),
    ];
    const half = FRAME_POST_M / 2;
    add("swingFrame", box(post, [FRAME_RADIUS_M - half, FRAME_RADIUS_M + half], FRAME_POST_M), 0, FRAME_TOP_M);
    // You sit with your back to the outside, and see the others.
    add("swingSeat", box(seat, [SEAT_FROM_M, SEAT_TO_M], SEAT_WIDTH_M), SEAT_UP_M, SEAT_TOP_M);
    add("swingSeat", box(seat, [SEAT_TO_M - SEAT_BACK_M, SEAT_TO_M], SEAT_WIDTH_M), SEAT_TOP_M, SEAT_BACK_TOP_M);
  }

  const wall = SILL_M / 2;
  const step = (LENGTH_M - 2 * BENCHES_FROM_M - BENCH_LENGTH_M) / (BENCHES - 1);
  for (let i = 0; i < BENCHES; i++) {
    const start = BENCHES_FROM_M + i * step;
    const along: Range = [start, start + BENCH_LENGTH_M];
    block("bench", along, [wall, wall + BENCH_DEPTH_M], 0, BENCH_TOP_M);
    block("benchBack", along, [wall, wall + BENCH_BACK_M], BENCH_TOP_M, BENCH_BACK_TOP_M);
  }

  const about = (middle: number, size: number): Range => [middle - size / 2, middle + size / 2];
  for (const { along, into } of COAT_RACKS_M) {
    const across = about(along, RACK_WIDTH_M);
    for (const side of [-1, 0, 1]) {
      const middle = along + (side * (RACK_WIDTH_M - RACK_BAR_M)) / 2;
      block("coatRack", about(middle, RACK_BAR_M), into, RACK_TOP_M - RACK_BAR_M / 2, RACK_TOP_M);
    }
    block("coatRack", about(along, RACK_BAR_M), into, HOOKS_TOP_M - RACK_BAR_M, HOOKS_TOP_M);
    const long = into[1] - into[0];
    const spans = Math.ceil(long / RACK_POSTS_EVERY_M);
    for (let i = 0; i <= spans; i++) {
      const at = into[0] + RACK_POST_M / 2 + ((long - RACK_POST_M) * i) / spans;
      block("coatRack", across, about(at, RACK_POST_M), 0, RACK_FOOT_TOP_M);
      block("coatRack", about(along, RACK_POST_M), about(at, RACK_POST_M), RACK_FOOT_TOP_M, RACK_TOP_M);
      block("coatRack", across, about(at, RACK_BAR_M), RACK_TOP_M - RACK_BAR_M / 2, RACK_TOP_M);
    }
    const hooks = Math.round(long / HOOK_EVERY_M);
    for (let i = 1; i < hooks; i++) {
      const at = into[0] + (long * i) / hooks;
      block("coatHook", about(along, RACK_WIDTH_M - 0.1), about(at, RACK_BAR_M), HOOKS_TOP_M - 0.05, HOOKS_TOP_M + 0.01);
    }
  }

  const [[west, east], [back, front]] = [KOPPI.along, KOPPI.into];
  const turn = (west + east) / 2;
  /** The higher one, round the corner: how far in from its outer edge, and from its inner one. */
  const highDesk = (kind: EntranceKind, outer: number, inner: number, base: number, top: number) => {
    const [out, face] = [east - outer, front - outer];
    const [inside, behind] = [east - HIGH_DESK.depth + inner, front - HIGH_DESK.depth + inner];
    add(kind, [[out, back], [out, face], [turn, face], [turn, behind], [inside, behind], [inside, back]], base, top);
  };
  const underTop = HIGH_DESK.top - DESK_TOP_M;
  highDesk("deskFoot", DESK_FOOT_IN_M, DESK_OVER_M, 0, DESK_FOOT_TOP_M);
  highDesk("desk", DESK_OVER_M, DESK_OVER_M, DESK_FOOT_TOP_M, underTop);
  highDesk("deskTop", 0, 0, underTop, HIGH_DESK.top);
  // Nothing under this one: it is held up by the higher one and by Helmet's wall.
  block("deskTop", [west, turn], [front - LOW_DESK.depth, front], LOW_DESK.top - LOW_DESK_THICKNESS_M, LOW_DESK.top);
  const [outX, outY] = [east + PILLAR_OUT_M, front + PILLAR_OUT_M];
  block("pillar", [outX - PILLAR_M, outX], [outY - PILLAR_M, outY], 0, STOREY_M);
  for (const { isFront, at, stands } of DESK_GLASS) {
    stands.slice(1).forEach((end, i) => {
      const pane: Range = [stands[i] + GLASS_STAND_M / 2, end - GLASS_STAND_M / 2];
      const thick = about(at, PANE_M);
      block("pane", ...(isFront ? ([pane, thick] as const) : ([thick, pane] as const)), DESK_GLASS_FROM_M, DESK_GLASS_TOP_M);
    });
  }

  const [x, y] = POOL_M;
  const [halfX, halfY] = [POOL_WIDTH_M / 2, POOL_LENGTH_M / 2];
  const cloth = POOL_TOP_M - POOL_RAIL_M;
  const under = cloth - POOL_BODY_M;
  block("poolTable", about(x, POOL_WIDTH_M), about(y, POOL_LENGTH_M), under, cloth - 0.01);
  block("poolCloth", about(x, POOL_WIDTH_M - 0.02), about(y, POOL_LENGTH_M - 0.02), under, cloth);
  for (const side of [-1, 1]) {
    const [edgeX, edgeY] = [halfX - POOL_EDGE_M / 2, halfY - POOL_EDGE_M / 2];
    block("poolTable", about(x + side * edgeX, POOL_EDGE_M), about(y, POOL_LENGTH_M), cloth - 0.01, POOL_TOP_M);
    block("poolTable", about(x, POOL_WIDTH_M), about(y + side * edgeY, POOL_EDGE_M), cloth - 0.01, POOL_TOP_M);
    for (const end of [-1, 0, 1]) {
      const at: [Range, Range] = [
        about(x + side * (halfX - POCKET_M / 2 - 0.03), POCKET_M),
        about(y + end * (halfY - POCKET_M / 2 - 0.03), POCKET_M),
      ];
      block("poolPocket", ...at, cloth, POOL_TOP_M + 0.005);
    }
    for (const end of [-1, 1]) {
      const [legX, legY] = [x + side * (halfX - 0.2), y + end * (halfY - 0.25)];
      block("poolTable", about(legX, POOL_LEG_M), about(legY, POOL_LEG_M), 0, under);
    }
  }
  return shapes;
}

function facesOf(anchor: LngLat): EntranceFace[] {
  const at = ([along, into]: [number, number], up: number): Vec3 => {
    const [east, north] = toMetres(anchor, place(along, into));
    return [east, north, up];
  };
  const inKind = (kind: EntranceFace["kind"], faces: BarFace[]): EntranceFace[] =>
    faces.map(({ corners, facing }) => ({ kind, corners, facing, dark: corners.map(() => 0) }));

  const legs = TABLES_M.flatMap(([x, y], table) =>
    Array.from({ length: 4 }, (_, i) => {
      // Not all turned the same way, as nobody lines them up.
      const angle = Math.PI / 4 + (i * Math.PI) / 2 + table * 0.6;
      const spot = (out: number): [number, number] => [
        x + Math.cos(angle) * out,
        y + Math.sin(angle) * out,
      ];
      return barFaces([at(spot(LEG_TOP_M), TABLE_TOP_M - TABLE_THICKNESS_M), at(spot(LEG_FOOT_M), 0)], LEG_M, LEG_M);
    }).flat(),
  );
  const swings = Array.from({ length: SEATS }, (_, i) => {
    const barUp = FRAME_TOP_M - FRAME_BAR_M;
    const [from, to] = [postAngle(i), postAngle(i + 1)].map((angle) =>
      at(atSwings(angle, FRAME_RADIUS_M, 0), barUp),
    );
    const hangers = [-1, 1].flatMap((side) => {
      const beside = (side * SEAT_WIDTH_M) / 2;
      const angle = seatAngle(i);
      return barFaces(
        [
          at(atSwings(angle, BAR_OUT_M, beside * 0.8), barUp),
          at(atSwings(angle, (SEAT_FROM_M + SEAT_TO_M) / 2, beside), SEAT_TOP_M),
        ],
        HANGER_M,
        HANGER_M,
      );
    });
    return [...barFaces([from, to], FRAME_BAR_M, FRAME_BAR_M), ...hangers];
  }).flat();
  // A bar as long as it is wide, and as thick as from the desk to the top of the glass.
  const middle = (HIGH_DESK.top + DESK_GLASS_TOP_M) / 2;
  const half = GLASS_STAND_M / 2;
  const stands = DESK_GLASS.flatMap(({ isFront, at: line, stands: spots }) =>
    spots.flatMap((spot) => {
      const [from, to] = [spot - half, spot + half].map((end) =>
        at(isFront ? [end, line] : [line, end], middle),
      );
      return barFaces([from, to], GLASS_STAND_M + 0.02, DESK_GLASS_TOP_M - HIGH_DESK.top + 0.02);
    }),
  );
  return [
    ...inKind("tableLeg", legs),
    ...inKind("swingFrame", swings),
    ...inKind("glassStand", stands),
  ];
}
