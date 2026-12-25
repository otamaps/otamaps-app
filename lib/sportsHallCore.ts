/**
 * Liikuntasali. The sports hall is on floor 0 and goes up through floor 1,
 * where the editor has one solid block in its place. The block is opened here,
 * so that you look down into the hall from there, as you do into Piazza from
 * floor 2, only from much higher up and into the dark.
 *
 * Farrukh told us about the courts painted over each other on its floor: four
 * for badminton, three small ones for basketball and a big one. The blue of the
 * floor and the white, yellow, red and green of the lines are from a photo. The
 * court for volleyball, where each court lies and which of them has which
 * colour are guesses.
 */

import { outwardsAlong } from "./barCore";
import type { Vec3 } from "./glbCore";
import { type LngLat, ringCentre } from "./mapShapeCore";
import { toMetres } from "./piazzaCore";
import { type Cutter, cutter, type Place } from "./wallCutCore";
import { BASEMENT_M, WALL_BACK_M, type WellFace, wellWall } from "./wellCore";

type HallRoom = { title?: unknown; floor?: number | null; geometry?: unknown };
type HallFeature = { type?: unknown; floor?: number | null; geometry?: unknown };

export type CourtKind = "badminton" | "volleyball" | "smallBasketball" | "bigBasketball";

export type HallFace = WellFace<"floor" | "wall" | CourtKind>;

export type SportsHall = {
  /** The floor you look down from. */
  floor: number;
  /** The inside of the walls that floor has round it. */
  hole: LngLat[];
  /** Takes the block out of the walls from the editor. */
  opening: Cutter;
  facesFrom: (anchor: LngLat) => HallFace[];
  /** Over floor 0's own walls, for while the two are drawn at once. */
  coversFrom: (anchor: LngLat) => HallFace[];
};

/** A painted line on the floor of the hall itself, `width` metres wide. */
export type CourtShape = {
  type: "Feature";
  geometry: { type: "LineString"; coordinates: LngLat[] };
  properties: { kind: CourtKind; width: number };
};

/** The two floors are drawn a little over a metre apart in the editor. */
const SAME_PLACE_M = 3;

/** Piazza's floor loses 0.42 of its colour seen from floor 2. You hardly see this one. */
export const HALL_FLOOR_DARKNESS = 0.52;

/** Four times as wide as real ones, or they would break up into dots. */
const LINE_M = 0.2;
const THIN_LINE_M = 0.14;
/** How far a line takes to fade out at its sides, half of it outside the line. Sharp ones shouted. */
export const LINE_BLUR_M = 0.12;
const ARC_STEP_M = 0.8;
/** From one court's lines up to the next one's, which lie over them. */
const LINE_UP_M = 0.03;
const ORDER: CourtKind[] = ["badminton", "volleyball", "smallBasketball", "bigBasketball"];

/** Courts, in metres. The small ones for basketball are as long as the hall is wide, less a step. */
const BIG_BASKETBALL_M = [28, 15] as const;
const SMALL_BASKETBALL_M = [18.4, 10.8] as const;
const SMALL_BASKETBALLS = 3;
const BADMINTON_M = [13.4, 6.1] as const;
const BADMINTONS = 4;
const VOLLEYBALL_M = [18, 9] as const;
const CIRCLE_M = 1.8;
const KEY_LENGTH_M = 5.8;
const KEY_WIDTH_M = 4.9;
const BASKET_FROM_END_M = 1.575;
const THREE_POINTS_M = 6.75;
/** The three-point line runs straight this far from the sides, until it meets the arc. */
const THREE_FROM_SIDE_M = 0.9;
/** Badminton: the line for singles inside the one for pairs, and the one in front of the net. */
const SINGLES_IN_M = 0.46;
const SERVICE_FROM_NET_M = 1.98;
/** Volleyball: the line that those in the back jump from. */
const ATTACK_FROM_NET_M = 3;

/** Along the hall's long side, and across. */
type Spot = [along: number, across: number];
/** A closed one ends where it starts. */
type Stroke = { kind: CourtKind; path: Spot[]; width: number };

const distance = (a: LngLat, b: LngLat) => Math.hypot(...toMetres(a, b));

