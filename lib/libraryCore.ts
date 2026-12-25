/**
 * The Helmet library on floor 1, from three photos that Farrukh sent on
 * 2026-12-25: its bookshelves and the two large round sofas, one of them on a low
 * platform with a dark carpet. He asked to leave the tables and chairs out, but
 * for the long wooden one by the windows. The photos show which wall each thing
 * stands by. The distances are estimated from them, to half a metre or so. He
 * described the wall towards the school's hallway, which is not in them: a door
 * next to the meeting room with solid wall round it, and glass from there on,
 * with a group of the red lockers in front of its other end.
 */

import type { LngLat } from "./mapShapeCore";
import { toMetres } from "./piazzaCore";
import { redLockers } from "./stairsDownCore";
import { type Cutter, cutter, type Place, type Range } from "./wallCutCore";

type MapRoom = { title?: unknown; floor?: unknown; geometry?: unknown };

export type LibraryKind =
  | "shelfFrame"
  | "shelfInside"
  | "bookLight"
  | "bookGrey"
  | "bookRed"
  | "libraryTable"
  | "libraryTableLeg"
  /** What is solid but not in the map data as a wall. */
  | "libraryWall"
  | "libraryDoor"
  | "libraryDoorHandle"
  /** As by the main entrance: the low edge under a window, the post in it, and the glass. */
  | "windowSill"
  | "windowPost"
  | "pane"
  | "redLocker"
  | "redLockerEdge"
  | "libraryPlatform"
  | "librarySofa";

export type LibraryShape = {
  type: "Feature";
  geometry: { type: "Polygon"; coordinates: LngLat[][] };
  properties: { kind: LibraryKind; base: number; height: number };
};

type Point = [number, number];

const FLOOR = 1;
const METRES_PER_DEGREE = 111_320;
/** The western wall, from the meeting room in the south to the WC in the north. */
const WEST_WALL_M = 14.68;
/** How far off that may be before the room has been redrawn as something else. */
const REDRAWN_M = 0.7;
/** From the room's outline, along the middle of the walls, to where things stand. */
const IN_M = 0.1;

const SECTION_M = 0.95;
const SHELF_DEPTH_M = 0.34;
const UPRIGHT_M = 0.08;
const BOARD_M = 0.035;
/** The dark back, and how far out from the wall the books go. */
const BACK_M = 0.1;
const BOOKS_OUT_M = 0.28;
/** As tall as the lockers, and the lower ones that you see over. */
const TALL = { top: 1.05, rows: 3 };
const LOW = { top: 0.68, rows: 2 };
/** Few colours: with one for every other book, the shelves shouted. */
const BOOKS: LibraryKind[] = ["bookLight", "bookGrey", "bookLight", "bookLight", "bookGrey", "bookRed", "bookGrey"];
const BOOK_RUNS = 3;

/** Metres east from the western wall and north from the meeting room's. */
type Bank = { from: Point; along: Point; faces: Point; sections: number; size: typeof TALL };
const [NORTH, SOUTH, EAST, WEST]: Point[] = [[0, 1], [0, -1], [1, 0], [-1, 0]];
const BANKS: Bank[] = [
  // Round the southern sofa, with a low one towards the platform that has books on both sides.
  { from: [0.7, IN_M], along: EAST, faces: NORTH, sections: 3, size: TALL },
  { from: [IN_M, 1.4], along: NORTH, faces: EAST, sections: 3, size: TALL },
  { from: [IN_M, 5.15], along: EAST, faces: SOUTH, sections: 2, size: LOW },
  { from: [IN_M, 5.15], along: EAST, faces: NORTH, sections: 2, size: LOW },
  // Behind the one on the platform, and a low one across the end of it, as a wall.
  { from: [IN_M, 5.5], along: NORTH, faces: EAST, sections: 4, size: TALL },
  { from: [IN_M, 10.1], along: NORTH, faces: EAST, sections: 2, size: TALL },
  { from: [IN_M, 12.66], along: EAST, faces: SOUTH, sections: 3, size: LOW },
  // Across the northern end, and along the windows to the door.
  { from: [6.95, 14.6], along: EAST, faces: SOUTH, sections: 5, size: TALL },
  { from: [12.12, 12.3], along: NORTH, faces: WEST, sections: 2, size: TALL },
  { from: [12.05, 8.2], along: NORTH, faces: WEST, sections: 1, size: TALL },
];

