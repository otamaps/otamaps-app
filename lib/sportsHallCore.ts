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
import { type LngLat, ringCentre } from "./mapShapeCore";
import { toMetres } from "./piazzaCore";
import { type Cutter, cutter, type Place } from "./wallCutCore";
import { WALL_BACK_M, type WellFace, wellWall } from "./wellCore";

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
};

/** A painted line on the floor of the hall itself, `width` metres wide. */
export type CourtShape = {
  type: "Feature";
  geometry: { type: "LineString"; coordinates: LngLat[] };
  properties: { kind: CourtKind; width: number };
};

/** The two floors are drawn a little over a metre apart in the editor. */
const SAME_PLACE_M = 3;

/**
 * How far below floor 1 the hall's floor lies. Much more than the storey that
 * the map puts between two floors: with that, the court looked as if it were
 * on floor 1 itself.
 */
const DEPTH_M = 5;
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
      corners: ends.map(([x, y]) => [x, y, -DEPTH_M]),
      dark: ends.map(() => HALL_FLOOR_DARKNESS),
      facing: [0, 0, 1],
    },
    ...ends.flatMap((from, i) =>
      wellWall(from, ends[(i + 1) % 4], middle, DEPTH_M, HALL_FLOOR_DARKNESS),
    ),
    ...courtFaces(lines, anchor, -DEPTH_M, HALL_FLOOR_DARKNESS),
  ];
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