/** The rings of a room or wall that is one polygon. */
function ringsOf(geometry: unknown): LngLat[][] {
  const { type, coordinates } = (geometry ?? {}) as { type?: string; coordinates?: LngLat[][] };
  return type === "Polygon" && Array.isArray(coordinates) ? coordinates : [];
}

/** A four-cornered room in metres along its long side and across. */
function planOf(ring: LngLat[]): { place: Place; length: number; width: number } {
  const corners = ring.slice(0, 4);
  const isLongFirst = distance(corners[0], corners[1]) >= distance(corners[1], corners[2]);
  const [a, b, c, d] = isLongFirst ? corners : [...corners.slice(1), corners[0]];
  const [length, width] = [distance(a, b), distance(b, c)];
  const place: Place = (along, across) => {
    const [u, v] = [along / length, across / width];
    return [0, 1].map(
      (axis) => (a[axis] * (1 - u) + b[axis] * u) * (1 - v) + (d[axis] * (1 - u) + c[axis] * u) * v,
    ) as LngLat;
  };
  return { place, length, width };
}

export function isSportsHall(title: unknown): boolean {
  return String(title ?? "").trim().toLowerCase() === "liikuntasali";
}

/** The hall from above, or `null` when the room and walls it is worked out from are not there. */
export function sportsHall(rooms: HallRoom[], features: HallFeature[]): SportsHall | null {
  const room = rooms.find(({ title }) => isSportsHall(title));
  const centre = ringCentre(ringsOf(room?.geometry)[0]);
  if (!room || typeof room.floor !== "number" || !centre) return null;
  const floor = room.floor + 1;
  const hole = features
    .filter((feature) => feature.floor === floor && feature.type === "wall")
    .flatMap(({ geometry }) => ringsOf(geometry).slice(1))
    .find((ring) => {
      const middle = ring.length === 5 && ringCentre(ring);
      return middle && distance(centre, middle) < SAME_PLACE_M;
    });
  if (!hole) return null;
  const { place, length, width } = planOf(hole);
  return {
    floor,
    hole,
    opening: cutter(place, [0, length], [0, width]),
    facesFrom: (anchor) => hallFaces(place, length, width, anchor),
    coversFrom: (anchor) => wallCovers(place, length, width, anchor),
  };
}

/** Its walls are this near to the hall's edge, and nothing else is. */
const BY_THE_HALL_M = 0.45;
/** What starts from a corner of the hall does so this near to it. */
const CORNER_M = 1;
/** The hallway between the hall and the classrooms on floor 1 is between these. */
const HALLWAY_M = [1, 4] as const;
/** Sides of rooms next to each other that are this near to one line are meant to be on it. */
const ONE_LINE_M = 0.3;
/** Half of what most walls are thick. */
const HALF_WALL_M = 0.1;
/** A wall that is wider than this one way and the other turns a corner. */
const WALL_AT_MOST_M = 0.6;

/** Metres along the hall and across it, and back to a place on the map. */
type Axes = { spotOf: (point: LngLat) => Spot; placeOf: (spot: Spot) => LngLat };

/** From `origin`, along the direction from one place to another. */
function axesOf(origin: LngLat, from: LngLat, to: LngLat): Axes {
  const [east, north] = toMetres(from, to);
  const length = Math.hypot(east, north);
  const [cos, sin] = [east / length, north / length];
  // How many metres a degree is, both ways.
  const [perLng, perLat] = toMetres(origin, [origin[0] + 1, origin[1] + 1]);
  return {
    spotOf: (point) => {
      const [x, y] = toMetres(origin, point);
      return [x * cos + y * sin, y * cos - x * sin];
    },
    placeOf: ([along, across]) => [
      origin[0] + (along * cos - across * sin) / perLng,
      origin[1] + (along * sin + across * cos) / perLat,
    ],
  };
}

const closed = (corners: Spot[]): Spot[] => [...corners, corners[0]];
const reach = (values: number[]) => [Math.min(...values), Math.max(...values)];

/** Shorter than this is the end of a wall or a rounded corner, not a side. */
const LEAST_SIDE_M = 0.5;
/** A side that is turned further than this from the building is meant to be. */
const MOST_TURNED = Math.tan((3 * Math.PI) / 180);