const PLATFORM: { east: Range; north: Range } = { east: [IN_M, 4.2], north: [5.2, 12.3] };
const PLATFORM_TOP_M = 0.08;

/** Behind the row across the northern end. What is left beside it is a narrow hall to 1118. */
const SOLID: { east: Range; north: Range } = { east: [6.8, 12.4], north: [14.6, 18.95] };
/** As tall as the walls from the editor (`WALL_HEIGHT_M` in `floorModelCore`). */
const WALL_TOP_M = 1.2;

/** You stand at it, or sit on a high stool, so it is as tall as the ones by the main entrance. */
const TABLE: { east: Range; north: Range } = { east: [9.8, 10.75], north: [9.2, 12.2] };
const TABLE_TOP_M = 0.52;
const TABLE_THICKNESS_M = 0.05;
const TABLE_LEG_M = 0.1;

/** The middle of the wall towards the school's hallway, from the meeting room to the corner in the east. */
const HALLWAY_WALL: [Point, Point] = [[4.88, -2.78], [12.02, -2.63]];
const HALLWAY_WALL_M = 0.3;
/** Along that wall. As the wall is one shape in the map data, these are taken out of it. */
const DOOR: Range = [0.5, 1.45];
const GLASS: Range = [1.85, 6.95];
/** Nearly to the top of the wall: as low as doors are, it looked like a hatch from above. */
const DOOR_TOP_M = 1.12;
const DOOR_M = 0.08;
const HANDLE: Range = [1.12, 1.36];
const PANES = 4;
const PANE_M = 0.05;
const PANE_GAP_M = 0.03;
/** Five doors, which cover between one and a half and two of the panes from Harrin koppi's side. */
const LOCKERS: Range = [4.85, 6.95];
/** From the middle of the wall to its face. */
const LOCKERS_OUT_M = 0.15;

/** The window behind the table, between the two shelves there: the middle of the outer wall. */
const WINDOW: [Point, Point] = [[12.13, 9.22], [12.22, 12.24]];
const WINDOW_SILL_TOP_M = 0.08;
const WINDOW_SILL_M = 0.24;
const WINDOW_POST_M = 0.13;

const SOFA_DEPTH_M = 0.8;
const SOFA_BACK_M = 0.18;
const SEAT_TOP_M = 0.2;
const BACK_TOP_M = 0.42;
/** A round sofa: its middle, its outer edge, and its pieces in degrees from east towards north. */
type RoundSofa = { middle: Point; radius: number; base: number; pieces: Range[] };
const SOFAS: RoundSofa[] = [
  // You walk in from the east.
  { middle: [2.15, 2.35], radius: 1.65, base: 0, pieces: [[62, 128], [138, 222], [232, 298]] },
  // Its opening is towards the south-east. The last piece stands by the plant wall.
  { middle: [2.3, 8.4], radius: 1.75, base: PLATFORM_TOP_M, pieces: [[45, 104], [112, 178], [180, 246]] },
];
const DEGREES_PER_PIECE = 8;

