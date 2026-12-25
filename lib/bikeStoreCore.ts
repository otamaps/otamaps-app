/**
 * Pyörävarasto, the bike storage on floor 0, which Farrukh drew on a picture of
 * the map on 2026-12-25. It lies under Otasali and the music room next to it and
 * ends at their outer walls, as the building on the basemap does there. Towards
 * the yard it has black bars in place of walls, as Farrukh told us, and gates where
 * the road on the basemap runs into it. The school's end of the north side has a
 * storage room in it, which he wanted solid and without a name.
 */

import type { Vec3 } from "./glbCore";
import type { LngLat } from "./mapShapeCore";
import { toMetres } from "./piazzaCore";
import type { WellFace } from "./wellCore";

export const BIKE_STORE_ID = "5c0f3c1e-7f0b-4a53-9a5d-2b8f6f1f7e90";
export const BIKE_STORE_TITLE = "Pyörävarasto";

const BY_THE_HALL: LngLat = [24.8175015, 60.1839442];
const SOUTH_WEST: LngLat = [24.8171109, 60.1839115];
const NORTH_WEST: LngLat = [24.8170243, 60.1841676];
const NORTH_EAST: LngLat = [24.8174148, 60.1842003];
/** How far the bars go down the west side from there. Farrukh marked the rest as a wall. */
const WEST_BARS_M = 13.1;
const WEST_WALL_END = along(NORTH_WEST, SOUTH_WEST).at(WEST_BARS_M, 0);
/** On the outside of Varasto. */
const BY_VARASTO: LngLat = [24.8174077, 60.1841997];
/** The storage room, along the north side and in from it, as Farrukh drew it on a picture. */
const STORAGE_M = [8.6, 4.5];
/** The wall goes on for a metre past it, and then the bars begin. */
const WALL_M = STORAGE_M[0] + 1;
const WALL_END = along(BY_VARASTO, NORTH_WEST).at(WALL_M, 0);

export const BIKE_STORE_RING: LngLat[] = [
  BY_THE_HALL,
  SOUTH_WEST,
  NORTH_WEST,
  NORTH_EAST,
  BY_THE_HALL,
];
/** The south side and the start of the west one. The wall towards the hall and Varasto is in the map data. */
const WALLS: [from: LngLat, to: LngLat][] = [
  [BY_THE_HALL, SOUTH_WEST],
  [SOUTH_WEST, WEST_WALL_END],
];
const BARS: [from: LngLat, to: LngLat][] = [
  [WEST_WALL_END, NORTH_WEST],
  [NORTH_WEST, WALL_END],
];

const HALF_WALL_M = 0.1;
/** Thicker and further apart than real ones, or they would run together into a grey wall. */
const BAR_M = 0.09;
const BAR_EVERY_M = 0.4;
/** Taller than the walls, so that they look upright from above. No bar lies across them. */
const BAR_HEIGHT_M = 1.7;

/** The pillar at the corner where the two rows of bars meet. How thick it is, is a guess. */
const PILLAR_M = 0.7;
const PILLAR_HEIGHT_M = BAR_HEIGHT_M + 0.1;

/**
 * Two gates in the west row, both closed. Where the middle of the road meets the
 * bars was measured on the basemap, from the corner with the pillar. How wide
 * they are is a guess: a whole number of gaps, so that the posts take the place of bars.
 */
const GATE_FROM_CORNER_M = 4.1;
const GATE_GAPS = 9;
const GATE_POST_M = 0.24;
const GATE_POST_HEIGHT_M = BAR_HEIGHT_M + 0.1;
/** The frame of each. It is what tells them from the bars, which have nothing across them. */
const FRAME_M = 0.13;
const GATE_BASE_M = 0.12;
const GATE_TOP_M = 1.6;
/** Between the two, and between each and its post. */
const GATE_GAP_M = 0.05;
const BARS_A_GATE = 4;

/**
 * The red racks, in rows that run the way of the hall's wall, as Farrukh said.
 * From photos of 2026-12-25: a beam on two legs, each with a foot across the
 * floor, and long flat loops that stick out from the beam, one for each bike.
 * Five to seven make a rack and three or four racks a row, as Farrukh said, and how far
 * apart the loops are follows from that.
 */
const ROWS = 4;
const RACK = 6;
const LOOP_EVERY_M = 0.7;
const BEAM = { up: 0.88, thick: 0.1 };
/**
 * Where the racks of a row start, from the south wall. The rows end short of the
 * storage room and leave the way in from the gates clear.
 */