/** A side along the hall (0) or across it (1), the way it runs, and where it lies the other way. */
type Side = { axis: 0 | 1; way: number; line: number; length: number; from: number; to: number };

/**
 * The same shape with every side in line with the building and every corner
 * square. One with a side that is really at an angle stays as it is.
 */
function squared(ring: Spot[]): Spot[] {
  const sides: Side[] = [];
  for (let i = 1; i < ring.length; i++) {
    const [dx, dy] = [ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]];
    const [axis, long, aside] = Math.abs(dx) > Math.abs(dy) ? ([0, dx, dy] as const) : ([1, dy, dx] as const);
    if (Math.abs(long) < LEAST_SIDE_M) continue;
    if (Math.abs(aside / long) > MOST_TURNED) return ring;
    const line = (ring[i - 1][1 - axis] + ring[i][1 - axis]) / 2;
    const [way, length, before] = [Math.sign(long), Math.abs(long), sides[sides.length - 1]];
    if (before?.axis === axis && before.way === way) {
      // One side drawn in two.
      before.line = (before.line * before.length + line * length) / (before.length + length);
      before.length += length;
      before.to = i;
    } else {
      sides.push({ axis, way, line, length, from: i - 1, to: i });
    }
  }
  if (sides.length < 2) return ring;
  return closed(
    sides.flatMap((side, i): Spot[] => {
      const next = sides[(i + 1) % sides.length];
      if (next.axis !== side.axis) return [side.axis === 0 ? [next.line, side.line] : [side.line, next.line]];
      // Round the end of a wall: as far as it reached.
      const between = ring.filter((_, j) =>
        next.from >= side.to ? j >= side.to && j <= next.from : j >= side.to || j <= next.from,
      );
      const [low, high] = reach(between.map((spot) => spot[side.axis]));
      const end = side.way > 0 ? high : low;
      return [side.line, next.line].map((line): Spot => (side.axis === 0 ? [end, line] : [line, end]));
    }),
  );
}

/**
 * Puts the hall on its own floor, and the walls round it, right under the
 * opening in the floor above, and squares both and everything else on the
 * hall's floor to the building. In the map data the two are over a metre apart,
 * so the court jumped when you went down to it. Its walls are up to a degree
 * and a half askew, some to one side and some to the other, and beside those the
 * hall looked crooked when it was the only thing that was straight. On floor 1
 * the same goes for the row of classrooms across the hallway: their wall bends
 * by more than half a degree at 1518, and nothing can be parallel to that.
 */