function libraryPlace(floor: number | null, rooms: MapRoom[]): Place | null {
  const room = rooms.find(
    (candidate) =>
      candidate.floor === floor &&
      String(candidate.title ?? "").trim().toLowerCase() === "helmet",
  );
  const ring = (room?.geometry as { coordinates?: LngLat[][] } | null | undefined)?.coordinates?.[0];
  if (floor !== FLOOR || !ring) return null;
  // The western wall is the only one of its length.
  const walls = ring.slice(1).map((end, i): [LngLat, LngLat] => [ring[i], end]);
  const off = ([a, b]: [LngLat, LngLat]) => Math.abs(Math.hypot(...toMetres(a, b)) - WEST_WALL_M);
  const wall = walls.reduce((a, b) => (off(b) < off(a) ? b : a), walls[0]);
  if (!wall || off(wall) > REDRAWN_M) return null;
  const [south, north] = wall[0][1] < wall[1][1] ? wall : [wall[1], wall[0]];
  const [x, y] = toMetres(south, north);
  const length = Math.hypot(x, y);
  const perLng = METRES_PER_DEGREE * Math.cos((south[1] * Math.PI) / 180);
  return (east, up) => [
    south[0] + (east * y + up * x) / length / perLng,
    south[1] + (up * y - east * x) / length / METRES_PER_DEGREE,
  ];
}

const lengthOf = ([[x0, y0], [x1, y1]]: [Point, Point]) => Math.hypot(x1 - x0, y1 - y0);

/** Metres along the middle of a wall, and out from it to the right. */
function alongWall(place: Place, line: [Point, Point]): Place {
  const [[x0, y0], [x1, y1]] = line;
  const length = lengthOf(line);
  const [cos, sin] = [(x1 - x0) / length, (y1 - y0) / length];
  return (along, out) => place(x0 + along * cos + out * sin, y0 + along * sin - out * cos);
}

/** The door, the glass beside it and the window, to take out of the walls from the editor. */
export function libraryOpenings(floor: number | null, rooms: MapRoom[]): Cutter[] {
  const place = libraryPlace(floor, rooms);
  if (!place) return [];
  const wall = alongWall(place, HALLWAY_WALL);
  const across: Range = [-HALLWAY_WALL_M, HALLWAY_WALL_M];
  return [
    ...[DOOR, GLASS].map((along) => cutter(wall, along, across)),
    cutter(alongWall(place, WINDOW), [0, lengthOf(WINDOW)], across),
  ];
}