const RACKS_M = [1.4, 6.2, 11.1, 15.9];
/** Between which of the loops the legs are. */
const LEGS = [0.5, 4.5];
const LEG_M = 0.09;
const FOOT = { up: 0.045, thick: 0.09, long: 0.7, behind: 0.15 };
const LOOP_TUBE_M = 0.08;
const LOOP = loop(0.88, 0.82, 0.19);
/** From the middle of the wall or the bars to the beam, and from there to the middle of a bike. */
const BY_THE_WALL_M = 0.5;
const BIKE_OUT_M = -0.5;
/** Further out where there are bikes on both sides, or their front wheels would be in each other. */
const BIKE_OUT_DOUBLE_M = -0.95;
/**
 * Where the racks along the bars start, from the hall. They go from the storage
 * room to the gates. A little further in than those by the wall, as Farrukh
 * asked, but no more, or bikes on them would be in the way of the gates.
 */
const LAST_ROW_M = [11.2, 16];
const BY_THE_BARS_M = 0.85;
type Bike = [kind: BikeStoreKind, way: 1 | -1];
/** On which of the loops there a bike leans, in what colour and which way round. */
const BIKES: Partial<Record<number, Bike>> = {
  0: ["bikeBlack", 1],
  1: ["bikeBlue", 1],
  3: ["bikeGrey", -1],
  5: ["bikeOrange", 1],
  7: ["bikeBlack", 1],
  8: ["bikeBlue", -1],
  10: ["bikeGrey", 1],
};
/** How full the racks in the long rows are, in per cent, from the far end to the gates, where people park first. */
const FULL = [6, 10, 16, 26];
const BIKE_KINDS: BikeStoreKind[] = ["bikeBlack", "bikeBlue", "bikeBlack", "bikeGrey", "bikeOrange", "bikeBlack", "bikeGrey"];
/** Beside the loop it leans on. */
const BIKE_ASIDE_M = 0.2;
const WHEEL = { wide: 0.32, tall: 0.32, tube: 0.07, sides: 8 };
const AXLE_M = 0.52;
const WHEEL_UP_M = 0.36;
const TUBE_M = 0.06;
/** The tubes of a bike's frame, from the middle of it towards its front, and up. */
const FRAME: [from: Spot, to: Spot][] = [
  [[-AXLE_M, WHEEL_UP_M], [-0.05, 0.32]],
  [[-AXLE_M, WHEEL_UP_M], [-0.17, 0.76]],
  [[-0.05, 0.32], [-0.21, 0.9]],
  [[-0.05, 0.32], [0.36, 0.72]],
  [[-0.17, 0.76], [0.34, 0.82]],
  [[0.31, 1], [AXLE_M, WHEEL_UP_M]],
];

type Spot = [out: number, up: number];
export type BikeStoreKind =
  | "bar"
  | "barPillar"
  | "gate"
  | "gatePost"
  | "bikeStand"
  | "bikeTyre"
  | "bikeBlack"
  | "bikeBlue"
  | "bikeGrey"
  | "bikeOrange";
export type BikeStoreShape = {
  geometry: { type: "Polygon"; coordinates: LngLat[][] };
  properties: { kind: BikeStoreKind; base: number; height: number };
};

/** By name, so that it stays so once the editor has the room. */
export const isBikeStore = (title: unknown) =>
  String(title ?? "").trim().toLowerCase() === BIKE_STORE_TITLE.toLowerCase();

const isAdded = (rooms: { id?: unknown }[]) => rooms.some(({ id }) => id === BIKE_STORE_ID);

/** Places in metres along a line, and to its left. */
function along(from: LngLat, to: LngLat) {
  const [x, y] = toMetres(from, to);
  const length = Math.hypot(x, y);
  const [east, north] = [x / length, y / length];
  // How many metres a degree is, both ways.
  const [perLng, perLat] = toMetres(from, [from[0] + 1, from[1] + 1]);
  const at = (forward: number, left: number): LngLat => [
    from[0] + (forward * east - left * north) / perLng,
    from[1] + (forward * north + left * east) / perLat,
  ];
  const box = (start: number, end: number, half: number): LngLat[] =>
    [at(start, half), at(start, -half), at(end, -half), at(end, half), at(start, half)];
  return { length, at, box };
}

/** The storage room in one piece with the wall that goes on from it. */
function storage(): LngLat[] {
  const { at } = along(BY_VARASTO, NORTH_WEST);
  const [length, depth] = STORAGE_M;
  return [
    at(-HALF_WALL_M, -HALF_WALL_M),
    at(WALL_M, -HALF_WALL_M),
    at(WALL_M, HALF_WALL_M),
    at(length, HALF_WALL_M),
    at(length, depth),
    at(-HALF_WALL_M, depth),
    at(-HALF_WALL_M, -HALF_WALL_M),
  ];
}

