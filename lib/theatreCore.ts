/**
 * Otasali, the school's black-box theatre, in 3D: rows of seats that climb
 * from an empty black floor to the desk that sound and light are run from, with
 * black curtains round that floor. Built from two photographs, one from the
 * floor and one from the back row, and from what a student told us.
 *
 * Heights are under half the real ones, as everything on the map is.
 */

import type { LngLat } from "./mapShapeCore";
import { cut, cutter, without, type Range } from "./wallCutCore";

export type TheatreKind =
  | "seatRed"
  | "seatOrange"
  | "seatPlum"
  /** The black board behind every seat. */
  | "seatBack"
  | "riser"
  | "riserEdge"
  | "seatRail"
  /** A half of a door, the frame round the whole door, the handles, and the name on the main one. */
  | "door"
  | "doorFrame"
  | "doorHandle"
  | "doorName"
  /** The floor of the short hallway behind the stage. */
  | "floor"
  /** The sofas without a back in the hallway, across from the hall. */
  | "hallwaySofa"
  /** The curtains, the panels beside the stairs, and what else is black. */
  | "black"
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
/** The stairs up both sides of the seats, and the black panel with a handrail beside them. */
const AISLE_M = 1.25;
const RAIL_M = 0.07;
const RAIL_TOP_M = 0.42;
const HANDRAIL_M = 0.04;
/** On the audience's right a curtain hangs between that panel and the wall. */
const BESIDE_CURTAIN_M = 0.32;
/** On its left there is a way through on the floor of the stage, behind the stairs, to the back door. */
const PASSAGE_M = 1.45;

/**
 * Behind the stage: a short hallway, which has a wall and a door of its own
 * towards the side hallway, and Temevarasto on its other side. In the map data
 * the store is one solid wall, and the hallway is open. In metres in Otasali's
 * plan, along the middles of the walls between them.
 */
const STORE_ACROSS_M: Range = [14.57, 21.75];
const STORE_BACK_M: Range = [-7.6, -2.62];
/** Inside its walls, which is what is taken out of the solid one. */
const STORE_INSIDE_M: [across: Range, back: Range] = [[14.68, 21.61], [-7.43, -2.77]];
/** The outer half of a wall, and a little more. */
const HALF_WALL_M = 0.12;
/** As tall and thick as the walls from the editor (`WALL_HEIGHT_M` in `floorModelCore`). */
const WALL_TOP_M = 1.2;
const WALL_M = 0.2;
/** The one between the store and the hallways is thicker. */
const STORE_WALL_M = 0.31;
const FLOOR_TOP_M = 0.02;
/** Music room 1504, which shares the stage's wall and is black too. */
const MUSIC_ACROSS_M: Range = [0, STORE_ACROSS_M[0]];
const MUSIC_BACK_M: Range = [-7.64, 0];

type TheatreDoor = {
  /** The wall it is in, as the audience sees it, or the one between the store and the short hallway. */
  wall: "stage" | "right" | "back" | "store";
  /** Along that wall, from the audience's left or from the stage. */
  from: number;
  to: number;
  /** Whether each half stands open, from `from` on. One that is hardly used is drawn shut. */
  open: boolean[];
  /** A single door hangs from `from`, unless there is something in its way there. */
  hangsFromTo?: boolean;
  /** Has the hall's name on the outside, on the left half. */
  named?: boolean;
};
const DOORS: TheatreDoor[] = [
  // The main one.
  { wall: "right", from: 5.5, to: 7.3, open: [true, true], named: true },
  { wall: "right", from: 1.7, to: 3.5, open: [false, false] },
  { wall: "stage", from: 15.7, to: 17.5, open: [false, false] },
  // As near the corner as the short wall in the hallway behind it allows, and opening away from that wall.
  { wall: "back", from: 0.8, to: 1.6, open: [true], hangsFromTo: true },
  // Into the short hallway: only the right half, as you come from the side hallway.
  { wall: "right", from: -2.15, to: -0.45, open: [true, false] },
  { wall: "store", from: 16, to: 16.9, open: [false] },
];
const DOOR_THICKNESS_M = 0.08;
/** Between the halves, and between them and the frame. */
const DOOR_GAP_M = 0.015;
const DOOR_TOP_M = 1.02;
/** The frame goes round the sides and the top, and stands out a little from both sides of the wall. */
const FRAME_M = 0.09;
const FRAME_FROM_WALL_M = 0.03;
/**
 * The map leaves a shape out when its area, as a share of the whole world,
 * rounds to nothing: at random, and only under about this size. A handle is far
 * smaller, so everything on a door is one shape with a core that is hidden
 * inside the door.
 */