export function libraryShapes(floor: number | null, rooms: MapRoom[]): LibraryShape[] {
  const place = libraryPlace(floor, rooms);
  if (!place) return [];
  const shapes: LibraryShape[] = [];
  const add = (kind: LibraryKind, corners: Point[], base: number, height: number) => {
    const ring = corners.map(([east, north]) => place(east, north));
    shapes.push({
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] },
      properties: { kind, base, height },
    });
  };

  const area = (kind: LibraryKind, [x0, x1]: Range, [y0, y1]: Range, base: number, top: number) =>
    add(kind, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], base, top);
  area("libraryPlatform", PLATFORM.east, PLATFORM.north, 0, PLATFORM_TOP_M);
  area("libraryWall", SOLID.east, SOLID.north, 0, WALL_TOP_M);

  const under = TABLE_TOP_M - TABLE_THICKNESS_M;
  area("libraryTable", TABLE.east, TABLE.north, under, TABLE_TOP_M);
  for (const y of [TABLE.north[0] + 0.4, TABLE.north[1] - 0.4]) {
    const [x0, x1] = [TABLE.east[0] + 0.15, TABLE.east[1] - 0.15];
    area("libraryTableLeg", [x0, x1], [y - TABLE_LEG_M / 2, y + TABLE_LEG_M / 2], 0, under);
  }

  const hallway = alongWall(place, HALLWAY_WALL);
  const inWall = (
    kind: LibraryKind,
    [x0, x1]: Range,
    thickness: number,
    base: number,
    top: number,
    wall = hallway,
  ) => {
    const half = thickness / 2;
    const ring = [wall(x0, -half), wall(x1, -half), wall(x1, half), wall(x0, half)];
    shapes.push({
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] },
      properties: { kind, base, height: top },
    });
  };
  inWall("libraryDoor", DOOR, DOOR_M, 0, DOOR_TOP_M);
  inWall("libraryDoorHandle", HANDLE, DOOR_M + 0.1, 0.44, 0.48);
  inWall("libraryWall", DOOR, HALLWAY_WALL_M, DOOR_TOP_M, WALL_TOP_M);
  const pane = (GLASS[1] - GLASS[0] + PANE_GAP_M) / PANES;
  for (let i = 0; i < PANES; i++) {
    const start = GLASS[0] + i * pane;
    inWall("pane", [start, start + pane - PANE_GAP_M], PANE_M, 0, WALL_TOP_M);
  }
  shapes.push(...redLockers((along, out) => hallway(along, LOCKERS_OUT_M + out), ...LOCKERS));

  const outer = alongWall(place, WINDOW);
  const width = lengthOf(WINDOW);
  const post: Range = [(width - WINDOW_POST_M) / 2, (width + WINDOW_POST_M) / 2];
  inWall("windowSill", [0, width], WINDOW_SILL_M, 0, WINDOW_SILL_TOP_M, outer);
  inWall("windowPost", post, WINDOW_SILL_M, WINDOW_SILL_TOP_M, WALL_TOP_M, outer);
  inWall("pane", [0, post[0]], PANE_M, WINDOW_SILL_TOP_M, WALL_TOP_M, outer);
  inWall("pane", [post[1], width], PANE_M, WINDOW_SILL_TOP_M, WALL_TOP_M, outer);

  let book = 0;
  for (const { from, along, faces, sections, size } of BANKS) {
    const at = (x: number, out: number): Point => [
      from[0] + along[0] * x + faces[0] * out,
      from[1] + along[1] * x + faces[1] * out,
    ];
    const block = (kind: LibraryKind, [x0, x1]: Range, [y0, y1]: Range, base: number, top: number) =>
      add(kind, [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)], base, top);
    const length = sections * SECTION_M;
    const row = (size.top - BOARD_M) / size.rows;
    block("shelfInside", [0, length], [0, BACK_M], 0, size.top - BOARD_M);
    for (let i = 0; i < size.rows; i++) {
      block("shelfInside", [0, length], [BACK_M, SHELF_DEPTH_M - 0.01], i * row, i * row + BOARD_M);
    }
    block("shelfFrame", [0, length], [0, SHELF_DEPTH_M], size.top - BOARD_M, size.top);
    for (let i = 0; i <= sections; i++) {
      const start = (i * (length - UPRIGHT_M)) / sections;
      block("shelfFrame", [start, start + UPRIGHT_M], [0, SHELF_DEPTH_M], 0, size.top - BOARD_M);
      if (i === sections) continue;
      const run = ((length - UPRIGHT_M) / sections - UPRIGHT_M) / BOOK_RUNS;
      for (let shelf = 0; shelf < size.rows; shelf++) {
        for (let j = 0; j < BOOK_RUNS; j++) {
          const x = start + UPRIGHT_M + j * run;
          const base = shelf * row + BOARD_M;
          // Not all as tall, and never in the same order from one shelf to the next.
          const tall = (row - BOARD_M) * (0.62 + 0.12 * ((book * 5) % 3));
          block(BOOKS[(book * 3 + shelf) % BOOKS.length], [x, x + run], [BACK_M, BOOKS_OUT_M], base, base + tall);
          book++;
        }
      }
    }
  }

  for (const { middle, radius, base, pieces } of SOFAS) {
    for (const [from, to] of pieces) {
      const curved = (inner: number, low: number, top: number) => {
        const steps = Math.ceil((to - from) / DEGREES_PER_PIECE);
        const arc = (out: number) =>
          Array.from({ length: steps + 1 }, (_, i): Point => {
            const angle = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
            return [middle[0] + Math.cos(angle) * out, middle[1] + Math.sin(angle) * out];
          });
        add("librarySofa", [...arc(inner), ...arc(radius).reverse()], base + low, base + top);
      };
      curved(radius - SOFA_DEPTH_M, 0, SEAT_TOP_M);
      curved(radius - SOFA_BACK_M, SEAT_TOP_M, BACK_TOP_M);
    }
  }
  return shapes;
}
