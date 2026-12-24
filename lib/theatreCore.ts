/**
 * Otasali, the school's black-box theatre, in 3D: rows of seats that climb
 * from an empty black floor to the desk that sound and light are run from, with
 * black curtains round that floor. Built from two photographs, one from the
 * floor and one from the back row, and from what a student told us.
 *
 * Heights are under half the real ones, as everything on the map is.
 */

import { roomCategory } from "./mapRoomStyleCore";
import type { LngLat } from "./mapShapeCore";

export type TheatreKind =
  | "seatRed"
  | "seatOrange"
  | "seatPlum"
  /** The black board behind every seat. */
  | "seatBack"
  | "riser"
  | "riserEdge"
  | "seatRail"
  | "curtain"
  /** The control desk: its top, the mixer on it, and the lit side of its screens. */
  | "desk"
  | "mixer"
  | "screen";

export type TheatreShape = {
  type: "Feature";
  geometry: { type: "Polygon"; coordinates: LngLat[][] };
  properties: { kind: TheatreKind; base: number; height: number };
};

/** The side of the room with the stage, which the seats face. */
export type StageSide = "north" | "east" | "south" | "west";
/** Beside the music room. */
const STAGE_SIDE: StageSide = "north";

const ROWS = 13;
/** The control desk stands where there would be two more rows. */
const DESK_ROWS = 2;
const ROW_DEPTH_M = 0.92;
/** How much higher each row is than the one in front of it, so that the last one ends about level with the walls. */
const ROW_RISE_M = 0.055;
/** The front edge of a step, a little lighter, which is what tells the rows apart in the aisles. */
const ROW_EDGE_M = 0.07;
/** Behind the last row, up to the wall. */
const BEHIND_M = 0.35;
/** The stairs up both sides of the seats, and the rail between them and the wall. */
const AISLE_M = 1.35;
const RAIL_M = 0.07;
const RAIL_TOP_M = 0.42;
const SEAT_WIDTH_M = 0.62;
const SEAT_GAP_M = 0.05;
const SEAT_DEPTH_M = 0.42;
const SEAT_TOP_M = 0.2;
const BACK_DEPTH_M = 0.09;
const BACK_TOP_M = 0.44;
const BOARD_M = 0.05;
/** The seats of a row stand towards the back of its step. */
const LEGROOM_M = 0.3;
const DESK_SHARE = 0.35;
const DESK_DEPTH_M = 0.75;
const DESK_TOP_M = 0.34;
const DESK_THICKNESS_M = 0.05;
const MIXER_TOP_M = 0.41;
const SCREEN_TOP_M = 0.62;
const SCREEN_WIDTH_M = 0.75;
/** Black at the back, lit towards whoever sits at the desk. */
const SCREEN_M = 0.04;
const STOOL_M = 0.45;
/** The curtains hang in folds just inside the walls, and are as tall. */
const CURTAIN_TOP_M = 1.15;
const CURTAIN_FROM_WALL_M = 0.2;
const CURTAIN_M = 0.16;
const FOLD_M = 0.42;
const FOLD_DEPTH_M = 0.1;

/** The colours in no order you would notice, but the same ones every time. */
const COLOURS = ["seatRed", "seatOrange", "seatPlum", "seatRed", "seatOrange"] as const;
function colourOf(row: number, seat: number) {
  let mixed = Math.imul(row + 1, 73856093) ^ Math.imul(seat + 1, 19349663);
  mixed = Math.imul(mixed ^ (mixed >>> 15), 2246822507);
  return COLOURS[((mixed ^ (mixed >>> 13)) >>> 0) % COLOURS.length];
}

const METRES_PER_DEGREE = 111_320;

/**
 * Turns metres in the room into places on the map: `across` from the left end
 * of the stage's wall as the audience sees it, and `back` from that wall.
 */