export function withHallInPlace<Room extends HallRoom, Feature extends HallFeature>(
  rooms: Room[],
  features: Feature[],
): { rooms: Room[]; features: Feature[] } {
  const hall = sportsHall(rooms, features);
  const room = rooms.find(({ title }) => isSportsHall(title));
  const ring = ringsOf(room?.geometry)[0];
  const centre = ringCentre(hall?.hole);
  if (!hall || !centre || ring?.length !== 5) return { rooms, features };
  // The room on floor 0 is in line with the building.
  const plan = planOf(ring);
  const { spotOf, placeOf } = axesOf(
    centre,
    plan.place(0, plan.width / 2),
    plan.place(plan.length, plan.width / 2),
  );

  // Where the hall's edges are and where they go, along it and across.
  const edgesOf = (corners: LngLat[]) => {
    const spots = squared(corners.map(spotOf));
    return [0, 1].map((axis) => reach(spots.map((spot) => spot[axis])));
  };
  const [own, target] = [edgesOf(ring), edgesOf(hall.hole)];
  /** Which edge a place is nearest to, along the hall or across it. */
  const edgeAt = (value: number, axis: number) => (value < (own[axis][0] + own[axis][1]) / 2 ? 0 : 1);
  const isAtEdge = (value: number, axis: number) =>
    Math.abs(value - own[axis][edgeAt(value, axis)]) < BY_THE_HALL_M;
  const isByTheHall = (spot: Spot) =>
    spot.every((value, axis) => value > own[axis][0] - BY_THE_HALL_M && value < own[axis][1] + BY_THE_HALL_M);
  /**
   * Onto the edge it is at, or in between by its share of the way. The wall
   * between the doors to Kuntosali is three walls a few centimetres apart, and
   * looked slanted when each kept its distance from the edge.
   */
  const moved = (value: number, axis: number) => {
    if (isAtEdge(value, axis)) return target[axis][edgeAt(value, axis)];
    const [[low, high], [newLow, newHigh]] = [own[axis], target[axis]];
    return newLow + ((value - low) / (high - low)) * (newHigh - newLow);
  };
  /**
   * At the end that the hall moves away from, only the end wall goes with it.
   * Other walls start from the ends of those along its sides, and would stand
   * by themselves.
   */
  const isLeftBehind = (along: number) => {
    const edge = edgeAt(along, 0);
    const inwards = (target[0][edge] - own[0][edge]) * (edge === 0 ? 1 : -1);
    return inwards > BY_THE_HALL_M && Math.abs(along - own[0][edge]) < CORNER_M;
  };
  const alongSide = (along: number) => (isLeftBehind(along) ? along : moved(along, 0));

  const withRings = <Item extends { geometry?: unknown }>(item: Item, rings: Spot[][]): Item => ({
    ...item,
    geometry: { ...(item.geometry as object), coordinates: rings.map((spots) => spots.map(placeOf)) },
  });
  const squaredRings = ({ geometry }: { geometry?: unknown }) =>
    ringsOf(geometry).map((corners) => squared(corners.map(spotOf)));

  const withWallInPlace = (wall: Feature): Feature => {
    const rings = squaredRings(wall);
    if (!rings.length) return wall;
    const reaches = [0, 1].map((axis) => reach(rings[0].map((spot) => spot[axis])));
    const sizes = reaches.map(([low, high]) => high - low);
    if (Math.min(...sizes) > WALL_AT_MOST_M) {
      // Round a corner: only what is by the hall goes, and only across.
      const across = (spot: Spot): Spot => {
        if (!isByTheHall(spot)) return spot;
        const edge = edgeAt(spot[1], 1);
        return [spot[0], spot[1] + target[1][edge] - own[1][edge]];
      };
      return withRings(wall, rings.map((spots) => spots.map(across)));
    }
    // By its middle line, or its two sides could go different ways.
    const axis = sizes[0] > sizes[1] ? 0 : 1;
    const thin = sizes[1 - axis] / 2;
    const middle = reaches[1 - axis][0] + thin;
    const ends = [reaches[axis][0] + thin, reaches[axis][1] - thin];
    const areByTheHall = ends.map((end) => isByTheHall(axis === 0 ? [end, middle] : [middle, end]));
    if (!areByTheHall.includes(true)) return withRings(wall, rings);
    const isEndWall = axis === 1 && !areByTheHall.includes(false);
    const line = axis === 0 ? moved(middle, 1) : isEndWall ? moved(middle, 0) : alongSide(middle);
    const [from, to] = ends.map((end, i) => {
      if (!areByTheHall[i]) return end;
      return axis === 0 ? alongSide(end) : moved(end, 1);
    });
    const [long, wide] = [
      [from - thin, to + thin],
      [line - thin, line + thin],
    ];
    const [[x0, x1], [y0, y1]] = axis === 0 ? [long, wide] : [wide, long];
    return withRings(wall, [closed([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])]);
  };

  const withRoomInPlace = (other: Room): Room => {
    const rings = squaredRings(other);
    if (!rings.length) return other;
    // The floor of a room beside the hall has to reach the wall between them.
    const isBeside = (spot: Spot) => isByTheHall(spot) && isAtEdge(spot[1], 1);
    return withRings(
      other,
      rings.map((spots) =>
        spots.map((spot): Spot => {
          if (other === room) return [moved(spot[0], 0), moved(spot[1], 1)];
          return isBeside(spot) ? [spot[0], moved(spot[1], 1)] : spot;
        }),
      ),
    );
  };

  /** How far out from the hall a place is, across it. */
  const outOf = (across: number) => Math.max(target[1][0] - across, across - target[1][1]);
  const reachesOf = (spots: Spot[]) => [0, 1].map((axis) => reach(spots.map((spot) => spot[axis])));
  // Temevarasto is one of them. It starts where the hall ends, and carries on the same wall.
  // Temekäytävä is as near on the other side, but it is no rectangle.
  const row = rooms.filter((other) => {
    const [spots] = other.floor === hall.floor ? squaredRings(other) : [];
    if (spots?.length !== 5) return false;
    const [[from, to], sides] = reachesOf(spots);
    const out = Math.min(...sides.map(outOf));
    return (
      out > HALLWAY_M[0] && out < HALLWAY_M[1] && from < target[0][1] + CORNER_M && to > target[0][0] - CORNER_M
    );
  });
  const rowSpots = row.flatMap((other) => squaredRings(other).flat());
  const rowReaches = reachesOf(rowSpots);
  /** Onto the line that the rooms of the row have there, if they have one. */
  const inRow = (across: number) => {
    const near = rowSpots.map((spot) => spot[1]).filter((other) => Math.abs(other - across) < ONE_LINE_M);
    return near.length ? near.reduce((sum, other) => sum + other, 0) / near.length : across;
  };
  const isInRow = (spots: Spot[]) =>
    row.length > 0 &&
    reachesOf(spots).every(
      ([low, high], axis) =>
        low > rowReaches[axis][0] - ONE_LINE_M && high < rowReaches[axis][1] + ONE_LINE_M,
    );
  const inLine = <Item extends { geometry?: unknown }>(item: Item): Item => {
    const rings = squaredRings(item);
    if (!rings.length || !isInRow(rings[0])) return item;
    const [low, high] = reachesOf(rings[0])[1];
    // A wall along the row keeps its thickness, and lies flush with the others
    // outside: Temevarasto's is thicker, and stood out into the hallway.
    const middle = (low + high) / 2;
    const isAlong = high - low < WALL_AT_MOST_M;
    const isLowSide = middle < (rowReaches[1][0] + rowReaches[1][1]) / 2;
    const shift = isLowSide ? inRow(middle) - HALF_WALL_M - low : inRow(middle) + HALF_WALL_M - high;
    return withRings(
      item,
      rings.map((spots) =>
        spots.map(([along, across]): Spot => [along, isAlong ? across + shift : inRow(across)]),
      ),
    );
  };

  return {
    rooms: rooms.map((other) => {
      if (other.floor === room?.floor) return withRoomInPlace(other);
      return row.includes(other) ? inLine(other) : other;
    }),
    features: features.map((feature) => {
      if (feature.type !== "wall") return feature;
      // The wall that floor 1 has round the opening.
      if (ringsOf(feature.geometry).includes(hall.hole)) return withRings(feature, squaredRings(feature));
      if (feature.floor === room?.floor) return withWallInPlace(feature);
      return feature.floor === hall.floor ? inLine(feature) : feature;
    }),
  };
}