export const LEAST_DRAWN_M2 = 0.022;
/** How far that core stays from the door's faces and ends. */
const CORE_FROM_FACE_M = 0.005;
const CORE_FROM_END_M = 0.03;
/**
 * A handle to press down, on both sides of each half: the outline of its plate,
 * and of the lever on a neck, both from the edge that opens and out from the
 * door's face.
 */
type Outline = [fromEdge: number, out: number][];
const HANDLE: { up: Range; outline: Outline }[] = [
  { up: [0.42, 0.58], outline: [[0.05, 0], [0.05, 0.01], [0.09, 0.01], [0.09, 0]] },
  {
    up: [0.51, 0.535],
    outline: [[0.058, 0], [0.058, 0.055], [0.19, 0.055], [0.19, 0.035], [0.082, 0.035], [0.082, 0]],
  },
];
/**
 * The name on the main door reads upwards along the outer edge of the left
 * half. The map cannot stand its own text up, so the letters are built: seven
 * rows each, from the top.
 */
const NAME = [
  [" ### ", "#   #", "#   #", "#   #", "#   #", "#   #", " ### "],
  ["#####", "  #  ", "  #  ", "  #  ", "  #  ", "  #  ", "  #  "],
  [" ### ", "#   #", "#   #", "#####", "#   #", "#   #", "#   #"],
  [" ####", "#    ", "#    ", " ### ", "    #", "    #", "#### "],
  [" ### ", "#   #", "#   #", "#####", "#   #", "#   #", "#   #"],
  ["#   ", "#   ", "#   ", "#   ", "#   ", "#   ", "####"],
  ["#", "#", "#", "#", "#", "#", "#"],
];
const NAME_DOT_M = 0.023;
const NAME_FROM_EDGE_M = 0.06;
const NAME_OUT_M = 0.012;
/** Further than any wall is thick. */
const DOOR_REACH_M = 0.25;
/**
 * The hallway's sofas stand against its other wall, which is not quite in line
 * with Otasali: how far that wall is out from the hall's, at the stage and per
 * metre from there. You pass all of them on the way from Temenurkka to the main
 * door: the first one stands a quarter of the hall from that end.
 */
const HALLWAY_M = 3.3;
const HALLWAY_WIDENS = 0.0085;
const SOFAS = 3;
const FIRST_SOFA = 0.75;
const SOFA_GAP_M = 0.8;
const SOFA_LENGTH_M = 2.2;
const SOFA_DEPTH_M = 0.8;
const SOFA_TOP_M = 0.21;
const SEATS = 25;
/** Narrower than this, and the room is not the one the seats were counted in. */
const LEAST_SEAT_WIDTH_M = 0.4;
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

type MapRoom = { title?: unknown; floor?: unknown; geometry?: unknown };

const isTitled = (room: MapRoom, name: string) =>
  String(room.title ?? "").trim().toLowerCase() === name;

/** A room's four corners, or `null` for one of another shape. */
function cornersOf(geometry: unknown): LngLat[] | null {
  const ring = (geometry as { coordinates?: unknown[] } | null)?.coordinates?.[0];
  if (!Array.isArray(ring) || ring.length !== 5) return null;
  return ring.slice(0, 4) as LngLat[];
}

function theatrePlan(floor: number | null, rooms: MapRoom[], side: StageSide) {
  const room = rooms.find((candidate) => candidate.floor === floor && isTitled(candidate, "otasali"));
  const corners = room ? cornersOf(room.geometry) : null;
  if (!corners) return null;
  const { width, depth, at } = roomPlan(corners, side);
  const front = depth - BEHIND_M - (ROWS + DESK_ROWS) * ROW_DEPTH_M;
  // From one panel to the other, which is what the steps fill.
  const left = CURTAIN_FROM_WALL_M + PASSAGE_M;
  const right = width - CURTAIN_FROM_WALL_M - BESIDE_CURTAIN_M;
  const seatWidth = (right - left - 2 * (RAIL_M + AISLE_M)) / SEATS;
  if (front < 2 || seatWidth < LEAST_SEAT_WIDTH_M) return null;
  return { width, depth, at, front, left, right, seatWidth };
}

export type TheatreWall = { rings: LngLat[][]; black: boolean };

/** A place by its distance along a wall and out from its middle, away from the room. */
function besideWall({ width, depth, at }: ReturnType<typeof roomPlan>, wall: TheatreDoor["wall"]) {
  return (along: number, out: number): LngLat => {
    if (wall === "stage") return at(along, -out);
    if (wall === "store") return at(along, STORE_BACK_M[1] + out);
    return wall === "right" ? at(width + out, along) : at(along, depth + out);
  };
}