function roomPlan(corners: LngLat[], side: StageSide) {
  const perLng = METRES_PER_DEGREE * Math.cos((corners[0][1] * Math.PI) / 180);
  const length = (a: LngLat, b: LngLat) =>
    Math.hypot((b[0] - a[0]) * perLng, (b[1] - a[1]) * METRES_PER_DEGREE);
  const middle = [0, 1].map((axis) => corners.reduce((sum, c) => sum + c[axis], 0) / 4);
  const outward: Record<StageSide, LngLat> = {
    north: [0, 1],
    east: [1, 0],
    south: [0, -1],
    west: [-1, 0],
  };
  const towards = (i: number) => {
    const next = corners[(i + 1) % 4];
    const x = ((corners[i][0] + next[0]) / 2 - middle[0]) * perLng;
    const y = ((corners[i][1] + next[1]) / 2 - middle[1]) * METRES_PER_DEGREE;
    return (x * outward[side][0] + y * outward[side][1]) / Math.hypot(x, y);
  };
  const first = [0, 1, 2, 3].reduce((best, i) => (towards(i) > towards(best) ? i : best), 0);
  const turned = [0, 1, 2, 3].map((i) => corners[(first + i) % 4]);
  const area = turned.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = turned[(i + 1) % 4];
    return sum + x * nextY - nextX * y;
  }, 0);
  // Anticlockwise, the stage's wall runs from the audience's right to its left.
  const [left, right, backRight, backLeft] =
    area > 0 ? [turned[1], turned[0], turned[3], turned[2]] : turned;
  const width = length(left, right);
  const depth = length(left, backLeft);
  const at = (across: number, back: number): LngLat => {
    const [u, v] = [across / width, back / depth];
    return [0, 1].map(
      (axis) =>
        (left[axis] * (1 - u) + right[axis] * u) * (1 - v) +
        (backLeft[axis] * (1 - u) + backRight[axis] * u) * v,
    ) as LngLat;
  };
  return { width, depth, at };
}

type MapRoom = { title?: unknown; room_number?: unknown; floor?: unknown; geometry?: unknown };

/** A room's four corners, or `null` for one of another shape. */
function cornersOf(geometry: unknown): LngLat[] | null {
  const ring = (geometry as { coordinates?: unknown[] } | null)?.coordinates?.[0];
  if (!Array.isArray(ring) || ring.length !== 5) return null;
  return ring.slice(0, 4) as LngLat[];
}