/** The lines on the hall's floor, for the storey that it is on itself. */
export function courtShapes(floor: number | null, rooms: HallRoom[]): CourtShape[] {
  const room = rooms.find((candidate) => candidate.floor === floor && isSportsHall(candidate.title));
  const ring = ringsOf(room?.geometry)[0];
  if (ring?.length !== 5) return [];
  const { place, length, width } = planOf(ring);
  return courtLines(place, length, width);
}

function courtLines(place: Place, length: number, width: number): CourtShape[] {
  return courts(length, width).map(({ kind, path, width: line }) => ({
    type: "Feature",
    geometry: { type: "LineString", coordinates: path.map((spot) => place(...spot)) },
    properties: { kind, width: line },
  }));
}

/** The same lines as surfaces that fade out at their sides, in metres from an anchor. */
export function courtFaces(
  shapes: CourtShape[],
  anchor: LngLat,
  up: number,
  dark = 0,
): WellFace<CourtKind>[] {
  return shapes.flatMap(({ geometry, properties: { kind, width } }) =>
    softLine(geometry.coordinates.map((corner) => toMetres(anchor, corner)), width).map(
      ({ corners, opacity }) => ({
        kind,
        corners: corners.map(([x, y]) => [x, y, up + LINE_UP_M * (ORDER.indexOf(kind) + 1)]),
        dark: corners.map(() => dark),
        facing: [0, 0, 1],
        opacity,
      }),
    ),
  );
}