/** The walls from the editor with those of the bike storage, once the app has added that. */
export function withAddedWalls<
  T extends { id?: unknown; type?: unknown; floor?: unknown; geometry?: unknown },
>(rooms: { id?: unknown }[], features: T[]): T[] {
  const like = features.find(({ type, floor }) => type === "wall" && floor === 0);
  if (!like || !isAdded(rooms)) return features;
  const walls = WALLS.map(([from, to]) => {
    const { length, box } = along(from, to);
    // On past both ends, to fill the corners.
    return box(-HALF_WALL_M, length + HALF_WALL_M, HALF_WALL_M);
  });
  const rings = [...walls, storage()];
  return [
    ...features,
    ...rings.map((ring, i) => ({
      ...like,
      id: `${BIKE_STORE_ID}-${i}`,
      geometry: { type: "Polygon", coordinates: [ring] },
    })),
  ];
}

type Box = ReturnType<typeof along>["box"];

const shape = (kind: BikeStoreKind, ring: LngLat[], base: number, height: number): BikeStoreShape => ({
  geometry: { type: "Polygon", coordinates: [ring] },
  properties: { kind, base, height },
});

/** The gates between two posts: in each a frame, and upright bars inside it. */
function gates(box: Box, start: number, end: number): BikeStoreShape[] {
  const half = GATE_POST_M / 2;
  const middle = (start + end) / 2;
  const leaf = (from: number, to: number): BikeStoreShape[] => {
    const [low, high] = [from + FRAME_M, to - FRAME_M];
    const part = (a: number, b: number, base: number, top: number, thick = FRAME_M) =>
      shape("gate", box(a, b, thick / 2), base, top);
    return [
      part(from, low, GATE_BASE_M, GATE_TOP_M),
      part(high, to, GATE_BASE_M, GATE_TOP_M),
      part(low, high, GATE_BASE_M, GATE_BASE_M + FRAME_M),
      part(low, high, GATE_TOP_M - FRAME_M, GATE_TOP_M),
      ...Array.from({ length: BARS_A_GATE }, (_, i) => {
        const at = low + ((i + 1) * (high - low)) / (BARS_A_GATE + 1);
        return part(at - BAR_M / 2, at + BAR_M / 2, GATE_BASE_M + FRAME_M, GATE_TOP_M - FRAME_M, BAR_M);
      }),
    ];
  };
  return [
    ...[start, end].map((at) => shape("gatePost", box(at - half, at + half, half), 0, GATE_POST_HEIGHT_M)),
    ...leaf(start + half + GATE_GAP_M, middle - GATE_GAP_M / 2),
    ...leaf(middle + GATE_GAP_M / 2, end - half - GATE_GAP_M),
  ];
}

/**
 * The bars towards the yard, evenly from one end of each side to the other, with
 * the gates among them and the pillar between the two sides.
 */
export function bikeStoreBars(floor: number, rooms: { id?: unknown }[]): BikeStoreShape[] {
  if (floor !== 0 || !isAdded(rooms)) return [];
  const bars = BARS.flatMap(([from, to]) => {
    const { length, box } = along(from, to);
    const gaps = Math.round(length / BAR_EVERY_M);
    const step = length / gaps;
    const gate = to === NORTH_WEST ? Math.round((length - GATE_FROM_CORNER_M) / step - GATE_GAPS / 2) : null;
    // None at the ends: a wall is there, or the pillar.
    const row = Array.from({ length: gaps - 1 }, (_, i) => i + 1)
      .filter((i) => gate === null || i < gate || i > gate + GATE_GAPS)
      .map((i) => shape("bar", box(i * step - BAR_M / 2, i * step + BAR_M / 2, BAR_M / 2), 0, BAR_HEIGHT_M));
    return gate === null ? row : [...row, ...gates(box, gate * step, (gate + GATE_GAPS) * step)];
  });
  const half = PILLAR_M / 2;
  const pillar = along(NORTH_WEST, NORTH_EAST).box(-half, half, half);
  return [...bars, shape("barPillar", pillar, 0, PILLAR_HEIGHT_M)];
}