/**
 * Splits a wall from the editor into what is black and what is as light as
 * every other wall. Otasali's walls, and those of the store, the short hallway
 * and the music room behind the stage, are black inside, and Otasali's towards
 * the hallways too. Their outer half towards the WC, another room or the yard
 * is not, and neither is the store's, which ends the side hallway. The doors
 * are cut out, and so is the inside of the store. Any other wall comes back
 * whole.
 */
export function theatreWalls(
  floor: number | null,
  rooms: MapRoom[],
): (rings: LngLat[][]) => TheatreWall[] {
  const plan = theatrePlan(floor, rooms, STAGE_SIDE);
  if (!plan) return (rings) => [{ rings, black: false }];
  const { width, depth, at } = plan;
  const piece = (across: Range, back: Range) => cutter(at, across, back);
  const right = width + HALF_WALL_M;
  const blackParts = [
    piece([0, right], [0, depth + HALF_WALL_M]),
    piece([STORE_ACROSS_M[0], right], [STORE_BACK_M[1], 0]),
    piece(STORE_ACROSS_M, STORE_BACK_M),
    piece(MUSIC_ACROSS_M, MUSIC_BACK_M),
  ];
  const store = piece(...STORE_INSIDE_M);
  const doorways = DOORS.map(({ wall, from, to }) =>
    cutter(besideWall(plan, wall), [from, to], [-DOOR_REACH_M, DOOR_REACH_M]),
  );
  const theirs = [...blackParts, store].map(({ inside }) => inside);
  return (rings) => {
    if (!cut(rings, theirs).length) return [{ rings, black: false }];
    const walls = [...doorways, store].reduce(without, [rings]);
    const light = blackParts.reduce(without, walls);
    const black = walls.flatMap((wall) => cut(wall, blackParts.map(({ inside }) => inside)));
    return [
      ...light.map((part) => ({ rings: part, black: false })),
      ...black.map((part) => ({ rings: part, black: true })),
    ];
  };
}

const STORE_TITLE = "Temevarasto";

/**
 * The map data has no room where Temevarasto is, so the app adds it to those
 * it has downloaded: it is Otasali's row with a name, a number and a place of
 * its own. Once the editor has a room by that name, that one is used.
 */
export function withTheatreStore<T extends MapRoom & { id: string }>(rooms: T[]): T[] {
  const otasali = rooms.find((room) => isTitled(room, "otasali"));
  const plan = otasali && theatrePlan(otasali.floor as number, rooms, STAGE_SIDE);
  if (!plan || rooms.some((room) => isTitled(room, STORE_TITLE.toLowerCase()))) return rooms;
  const [[x0, x1], [y0, y1]] = [STORE_ACROSS_M, STORE_BACK_M];
  const ring = [plan.at(x0, y0), plan.at(x0, y1), plan.at(x1, y1), plan.at(x1, y0)];
  const store = {
    ...otasali,
    id: "f4348a5d-d9a3-4ae9-b2d7-7f76d2a1e18a",
    title: STORE_TITLE,
    room_number: null,
    description: "",
    seats: null,
    equipment: null,
    wilma_id: null,
    image_url: null,
    schedule: null,
    geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] },
  };
  return [...rooms, store];
}

/**
 * Everything that stands in Otasali and behind its stage, when it is on this
 * floor. On the lighter map each row of seats is one piece, in the colours of
 * the seats by turns, and the curtains have no folds.
 */