/** Three strips for each piece of a line: solid in the middle, and gone at the outer edge of the others. */
function softLine(path: number[][], width: number): { corners: number[][]; opacity: number[] }[] {
  const isClosed = Math.hypot(path[0][0] - path[path.length - 1][0], path[0][1] - path[path.length - 1][1]) < 0.01;
  const outwards = outwardsAlong(path, isClosed);
  const [inner, outer] = [(width - LINE_BLUR_M) / 2, (width + LINE_BLUR_M) / 2];
  const edges = [[-outer, 0], [-inner, 1], [inner, 1], [outer, 0]];
  const at = (i: number, out: number) => [0, 1].map((axis) => path[i][axis] + outwards[i][axis] * out);
  return path.slice(1).flatMap((_, i) =>
    edges.slice(1).map(([to, toOpacity], edge) => {
      const [from, fromOpacity] = edges[edge];
      return {
        corners: [at(i, from), at(i + 1, from), at(i + 1, to), at(i, to)],
        opacity: [fromOpacity, fromOpacity, toOpacity, toOpacity],
      };
    }),
  );
}

function hallFaces(place: Place, length: number, width: number, anchor: LngLat): HallFace[] {
  const [left, right] = [-WALL_BACK_M, length + WALL_BACK_M];
  const [low, high] = [-WALL_BACK_M, width + WALL_BACK_M];
  const ends = ([[left, low], [right, low], [right, high], [left, high]] as Spot[]).map((spot) =>
    toMetres(anchor, place(...spot)),
  );
  const middle = toMetres(anchor, place(length / 2, width / 2));
  const lines = courtLines(place, length, width);
  return [
    {
      kind: "floor",
      corners: ends.map(([x, y]) => [x, y, -BASEMENT_M]),
      dark: ends.map(() => HALL_FLOOR_DARKNESS),
      facing: [0, 0, 1],
    },
    ...ends.flatMap((from, i) =>
      wellWall(from, ends[(i + 1) % 4], middle, BASEMENT_M, HALL_FLOOR_DARKNESS),
    ),
    ...courtFaces(lines, anchor, -BASEMENT_M, HALL_FLOOR_DARKNESS),
  ];
}

/** Floor 0's walls reach 15 cm in over the hall, and are shorter than this. */
const COVER_IN_M = 0.17;
const COVER_UP_M = 1.3;

/**
 * The foot of the hall's walls once more, in front of the ones that stand on floor 0.
 * Those are not dark, and showed as a light frame round the court while the two
 * floors rose together.
 */
function wallCovers(place: Place, length: number, width: number, anchor: LngLat): HallFace[] {
  const cornersAt = (out: number) =>
    ([[-out, -out], [length + out, -out], [length + out, width + out], [-out, width + out]] as Spot[]).map(
      (spot) => toMetres(anchor, place(...spot)),
    );
  const [inside, back] = [cornersAt(-COVER_IN_M), cornersAt(WALL_BACK_M)];
  const middle = toMetres(anchor, place(length / 2, width / 2));
  return inside.flatMap((from, i) => {
    const to = inside[(i + 1) % 4];
    const strips = wellWall(from, to, middle, BASEMENT_M, HALL_FLOOR_DARKNESS).filter(
      ({ corners }) => corners[0][2] < COVER_UP_M - BASEMENT_M,
    );
    // As dark as the wall is where it meets it, and lit like it, so that no edge shows.
    const { corners, dark, facing } = strips[0];
    const top = corners[2][2];
    const ledge = [from, to, back[(i + 1) % 4], back[i]].map(([x, y]): Vec3 => [x, y, top]);
    return [...strips, { kind: "wall", corners: ledge, dark: ledge.map(() => dark[2]), facing }];
  });
}