/** The bike on a loop in the long rows, if there is one: scattered, but the same ones every time. */
function parked(spot: number, full: number): Bike | null {
  // Mixes the bits, as loops beside each other must not follow a pattern you can see.
  let mixed = Math.imul(spot + 11, 0x9e3779b1);
  mixed = Math.imul(mixed ^ (mixed >>> 15), 0x85ebca6b);
  mixed = (mixed ^ (mixed >>> 13)) >>> 0;
  if (mixed % 100 >= full) return null;
  const pick = Math.floor(mixed / 100);
  return [BIKE_KINDS[pick % BIKE_KINDS.length], pick % 5 === 0 ? -1 : 1];
}

/** The way of a loop's pipe: from the beam out into the room, round, back below, and up to the beam. */
function loop(long: number, top: number, radius: number): Spot[] {
  const bends = 4;
  const round = Array.from({ length: bends + 1 }, (_, i): Spot => {
    const angle = (i * Math.PI) / bends;
    return [radius - long - Math.sin(angle) * radius, top - radius + Math.cos(angle) * radius];
  });
  return [[0, top], ...round, [0, top - 2 * radius], [0, top]];
}

type Face = WellFace<BikeStoreKind>;
/** A place or a direction by a loop: out from the beam, to the side, and up. */
type By = (out: number, aside: number, up: number) => Vec3;

function ringFaces(
  kind: BikeStoreKind,
  { at, towards }: { at: By; towards: By },
  [middle, up]: Spot,
  aside: number,
  { wide, tall, tube, sides }: typeof WHEEL,
): Face[] {
  const half = tube / 2;
  // A little thinner than what goes through it, or their sides would lie on each other.
  const deep = half * 0.8;
  const edge = (side: number, more: number, back: number) => {
    const angle = (side * 2 * Math.PI) / sides;
    return at(middle + Math.cos(angle) * (wide + more), aside + back, up + Math.sin(angle) * (tall + more));
  };
  const face = (facing: Vec3, corners: Vec3[]): Face => ({ kind, corners, facing, dark: [0, 0, 0, 0] });
  return Array.from({ length: sides }, (_, i) => {
    const angle = ((i + 0.5) * 2 * Math.PI) / sides;
    const flat = (side: 1 | -1) =>
      face(towards(0, side, 0), [
        edge(i, -half, deep * side),
        edge(i, half, deep * side),
        edge(i + 1, half, deep * side),
        edge(i + 1, -half, deep * side),
      ]);
    const rim = (side: 1 | -1) =>
      face(towards(Math.cos(angle) * side, 0, Math.sin(angle) * side), [
        edge(i, half * side, -deep),
        edge(i, half * side, deep),
        edge(i + 1, half * side, deep),
        edge(i + 1, half * side, -deep),
      ]);
    return [flat(1), flat(-1), rim(1), rim(-1)];
  }).flat();
}

/** A straight piece from one place to another, as wide to the side as `across`. */
function tubeFaces(
  kind: BikeStoreKind,
  { at, towards }: { at: By; towards: By },
  [from, to]: [Spot, Spot],
  aside: number,
  thick: number,
  across = thick,
): Face[] {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const [out, up] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  const corner = ([x, z]: Spot, over: number, side: number) =>
    at(x - (up * over * thick) / 2, aside + (side * across) / 2, z + (out * over * thick) / 2);
  const face = (facing: Vec3, corners: Vec3[]): Face => ({ kind, corners, facing, dark: [0, 0, 0, 0] });
  return [
    ...[1, -1].flatMap((side) => [
      face(towards(0, side, 0), [corner(from, -1, side), corner(to, -1, side), corner(to, 1, side), corner(from, 1, side)]),
      face(towards(-up * side, 0, out * side), [corner(from, side, -1), corner(to, side, -1), corner(to, side, 1), corner(from, side, 1)]),
    ]),
    face(towards(out, 0, up), [corner(to, -1, -1), corner(to, -1, 1), corner(to, 1, 1), corner(to, 1, -1)]),
  ];
}

/**
 * The racks and the bikes, for the floor's model only: an extrusion cannot be a ring that
 * stands upright. The lighter map has the beams on their legs, without the rings or any bikes.
 */