export function theatreShapes(
  floor: number | null,
  rooms: MapRoom[],
  side: StageSide = STAGE_SIDE,
  isLight = false,
): TheatreShape[] {
  const plan = theatrePlan(floor, rooms, side);
  if (!plan) return [];
  const { width, depth, at, front, left, right, seatWidth } = plan;

  const shapes: TheatreShape[] = [];
  const stand = (kind: TheatreKind, ring: LngLat[], base: number, height: number) =>
    shapes.push({
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] },
      properties: { kind, base, height },
    });
  const add = (
    kind: TheatreKind,
    [x0, x1]: [number, number],
    [y0, y1]: [number, number],
    base: number,
    height: number,
    place = at,
  ) => stand(kind, [place(x0, y0), place(x0, y1), place(x1, y1), place(x1, y0)], base, height);

  const start = (left + right - SEATS * seatWidth) / 2;
  const end = start + SEATS * seatWidth;
  const inside = CURTAIN_FROM_WALL_M;
  for (let row = 0; row <= ROWS; row++) {
    const near = front + row * ROW_DEPTH_M;
    // The last step is the desk's, as deep as the rows it replaces.
    const far = row === ROWS ? depth - inside : near + ROW_DEPTH_M;
    // The first row stands on the floor itself.
    const step = row * ROW_RISE_M;
    if (row > 0) {
      add("riserEdge", [left, right], [near, near + ROW_EDGE_M], 0, step);
      add("riser", [left, right], [near + ROW_EDGE_M, far], 0, step);
      const railTop = step + RAIL_TOP_M;
      for (const x of [left - RAIL_M, right]) {
        add("black", [x, x + RAIL_M], [near, far], 0, railTop - HANDRAIL_M);
        add("seatRail", [x, x + RAIL_M], [near, far], railTop - HANDRAIL_M, railTop);
      }
    }
    if (row === ROWS) break;
    const seatFront = near + LEGROOM_M;
    const backFront = seatFront + SEAT_DEPTH_M;
    const backEnd = backFront + BACK_DEPTH_M;
    const pieces = isLight ? 1 : SEATS;
    const pieceWidth = (end - start) / pieces;
    for (let seat = 0; seat < pieces; seat++) {
      const kind = isLight ? COLOURS[row % COLOURS.length] : colourOf(row, seat);
      const x = start + seat * pieceWidth;
      const across: [number, number] = [x + SEAT_GAP_M / 2, x + pieceWidth - SEAT_GAP_M / 2];
      add(kind, across, [seatFront, backFront], step, step + SEAT_TOP_M);
      add(kind, across, [backFront, backEnd], step, step + BACK_TOP_M);
    }
    const board: [number, number] = [backEnd, backEnd + BOARD_M];
    add("seatBack", [start, end], board, step, step + BACK_TOP_M - 0.04);
  }

  const deskFloor = ROWS * ROW_RISE_M;
  const deskWidth = (end - start) * DESK_SHARE;
  const deskFrom = (start + end - deskWidth) / 2;
  const deskFront = front + ROWS * ROW_DEPTH_M + LEGROOM_M;
  const deskBack = deskFront + DESK_DEPTH_M;
  const deskTop = deskFloor + DESK_TOP_M;
  const alongDesk = (from: number, to: number): [number, number] => [
    deskFrom + from,
    deskFrom + to,
  ];
  add("desk", alongDesk(0, deskWidth), [deskFront, deskBack], deskTop - DESK_THICKNESS_M, deskTop);
  add(
    "black",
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
    add("black", screen, [back, back + SCREEN_M], deskTop, top);
    add("screen", screen, [back + SCREEN_M, back + 2 * SCREEN_M], deskTop, top);
    const stool = alongDesk(middle - STOOL_M / 2, middle + STOOL_M / 2);
    const stoolFloor = deskFloor + SEAT_TOP_M;
    add("black", stool, [deskBack + 0.1, deskBack + 0.1 + STOOL_M], deskFloor, stoolFloor);
  }

  /** Every other fold stands out from the wall. */
  const folds = (from: number, to: number, hang: (at: [number, number], out: number) => void) => {
    const count = isLight ? 1 : Math.max(1, Math.round((to - from) / FOLD_M));
    for (let i = 0; i < count; i++) {
      const fold = (n: number) => from + ((to - from) * n) / count;
      hang([fold(i), fold(i + 1)], (i % 2) * FOLD_DEPTH_M);
    }
  };
  folds(inside, width - inside, (across, out) =>
    add("black", across, [inside, inside + CURTAIN_M + out], 0, CURTAIN_TOP_M),
  );
  folds(inside + CURTAIN_M, front, (back, out) =>
    add("black", [inside, inside + CURTAIN_M + out], back, 0, CURTAIN_TOP_M),
  );
  // Drawn aside at the doors that are open.
  const gaps = DOORS.filter(({ wall, from }) => wall === "right" && from > 0).sort(
    (a, b) => a.from - b.from,
  );
  [...gaps, null].forEach((door, i) =>
    folds(i ? gaps[i - 1].to : inside + CURTAIN_M, door?.from ?? depth - inside, (back, out) =>
      add("black", [width - inside - CURTAIN_M - out, width - inside], back, 0, CURTAIN_TOP_M),
    ),
  );

  for (const { wall, from, to, open, hangsFromTo, named } of DOORS) {
    const place = besideWall(plan, wall);
    const deep = (wall === "store" ? STORE_WALL_M : WALL_M) / 2 + FRAME_FROM_WALL_M;
    const across: Range = [-deep, deep];
    add("doorFrame", [from, from + FRAME_M], across, 0, DOOR_TOP_M, place);
    add("doorFrame", [to - FRAME_M, to], across, 0, DOOR_TOP_M, place);
    add("doorFrame", [from, to], across, DOOR_TOP_M, DOOR_TOP_M + FRAME_M, place);

    const leaf = (to - from - 2 * FRAME_M) / open.length;
    open.forEach((isOpen, i) => {
      // The second half of a double door is hung the other way round.
      const [hinge, turn] = i || hangsFromTo ? [to - FRAME_M, -1] : [from + FRAME_M, 1];
      const middle = hinge + (turn * DOOR_THICKNESS_M) / 2;
      /**
       * A place on the half: along it from its hinge, and out from its middle
       * towards the side that is outside when it is shut. An open one stands out
       * into the hallway, which shows from above that it is a door.
       */
      const onDoor = (along: number, out: number) =>
        isOpen ? place(middle - turn * out, deep + along) : place(hinge + turn * along, out);
      const half = DOOR_THICKNESS_M / 2;
      const [near, far] = [DOOR_GAP_M, leaf - DOOR_GAP_M];
      stand(
        "door",
        [onDoor(near, -half), onDoor(near, half), onDoor(far, half), onDoor(far, -half)],
        DOOR_GAP_M,
        DOOR_TOP_M - DOOR_GAP_M,
      );
      /** Something on the door's outer side (1) or inner side (-1), whose outline runs from the edge that opens. */
      const mount = (kind: TheatreKind, face: 1 | -1, outline: Outline, [low, top]: Range) => {
        const core = half - CORE_FROM_FACE_M;
        const ends = [far - CORE_FROM_END_M, near + CORE_FROM_END_M];
        stand(
          kind,
          [
            onDoor(ends[1], -face * core),
            onDoor(ends[0], -face * core),
            onDoor(ends[0], face * core),
            ...outline.map(([fromEdge, out]) =>
              onDoor(leaf - fromEdge, face * (out > 0 ? half + out : core)),
            ),
            onDoor(ends[1], face * core),
          ],
          low,
          top,
        );
      };
      for (const { up, outline } of HANDLE) {
        mount("doorHandle", 1, outline, up);
        mount("doorHandle", -1, outline, up);
      }
      // From the hallway the left half is the second one: the audience looks the other way.
      if (named && i === 1) {
        const dots = NAME.reduce((sum, [row]) => sum + row.length + 1, -1);
        let low = (DOOR_TOP_M - dots * NAME_DOT_M) / 2;
        for (const letter of NAME) {
          letter.forEach((row, down) => {
            // Its outer edge is the one with the hinges.
            const start = leaf - NAME_FROM_EDGE_M - down * NAME_DOT_M;
            const end = start - NAME_DOT_M;
            const outline: Outline = [[end, 0], [end, NAME_OUT_M], [start, NAME_OUT_M], [start, 0]];
            for (const { index, 0: line } of row.matchAll(/#+/g)) {
              const from = low + index * NAME_DOT_M;
              mount("doorName", 1, outline, [from, from + line.length * NAME_DOT_M]);
            }
          });
          low += (letter[0].length + 1) * NAME_DOT_M;
        }
      }
    });
  }

  for (let i = 0; i < SOFAS; i++) {
    const middle = depth * FIRST_SOFA - i * (SOFA_LENGTH_M + SOFA_GAP_M);
    const back = width + HALLWAY_M + middle * HALLWAY_WIDENS;
    const along: Range = [middle - SOFA_LENGTH_M / 2, middle + SOFA_LENGTH_M / 2];
    add("hallwaySofa", [back - SOFA_DEPTH_M, back], along, 0, SOFA_TOP_M);
  }

  // Otasali's wall goes on to the store, with that hallway's door in it.
  const [storeLeft, storeWall] = [STORE_ACROSS_M[0], STORE_BACK_M[1]];
  const [doorFrom, doorTo] = DOORS.filter(({ wall, from }) => wall === "right" && from < 0).flatMap(
    ({ from, to }) => [from, to],
  );
  const wall: Range = [width - WALL_M / 2, width + WALL_M / 2];
  add("black", wall, [storeWall, doorFrom], 0, WALL_TOP_M);
  add("black", wall, [doorTo, 0], 0, WALL_TOP_M);
  add("floor", [storeLeft, width], [storeWall, 0], 0, FLOOR_TOP_M);
  return shapes;
}