/** Every line on the floor, those of the big court last and so on top. */
function courts(length: number, width: number): Stroke[] {
  const strokes: Stroke[] = [];
  // In a hall of another size than the one we were told about they would not fit.
  if (length < BIG_BASKETBALL_M[0] + 2 || width < SMALL_BASKETBALL_M[0] + 1) return strokes;

  /**
   * Draws in metres from the middle of a court, `u` towards its ends and `v`
   * towards its sides. A court that lies across the hall is turned.
   */
  const court = (kind: CourtKind, [x, y]: Spot, isAcross: boolean, thickness: number) => {
    const half = thickness / 2;
    const spot = (u: number, v: number): Spot => (isAcross ? [x - v, y + u] : [x + u, y + v]);
    /** Straight, along the court or across it. */
    const line = (u0: number, v0: number, u1: number, v1: number) => {
      // As far as the outer edge of the line that it ends in.
      const [u, v] = [Math.sign(u1 - u0) * half, Math.sign(v1 - v0) * half];
      strokes.push({ kind, path: [spot(u0 - u, v0 - v), spot(u1 + u, v1 + v)], width: thickness });
    };
    const arc = (u: number, radius: number, from: number, to: number) => {
      const steps = Math.ceil((Math.abs(to - from) * radius) / ARC_STEP_M);
      const path = Array.from({ length: steps + 1 }, (_, step) => {
        const angle = from + ((to - from) * step) / steps;
        return spot(u + radius * Math.cos(angle), radius * Math.sin(angle));
      });
      strokes.push({ kind, path, width: thickness });
    };
    const outline = (u: number, v: number) => {
      const path = [spot(-u, -v), spot(u, -v), spot(u, v), spot(-u, v), spot(-u, -v)];
      strokes.push({ kind, path, width: thickness });
    };
    return { line, arc, outline };
  };

  const middle: Spot = [length / 2, width / 2];
  const inRow = (count: number): Spot[] =>
    Array.from({ length: count }, (_, i) => [(length * (i + 0.5)) / count, width / 2]);

  for (const centre of inRow(BADMINTONS)) {
    const { line, outline } = court("badminton", centre, true, THIN_LINE_M);
    const [u, v] = [BADMINTON_M[0] / 2, BADMINTON_M[1] / 2];
    outline(u, v);
    for (const side of [-1, 1]) {
      line(-u, side * (v - SINGLES_IN_M), u, side * (v - SINGLES_IN_M));
      line(side * SERVICE_FROM_NET_M, -v, side * SERVICE_FROM_NET_M, v);
      line(side * SERVICE_FROM_NET_M, 0, side * u, 0);
    }
  }

  const volleyball = court("volleyball", middle, false, THIN_LINE_M);
  const [reach, side] = [VOLLEYBALL_M[0] / 2, VOLLEYBALL_M[1] / 2];
  volleyball.outline(reach, side);
  for (const u of [-ATTACK_FROM_NET_M, 0, ATTACK_FROM_NET_M]) volleyball.line(u, -side, u, side);

  const basketball = (
    kind: CourtKind,
    centre: Spot,
    isAcross: boolean,
    [long, wide]: readonly [number, number],
    thickness: number,
  ) => {
    const { line, arc, outline } = court(kind, centre, isAcross, thickness);
    const [u, v] = [long / 2, wide / 2];
    outline(u, v);
    line(0, -v, 0, v);
    arc(0, CIRCLE_M, 0, 2 * Math.PI);
    const straight = v - THREE_FROM_SIDE_M;
    const bend = Math.asin(Math.min(straight / THREE_POINTS_M, 1));
    // Both ends, each measured from its own line towards the middle.
    for (const inwards of [1, -1]) {
      const end = -inwards * u;
      const key = end + inwards * KEY_LENGTH_M;
      const turned = inwards > 0 ? 0 : Math.PI;
      for (const half of [-KEY_WIDTH_M / 2, KEY_WIDTH_M / 2]) line(end, half, key, half);
      line(key, -KEY_WIDTH_M / 2, key, KEY_WIDTH_M / 2);
      arc(key, CIRCLE_M, turned - Math.PI / 2, turned + Math.PI / 2);
      // On the small ones it would run through everything else.
      if (kind !== "bigBasketball") continue;
      const until = end + inwards * (BASKET_FROM_END_M + THREE_POINTS_M * Math.cos(bend));
      for (const at of [-straight, straight]) line(end, at, until, at);
      arc(end + inwards * BASKET_FROM_END_M, THREE_POINTS_M, turned - bend, turned + bend);
    }
  };
  for (const centre of inRow(SMALL_BASKETBALLS)) {
    basketball("smallBasketball", centre, true, SMALL_BASKETBALL_M, THIN_LINE_M);
  }
  basketball("bigBasketball", middle, false, BIG_BASKETBALL_M, LINE_M);
  return strokes;
}