export function bikeStands(
  floor: number,
  rooms: { id?: unknown }[],
  anchor: LngLat,
  isLight = false,
): Face[] {
  if (floor !== 0 || !isAdded(rooms)) return [];
  const { length: wide, at } = along(BY_THE_HALL, SOUTH_WEST);
  const deep = along(SOUTH_WEST, NORTH_WEST).length;
  // West along the south wall, and from there into the room.
  const origin = toMetres(anchor, at(0, 0));
  const [west, north] = [at(1, 0), at(0, -1)].map((spot) => {
    const [x, y] = toMetres(anchor, spot);
    return [x - origin[0], y - origin[1]];
  });
  const by = (x: number, into: number, out: number[], aside: number[]) => {
    const towards: By = (a, b, up) => [out[0] * a + aside[0] * b, out[1] * a + aside[1] * b, up];
    const spot = [0, 1].map((axis) => origin[axis] + west[axis] * x + north[axis] * into);
    const place: By = (a, b, up) => {
      const [x, y] = towards(a, b, 0);
      return [spot[0] + x, spot[1] + y, up];
    };
    return { at: place, towards };
  };
  const loops = Array.from({ length: RACK }, (_, i) => i * LOOP_EVERY_M);
  /** The same, moved out from the beam and turned round if `way` is -1. */
  const moved = (frame: { at: By; towards: By }, out: number, way: 1 | -1) => ({
    at: ((a, b, up) => frame.at(out + a * way, b, up)) as By,
    towards: ((a, b, up) => frame.towards(a * way, b, up)) as By,
  });
  const loopOf = (frame: { at: By; towards: By }) =>
    LOOP.slice(1).flatMap((to, i) => tubeFaces("bikeStand", frame, [LOOP[i], to], 0, LOOP_TUBE_M));
  /** `on` gives what lies across the rack so far along it, and `line` runs along it. */
  const rack = (line: { at: By; towards: By }, on: (far: number) => { at: By; towards: By }, isDouble: boolean) => [
    ...tubeFaces("bikeStand", line, [[-0.1, BEAM.up], [loops[RACK - 1] + 0.1, BEAM.up]], 0, BEAM.thick),
    ...LEGS.flatMap((leg) => {
      const across = on(leg * LOOP_EVERY_M);
      return [
        ...tubeFaces("bikeStand", across, [[0, 0], [0, BEAM.up]], 0, LEG_M),
        ...tubeFaces("bikeStand", across, [[-FOOT.long, FOOT.up], [isDouble ? FOOT.long : FOOT.behind, FOOT.up]], 0, FOOT.thick),
      ];
    }),
    ...(isLight ? [] : loops).flatMap((far) => {
      const across = on(far);
      return isDouble ? [...loopOf(across), ...loopOf(moved(across, 0, -1))] : loopOf(across);
    }),
  ];
  const bike = (stand: { at: By; towards: By }, [kind, way]: Bike, out = BIKE_OUT_M) => {
    if (isLight) return [];
    const frame = moved(stand, out, way);
    return [
      ...[-AXLE_M, AXLE_M].flatMap((axle) => ringFaces("bikeTyre", frame, [axle, WHEEL_UP_M], BIKE_ASIDE_M, WHEEL)),
      ...FRAME.flatMap((tube) => tubeFaces(kind, frame, tube, BIKE_ASIDE_M, TUBE_M)),
      // The saddle, and the handlebar, which goes across.
      ...tubeFaces("bikeTyre", frame, [[-0.34, 0.93], [-0.08, 0.93]], BIKE_ASIDE_M, 0.07, 0.14),
      ...tubeFaces("bikeTyre", frame, [[0.27, 1.01], [0.34, 1.01]], BIKE_ASIDE_M, 0.05, 0.5),
    ];
  };
  const rows = Array.from({ length: ROWS }, (_, row) => {
    // The one by the wall can only be used from one side.
    const isByTheWall = row === ROWS - 1;
    // As far from each other all the way to the row by the wall, and the first one half of that from the hall.
    const x = ((row + 0.5) * (wide - BY_THE_WALL_M)) / (ROWS - 0.5);
    return RACKS_M.flatMap((start, place) => {
      const on = (far: number) => by(x, start + far, west, north);
      const sides: (1 | -1)[] = isByTheWall ? [1] : [1, -1];
      const bikes = sides.flatMap((side) =>
        loops.flatMap((far, i) => {
          const spot = ((row * RACKS_M.length + place) * 2 + (side === 1 ? 0 : 1)) * RACK + i;
          const own = parked(spot, FULL[place]);
          return own ? bike(moved(on(far), 0, side), own, isByTheWall ? BIKE_OUT_M : BIKE_OUT_DOUBLE_M) : [];
        }),
      );
      return [...rack(by(x, start, north, west), on, !isByTheWall), ...bikes];
    });
  });
  const last = LAST_ROW_M.flatMap((start, before) => {
    const into = deep - BY_THE_BARS_M;
    const on = (far: number) => by(start + far, into, north, west);
    return [
      ...rack(by(start, into, west, north), on, false),
      ...loops.flatMap((far, i) => {
        const own = BIKES[before * RACK + i];
        return own ? bike(on(far), own) : [];
      }),
    ];
  });
  return [...rows.flat(), ...last];
}