/** Everything that stands in Otasali, when it is on this floor. */
export function theatreShapes(
  floor: number | null,
  rooms: MapRoom[],
  side: StageSide = STAGE_SIDE,
): TheatreShape[] {
  const room = rooms.find(
    (candidate) =>
      candidate.floor === floor &&
      roomCategory(candidate.title as string, candidate.room_number as string, null) === "theatre",
  );
  const corners = room ? cornersOf(room.geometry) : null;
  if (!corners) return [];
  const { width, depth, at } = roomPlan(corners, side);
  const front = depth - BEHIND_M - (ROWS + DESK_ROWS) * ROW_DEPTH_M;
  const seats = Math.floor((width - 2 * AISLE_M) / SEAT_WIDTH_M);
  // A room too small for them has been drawn as something else.
  if (front < 2 || seats < 4) return [];

  const shapes: TheatreShape[] = [];
  const add = (
    kind: TheatreKind,
    [x0, x1]: [number, number],
    [y0, y1]: [number, number],
    base: number,
    height: number,
  ) =>
    shapes.push({
      type: "Feature",
      geometry: {
        type: "Polygon",
        coordinates: [[at(x0, y0), at(x0, y1), at(x1, y1), at(x1, y0), at(x0, y0)]],
      },
      properties: { kind, base, height },
    });

  const start = (width - seats * SEAT_WIDTH_M) / 2;
  const end = width - start;
  const inside = CURTAIN_FROM_WALL_M;
  for (let row = 0; row <= ROWS; row++) {
    const near = front + row * ROW_DEPTH_M;
    // The last step is the desk's, as deep as the rows it replaces.
    const far = row === ROWS ? depth - inside : near + ROW_DEPTH_M;
    // The first row stands on the floor itself.
    const step = row * ROW_RISE_M;
    if (row > 0) {
      add("riserEdge", [inside, width - inside], [near, near + ROW_EDGE_M], 0, step);
      add("riser", [inside, width - inside], [near + ROW_EDGE_M, far], 0, step);
      for (const x of [inside, width - inside - RAIL_M]) {
        add("seatRail", [x, x + RAIL_M], [near, far], step, step + RAIL_TOP_M);
      }
    }
    if (row === ROWS) break;
    const seatFront = near + LEGROOM_M;
    const backFront = seatFront + SEAT_DEPTH_M;
    const backEnd = backFront + BACK_DEPTH_M;
    for (let seat = 0; seat < seats; seat++) {
      const kind = colourOf(row, seat);
      const x = start + seat * SEAT_WIDTH_M;
      const across: [number, number] = [x + SEAT_GAP_M / 2, x + SEAT_WIDTH_M - SEAT_GAP_M / 2];
      add(kind, across, [seatFront, backFront], step, step + SEAT_TOP_M);
      add(kind, across, [backFront, backEnd], step, step + BACK_TOP_M);
    }
    const board: [number, number] = [backEnd, backEnd + BOARD_M];
    add("seatBack", [start, end], board, step, step + BACK_TOP_M - 0.04);
  }

  const deskFloor = ROWS * ROW_RISE_M;
  const deskWidth = (end - start) * DESK_SHARE;
  const deskFrom = (width - deskWidth) / 2;
  const deskFront = front + ROWS * ROW_DEPTH_M + LEGROOM_M;
  const deskBack = deskFront + DESK_DEPTH_M;
  const deskTop = deskFloor + DESK_TOP_M;
  const alongDesk = (from: number, to: number): [number, number] => [
    deskFrom + from,
    deskFrom + to,
  ];
  add("desk", alongDesk(0, deskWidth), [deskFront, deskBack], deskTop - DESK_THICKNESS_M, deskTop);
  add(
    "curtain",
    alongDesk(0.06, deskWidth - 0.06),
    [deskFront + 0.05, deskFront + 0.12],
    deskFloor,
    deskTop - DESK_THICKNESS_M,
  );
  // The mixer in the middle, a screen on either side of it and a stool at each.
  const mixer: [number, number] = [deskWidth * 0.3, deskWidth * 0.7];
  add(
    "mixer",
    alongDesk(...mixer),
    [deskFront + 0.18, deskBack - 0.08],
    deskTop,
    deskFloor + MIXER_TOP_M,
  );
  for (const middle of [mixer[0] / 2, (mixer[1] + deskWidth) / 2]) {
    const screen = alongDesk(middle - SCREEN_WIDTH_M / 2, middle + SCREEN_WIDTH_M / 2);
    const back = deskFront + 0.15;
    const top = deskFloor + SCREEN_TOP_M;
    add("curtain", screen, [back, back + SCREEN_M], deskTop, top);
    add("screen", screen, [back + SCREEN_M, back + 2 * SCREEN_M], deskTop, top);
    const stool = alongDesk(middle - STOOL_M / 2, middle + STOOL_M / 2);
    const stoolFloor = deskFloor + SEAT_TOP_M;
    add("curtain", stool, [deskBack + 0.1, deskBack + 0.1 + STOOL_M], deskFloor, stoolFloor);
  }

  /** Every other fold stands out from the wall. */
  const folds = (from: number, to: number, hang: (at: [number, number], out: number) => void) => {
    const count = Math.max(1, Math.round((to - from) / FOLD_M));
    for (let i = 0; i < count; i++) {
      const fold = (n: number) => from + ((to - from) * n) / count;
      hang([fold(i), fold(i + 1)], (i % 2) * FOLD_DEPTH_M);
    }
  };
  folds(inside, width - inside, (across, out) =>
    add("curtain", across, [inside, inside + CURTAIN_M + out], 0, CURTAIN_TOP_M),
  );
  folds(inside + CURTAIN_M, front, (back, out) => {
    add("curtain", [inside, inside + CURTAIN_M + out], back, 0, CURTAIN_TOP_M);
    add("curtain", [width - inside - CURTAIN_M - out, width - inside], back, 0, CURTAIN_TOP_M);
  });
  return shapes;
}
