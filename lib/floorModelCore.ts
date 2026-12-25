/**
 * A whole floor of the school as one 3D model: what the map draws flat on the
 * ground and stands up from it, in the same colours. The map cannot lift a
 * flat layer or a wall off the ground, but it can move a model, and does so by
 * itself. This is what floats in and out when you change floor.
 */

import { bikeStands, bikeStoreBars } from "./bikeStoreCore";
import {
  bikeStoreColours,
  cornerColours,
  entranceColours,
  libraryColours,
  colourOfRoom,
  courtColours,
  type FloorPalette,
  frontColours,
  furnitureColours,
  groundPieces,
  piazzaColours,
  spiralColours,
  stairsDownColours,
  studioColours,
  theatreColours,
} from "./floorColourCore";
import { floorFurniture } from "./floorFurnitureCore";
import { isRaised, WELL_UP_M } from "./floorMoveCore";
import type { ColouredFace, Vec3 } from "./glbCore";
import { lightParts, lightShapes } from "./lightMapCore";
import { isMainStairs, liftHallParts, stairwell } from "./liftHallCore";
import { mixedColour } from "./mapRoomStyleCore";
import { clippedPolygon, type LngLat, ringCentre } from "./mapShapeCore";
import {
  isPiazza,
  isPiazzaRailing,
  isWoodenStairs,
  type PiazzaModel,
  STAIR_STEPS,
  STOREY_M,
  toMetres,
} from "./piazzaCore";
import { drawnWalls, frontShapes } from "./roomFrontCore";
import { type SpiralStairs, spiralStairs } from "./spiralStairsCore";
import { courtFaces, courtShapes, type SportsHall, sportsHall } from "./sportsHallCore";
import { type StairsDown, stairsDown } from "./stairsDownCore";
import { studioShapes } from "./studioCore";
import { cornerShapes } from "./temenurkkaCore";
import { type Entrance, entrance } from "./entranceCore";
import { libraryShapes } from "./libraryCore";
import { theatreShapes } from "./theatreCore";
import { without } from "./wallCutCore";
import type { WellFace } from "./wellCore";

/** The parts of a room and of a wall or staircase in the database that matter here. */
type FloorRoom = {
  id?: unknown;
  floor?: number | null;
  title?: unknown;
  room_number?: unknown;
  color?: unknown;
  geometry?: unknown;
};
type FloorFeature = { id?: unknown; floor?: number | null; type?: unknown; geometry?: unknown };

export type FloorModel = { anchor: LngLat; faces: ColouredFace[] };

/**
 * Wall and furniture heights in metres: knee-high, not real. At their true
 * height the walls hide the rooms behind them and cover the room numbers.
 */
export const WALL_HEIGHT_M = 1.2;
export const FURNITURE_HEIGHT_M = 0.5;
/** How far the slab shows outside the walls, and how thick it looks. */
const SLAB_EDGE_M = 0.65;
const SLAB_THICKNESS_M = 0.5;
/** From one flat layer to the next: enough that they do not flicker through each other. */
const LAYER_M = 0.03;
/** A table top or a seat, whose edges are too thin to see while it moves. */
const THIN_M = 0.06;
const GLASS_OPACITY = 0.55;
/** How much darker the hall's floor is than the one you see it from. */
const BELOW_DARKNESS = 0.42;
/** The edge of the balcony, seen across the opening. */
const FASCIA_M = 0.65;
const FASCIA_DARKNESS = 0.12;

/**
 * How much smaller a hole is cut. The edge of Piazza's pit lies on the edge of
 * its deck, and a hole that touches the outside may be cut out or filled in,
 * by nothing but the rounding of its corners.
 */
const HOLE_INSET_M = 0.001;

const cross = (a: LngLat, b: LngLat, c: LngLat) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const samePoint = (a: LngLat, b: LngLat) =>
  Math.abs(a[0] - b[0]) < 1e-4 && Math.abs(a[1] - b[1]) < 1e-4;

/** The corner before the one at `i`, all the way round. */
const previous = (ring: LngLat[], i: number) => ring[(i + ring.length - 1) % ring.length];
const next = (ring: LngLat[], i: number) => ring[(i + 1) % ring.length];

function area(ring: LngLat[]): number {
  return (
    ring.reduce((sum, [x, y], i) => {
      const [nextX, nextY] = next(ring, i);
      return sum + x * nextY - nextX * y;
    }, 0) / 2
  );
}

/** The ring's corners once each, anticlockwise, or clockwise for a hole. */
function tidied(ring: LngLat[], isHole: boolean): LngLat[] {
  const corners = ring.filter((point, i) => !samePoint(point, next(ring, i)));
  return area(corners) > 0 === isHole ? corners.reverse() : corners;
}

/**
 * Whether an edge runs back along another one. A wall with a bay in it is left
 * like that where something was cut out of it across the bay, and the two
 * sides, one on the other, flickered. Two of the same length are a strip with
 * nothing between them, and neither is there.
 */
function runsBack(ring: LngLat[], i: number): boolean {
  const [from, to] = [ring[i], next(ring, i)];
  const [x, y] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(x, y);
  return ring.some((start, j) => {
    const end = next(ring, j);
    const [u, v] = [end[0] - start[0], end[1] - start[1]];
    const other = Math.hypot(u, v);
    if (j === i || other < length - 0.002 || x * u + y * v > -0.999 * length * other) return false;
    return [from, to].every((point) => {
      const [east, north] = [point[0] - start[0], point[1] - start[1]];
      const along = (east * u + north * v) / other;
      const beside = Math.abs(east * v - north * u) / other;
      return beside < 0.002 && along > -0.002 && along < other + 0.002;
    });
  });
}

/** Whether two edges cross, not counting ends that touch. */
function crosses(a: LngLat, b: LngLat, c: LngLat, d: LngLat): boolean {
  if (samePoint(a, c) || samePoint(a, d) || samePoint(b, c) || samePoint(b, d)) return false;
  return cross(a, b, c) > 0 !== cross(a, b, d) > 0 && cross(c, d, a) > 0 !== cross(c, d, b) > 0;
}

/** One ring that goes in to the hole and back out along the shortest way that is clear. */
function joined(outer: LngLat[], hole: LngLat[]): LngLat[] {
  let best: { i: number; j: number; length: number } | null = null;
  const rings = [outer, hole];
  for (let i = 0; i < outer.length; i++) {
    for (let j = 0; j < hole.length; j++) {
      const length = Math.hypot(outer[i][0] - hole[j][0], outer[i][1] - hole[j][1]);
      if (best && length >= best.length) continue;
      const blocked = rings.some((ring) =>
        ring.some((point, k) => crosses(outer[i], hole[j], point, next(ring, k))),
      );
      if (!blocked) best = { i, j, length };
    }
  }
  if (!best) return outer;
  const { i, j } = best;
  return [
    ...outer.slice(0, i + 1),
    ...hole.slice(j),
    ...hole.slice(0, j + 1),
    ...outer.slice(i),
  ];
}

/**
 * Cuts a shape up into pieces with no corner pointing inwards, as a model's
 * surfaces have to be. The first ring is the outside and the rest are holes.
 */
export function convexPieces(rings: LngLat[][]): LngLat[][] {
  const [outside, ...holes] = rings.map((ring, i) =>
    i > 0 ? tidied(widened(ring, -HOLE_INSET_M), true) : tidied(ring, false),
  );
  if (!outside || outside.length < 3) return [];
  let ring = holes.reduce((shape, hole) => (hole.length < 3 ? shape : joined(shape, hole)), outside);
  if (ring.every((point, i) => cross(previous(ring, i), point, next(ring, i)) >= 0)) {
    return [ring];
  }
  const pieces: LngLat[][] = [];
  // Cuts off one corner at a time that has nothing else inside it.
  while (ring.length > 3) {
    const at = ring.findIndex((point, i) => {
      const [before, after] = [previous(ring, i), next(ring, i)];
      if (cross(before, point, after) <= 0) return false;
      return !ring.some(
        (other) =>
          !samePoint(other, before) &&
          !samePoint(other, point) &&
          !samePoint(other, after) &&
          cross(before, point, other) >= 0 &&
          cross(point, after, other) >= 0 &&
          cross(after, before, other) >= 0,
      );
    });
    // Only corners in a straight line are left, or a shape that crosses itself.
    const cut = at < 0 ? 0 : at;
    if (at >= 0) pieces.push([previous(ring, cut), ring[cut], next(ring, cut)]);
    ring = ring.filter((_, i) => i !== cut);
  }
  return Math.abs(area(ring)) > 1e-6 ? [...pieces, ring] : pieces;
}

/** The same shape with every side moved out by `metres`. */
export function widened(ring: LngLat[], metres: number): LngLat[] {
  const corners = tidied(ring, false);
  return corners.map((point, i) => {
    const [before, after] = [previous(corners, i), next(corners, i)];
    const out = ([x1, y1]: LngLat, [x2, y2]: LngLat): LngLat => {
      const length = Math.hypot(x2 - x1, y2 - y1);
      return [(y2 - y1) / length, (x1 - x2) / length];
    };
    const [a, b] = [out(before, point), out(point, after)];
    // Along the line that halves the corner, further the sharper it is.
    const share = metres / Math.max(1 + a[0] * b[0] + a[1] * b[1], 0.5);
    return [point[0] + (a[0] + b[0]) * share, point[1] + (a[1] + b[1]) * share];
  });
}

/**
 * A colour as the map lights it on a wall: the engine's own sum for the light
 * that `map.tsx` sets, which stands in the south, fifty degrees from straight
 * above. A model has no light of its own here, so it is mixed into the colour.
 */
const LIGHT_INTENSITY = 0.2;
const LIGHT: Vec3 = [0, -1.5 * Math.sin((50 * Math.PI) / 180), 1.5 * Math.cos((50 * Math.PI) / 180)];
const AMBIENT = 0.03;

export function lit(colour: string, facing: Vec3): string {
  const channels = [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16) / 255);
  const brightness = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  const towards = facing.reduce((sum, value, i) => sum + value * LIGHT[i], 0);
  const least = 1 - LIGHT_INTENSITY;
  const most = Math.max(1 - brightness + LIGHT_INTENSITY, 1);
  const light = least + (most - least) * Math.min(Math.max(towards, 0), 1);
  const hex = (value: number) =>
    Math.round(Math.min(Math.max(value, 0), 1) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${channels.map((channel) => hex((channel + AMBIENT) * light)).join("")}`;
}

/** The outlines in a room or wall from the database, each with its holes. */
export function polygonsOf(geometry: unknown): LngLat[][][] {
  const { type, coordinates } = (geometry ?? {}) as { type?: string; coordinates?: unknown };
  if (!Array.isArray(coordinates)) return [];
  if (type === "Polygon") return [coordinates as LngLat[][]];
  return type === "MultiPolygon" ? (coordinates as LngLat[][][]) : [];
}

/** Whether a staircase in the database is the one at this place. */
export function isAt(geometry: unknown, place: LngLat): boolean {
  const centre = ringCentre(polygonsOf(geometry)[0]?.[0]);
  return centre !== null && Math.hypot(...toMetres(centre, place)) < 1;
}

/** Collects the surfaces of a floor, measured in metres from `anchor`, or of the part inside `area`. */
function surfaces(anchor: LngLat, area?: LngLat[]) {
  const faces: ColouredFace[] = [];
  const metres = (rings: LngLat[][]) => rings.map((ring) => ring.map((p) => toMetres(anchor, p)));
  const [edges] = metres(area ? [area] : []);
  /**
   * A shape, or what is left of it in pieces. Cut whole, a wall that leaves
   * the area and comes back would stay joined along the area's edge.
   */
  const shapes = (rings: LngLat[][]) =>
    edges
      ? convexPieces(metres(rings)).flatMap((piece) => {
          const part = clippedPolygon([piece], edges);
          return part ? [part] : [];
        })
      : [metres(rings)];
  const flat = (rings: LngLat[][], up: number, colour: string, opacity?: number) => {
    for (const piece of convexPieces(rings)) {
      faces.push({
        corners: piece.map(([x, y]) => [x, y, up]),
        colours: piece.map(() => colour),
        opacity,
      });
    }
  };
  const sides = (
    rings: LngLat[][],
    base: number,
    top: number,
    colourFacing: (facing: Vec3) => string,
    opacity?: number,
  ) => {
    rings.forEach((ring, r) => {
      const corners = tidied(ring, r > 0);
      corners.forEach((from, i) => {
        if (runsBack(corners, i)) return;
        const to = next(corners, i);
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const facing: Vec3 = [(to[1] - from[1]) / length, (from[0] - to[0]) / length, 0];
        faces.push({
          corners: [[...from, base], [...to, base], [...to, top], [...from, top]],
          colours: Array(4).fill(colourFacing(facing)),
          opacity,
        });
      });
    });
  };
  return {
    faces,
    /** A colour on the ground, which the light does not change. */
    paint: (rings: LngLat[][], up: number, colour: string, opacity?: number) =>
      shapes(rings).forEach((shape) => flat(shape, up, colour, opacity)),
    /** Something solid, or glass. Its underside never shows. */
    stand: (
      rings: LngLat[][],
      base: number,
      top: number,
      colour: string,
      { opacity, isSmall = false }: { opacity?: number; isSmall?: boolean } = {},
    ) => {
      for (const shape of shapes(rings)) {
        flat(shape, top, lit(colour, [0, 0, 1]), opacity);
        if (top - base <= THIN_M && !isSmall) continue;
        sides(shape, base, top, (facing) => lit(colour, facing), opacity);
      }
    },
    /** What the building stands on: a little wider than the building, with its side showing. */
    slab: (rings: LngLat[][], thickness: number, colour: string, side: string) => {
      const [outside, ...holes] = metres(rings);
      const wide = widened(outside, SLAB_EDGE_M);
      flat([wide, ...holes], 0, colour);
      sides([wide], -thickness, 0, () => side);
    },
    /** The edge of the floor round a hole in it. */
    edge: (hole: LngLat[], base: number, top: number, colour: string) =>
      sides(metres([hole]), base, top, (facing) => lit(colour, facing)),
  };
}

/** A model is drawn while the map tile at this zoom that holds its point is on the screen. */
export const PLACE_ZOOM = 14;
/** The steps a point is rounded to in such a tile. */
const PLACE_STEPS = 2 ** PLACE_ZOOM * 8192;

/**
 * The nearest place the map can put a model's point in without moving it. The
 * edge of the tiles from zoom 15 on runs through the school, between Otasali
 * and Piazza, so a floor with its point in one of those would vanish while you
 * look at its other end. In one large enough for the school, a point is 15 cm
 * out unless it is on the tile's own grid.
 */
function placeOf([lng, lat]: LngLat): LngLat {
  const sine = Math.sin((lat * Math.PI) / 180);
  const north = Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI);
  const x = Math.round((lng / 360 + 0.5) * PLACE_STEPS) / PLACE_STEPS;
  const y = 0.5 - Math.round((0.5 - north) * PLACE_STEPS) / PLACE_STEPS;
  return [(x - 0.5) * 360, (Math.atan(Math.sinh(2 * Math.PI * y)) * 180) / Math.PI];
}

/**
 * The floor as the map draws it, or `null` when its outline is not known.
 * Floor 2 has only its own parts, and the darkness under it. What shows
 * through the opening is floor 1 with an `area`: only the hall, but in the same
 * place as the rest of floor 1. The hall was part of floor 2 at first, sunk
 * into the ground, and jumped along the screen when you changed floor. `isLight`
 * leaves out what the lighter map does not have.
 */
export function floorModel(
  floor: number,
  rooms: FloorRoom[],
  features: FloorFeature[],
  piazza: PiazzaModel | undefined,
  palette: FloorPalette,
  { area, isLight = false }: { area?: LngLat[]; isLight?: boolean } = {},
): FloorModel | null {
  const below = area ? null : sportsHall(rooms, features);
  const hall = below?.floor === floor ? below : null;
  const stairs = area ? null : stairsDown(floor, rooms, features);
  const holes = [piazza?.hole, hall?.hole, stairs?.hole].filter((hole) => hole !== undefined);
  const ground = groundPieces(palette, floor, holes);
  if (!ground) return null;
  const anchor = placeOf(piazza?.anchor ?? ground[0].rings[0][0]);
  const { faces, paint, stand, slab, edge } = surfaces(anchor, area);
  /** The staircase that comes down here from the floor above. */
  const rising = area ? null : stairsDown(floor + 1, rooms, features);

  const [whole, ...patches] = ground;
  // Down to the ground, as there is nothing else to stand on past floor 1's walls.
  const thickness = isRaised(floor) ? STOREY_M : SLAB_THICKNESS_M;
  if (area) paint(whole.rings, 0, whole.colour);
  else slab(whole.rings, thickness, whole.colour, palette.plinth);
  for (const { rings, colour } of patches) paint(rings, LAYER_M, colour);

  for (const room of rooms) {
    if (room.floor !== floor || (piazza && isPiazza(room.title))) continue;
    const colour = colourOfRoom(palette, floor, room);
    const polygons = polygonsOf(room.geometry);
    // The men's WC reaches 5 cm in over the hall, and showed there as a light line.
    for (const rings of hall ? without(polygons, hall.opening) : polygons) {
      paint(rings, LAYER_M * 2, colour);
    }
  }

  const lines = courtFaces(courtShapes(floor, rooms), anchor, LAYER_M * 2);
  faces.push(...wellFaces(lines, courtColours(palette)));

  const spiral = spiralStairs(floor, rooms, features);
  const hallway = entrance(floor, rooms);
  const wallsOf = drawnWalls(floor, rooms, hall?.opening, isLight);
  for (const { id, type, geometry, floor: at } of features) {
    if (at !== floor) continue;
    // Drawn as part of Piazza or of the lift hall instead, or winding up.
    if (isMainStairs(id)) continue;
    if (piazza && (isWoodenStairs(id) || (piazza.fromAbove && isPiazzaRailing(id)))) continue;
    if (spiral?.featureId === id || stairs?.featureId === id) continue;
    if (rising && type === "stairs" && isAt(geometry, rising.centre)) continue;
    for (const rings of polygonsOf(geometry)) {
      if (type === "stairs") paint(rings, LAYER_M * 3, palette.stairs);
      if (type === "wall") {
        for (const wall of wallsOf(rings)) {
          const colour = wall.black ? palette.theatreDark : palette.wall;
          stand(wall.rings, 0, WALL_HEIGHT_M, colour);
        }
      }
      if (type === "furniture") stand(rings, 0, FURNITURE_HEIGHT_M, palette.furniture);
    }
  }

  const colours = {
    ...theatreColours(palette),
    ...frontColours(palette),
    ...spiralColours(palette),
    ...stairsDownColours(palette),
    ...studioColours(palette),
    ...cornerColours(palette),
    ...entranceColours(palette),
    ...libraryColours(palette),
    ...bikeStoreColours(palette),
  };
  const shapes = [
    ...theatreShapes(floor, rooms, undefined, isLight),
    ...frontShapes(floor, rooms),
    ...(spiral?.shapes ?? []),
    ...(stairs?.shapes ?? []),
    ...studioShapes(floor, rooms, stairs?.hole),
    ...cornerShapes(floor, rooms),
    ...(hallway?.shapes ?? []),
    ...libraryShapes(floor, rooms),
    ...bikeStoreBars(floor, rooms),
  ];
  for (const { geometry, properties } of isLight ? lightShapes(shapes) : shapes) {
    const { kind, base, height } = properties;
    // Here the floor's colours lie a little above each other, and this one goes over them.
    const up = kind === "floor" || kind === "doormat" || kind === "swingMat" ? LAYER_M * 3 : 0;
    stand(geometry.coordinates, base + up, height + up, colours[kind], {
      opacity: kind === "pane" ? GLASS_OPACITY : undefined,
      // A lever and the lines of a letter are thin edges and nothing else.
      isSmall: kind === "doorHandle" || kind === "libraryDoorHandle" || kind === "doorName",
    });
  }

  const furniture = furnitureColours(palette, floor);
  const parts = [...floorFurniture(floor), ...liftHallParts(floor)];
  for (const { kind, ring, base, top, dark } of isLight ? lightParts(parts) : parts) {
    // Over the room's own colour, which a sheet on the ground would lie under.
    if (kind === "shadow") paint([ring], LAYER_M * 3, furniture.shadow);
    else stand([ring], base, top, mixedColour(furniture[kind], "#000000", dark ?? 0));
  }
  const well = stairwell(floor);
  if (well) edge(well, -STOREY_M, 0, mixedColour(palette.wall, "#000000", FASCIA_DARKNESS));

  if (piazza) {
    const colours = piazzaColours(palette, floor);
    const deckUp = LAYER_M * 3;
    for (const { geometry, properties } of piazza.flat) {
      for (const rings of polygonsOf(geometry)) paint(rings, deckUp, colours[properties.kind]);
    }
    for (const { geometry, properties } of isLight ? lightShapes(piazza.raised) : piazza.raised) {
      const { kind, base, height } = properties;
      // The lines between the lockers are too fine: they break up into dots.
      if (kind === "lockerEdge") continue;
      const opacity = kind === "railing" ? GLASS_OPACITY : undefined;
      for (const rings of polygonsOf(geometry)) stand(rings, base, height, colours[kind], { opacity });
    }
    if (piazza.fromAbove) {
      // Darkest at the bottom and gone at the top: one thin sheet between each
      // step of the staircases and the next, so that every step is a little
      // lighter than the last. A single sheet left a hard line where they came
      // through it. The lowest goes first, or those over it would hide it.
      const each = 1 - (1 - BELOW_DARKNESS) ** (1 / STAIR_STEPS);
      for (let step = 0; step < STAIR_STEPS; step++) {
        const up = ((step + 0.5) / STAIR_STEPS - 1) * STOREY_M;
        paint([piazza.under ?? piazza.hole], up, "#000000", each);
      }
      edge(piazza.hole, -FASCIA_M, 0, mixedColour(colours.column, "#000000", FASCIA_DARKNESS));
    } else {
      // The pit was measured from its own point, and this model may stand some centimetres off that.
      const [east, north] = toMetres(anchor, piazza.anchor);
      for (const face of sunkenFaces(piazza, palette)) {
        const corners = face.corners.map(([x, y, up]): Vec3 => [x + east, y + north, up]);
        faces.push({ ...face, corners });
      }
      // The pit starts at the ground and the deck lies over it. You saw out
      // through the gap between them, as a bright line along the pit.
      edge(piazza.hole, 0, deckUp, colours.wood);
    }
  }
  if (rising) faces.push(...wellFaces(rising.risingFrom(anchor), stairsDownColours(palette)));
  if (spiral) {
    const { geometry, properties } = spiral.floorShape;
    const own = rooms.find((room) => room.id === spiral.roomId);
    const colour = own ? colourOfRoom(palette, floor, own) : palette.classroom;
    stand(geometry.coordinates, properties.base, properties.height, colour);
  }
  faces.push(...railFaces({ stairs, spiral, hallway }, palette, anchor));
  faces.push(...wellFaces(bikeStands(floor, rooms, anchor, isLight), bikeStoreColours(palette)));
  return { anchor, faces };
}

/** In colour, darker further down, and lit unless they lie flat like the floor on the map does. */
function wellFaces<Kind extends string>(
  faces: WellFace<Kind>[],
  colours: Record<Kind, string>,
): ColouredFace[] {
  return faces.map(({ kind, corners, dark, facing, opacity }) => {
    const colour = facing[2] === 1 ? colours[kind] : lit(colours[kind], facing);
    return {
      corners,
      colours: dark.map((amount) => mixedColour(colour, "#000000", amount)),
      opacity,
    };
  });
}

function hallFaces(
  hall: SportsHall,
  palette: FloorPalette,
  anchor: LngLat,
  faces = hall.facesFrom(anchor),
): ColouredFace[] {
  return wellFaces(faces, {
    floor: palette.sportsFloor,
    // They go on from those that stand round the opening.
    wall: palette.wall,
    ...courtColours(palette),
  });
}

function stairsFaces(stairs: StairsDown, palette: FloorPalette, anchor: LngLat): ColouredFace[] {
  return wellFaces(stairs.facesFrom(anchor), stairsDownColours(palette));
}

type Railed = {
  stairs: StairsDown | null;
  spiral: SpiralStairs | null;
  hallway: Entrance | null;
};

function railFaces(
  { stairs, spiral, hallway }: Railed,
  palette: FloorPalette,
  anchor: LngLat,
): ColouredFace[] {
  return [
    ...wellFaces(stairs?.railsFrom(anchor) ?? [], stairsDownColours(palette)),
    ...wellFaces(spiral?.facesFrom(anchor) ?? [], spiralColours(palette)),
    ...wellFaces(hallway?.facesFrom(anchor) ?? [], entranceColours(palette)),
  ];
}

/**
 * The railings of both staircases on floor 1, the legs of the tall tables and
 * what the swings hang from, for while the map draws that floor flat. They
 * slope, which an extrusion cannot.
 */
export function railModel(railed: Railed, palette: FloorPalette): FloorModel {
  const anchor = placeOf(railed.stairs?.hole[0] ?? railed.spiral?.beside ?? railed.hallway?.corner ?? [0, 0]);
  return { anchor, faces: railFaces(railed, palette, anchor) };
}

/**
 * What you see of floor 0 from floor 1. It is no part of floor 1's own model, which
 * lifts away when you go down, while this has to stay with floor 0. It stands a
 * little higher than floor 0 (`WELL_UP_M`) and is cut off by as much at the top: its
 * walls reached up between those of floor 1, and the two flickered.
 */
export function wellsModel(
  rooms: FloorRoom[],
  features: FloorFeature[],
  palette: FloorPalette,
): FloorModel | null {
  const hall = sportsHall(rooms, features);
  const stairs = stairsDown(1, rooms, features);
  const beside = hall?.hole[0] ?? stairs?.hole[0];
  if (!beside) return null;
  const anchor = placeOf(beside);
  const faces = [
    ...(hall ? hallFaces(hall, palette, anchor) : []),
    ...(hall ? hallFaces(hall, palette, anchor, hall.coversFrom(anchor)) : []),
    ...(stairs ? stairsFaces(stairs, palette, anchor) : []),
  ];
  const cut = ([x, y, up]: Vec3): Vec3 => [x, y, Math.min(up, -WELL_UP_M)];
  return { anchor, faces: faces.map((face) => ({ ...face, corners: face.corners.map(cut) })) };
}

/** The sports hall by itself, for the floor above it while the map draws that one flat. */
export function sportsHallModel(hall: SportsHall, palette: FloorPalette): FloorModel {
  const anchor = placeOf(hall.hole[0]);
  return { anchor, faces: hallFaces(hall, palette, anchor) };
}

/** The staircase down by the studio by itself, for the same reason. */
export function stairsDownModel(stairs: StairsDown, palette: FloorPalette): FloorModel {
  const anchor = placeOf(stairs.hole[0]);
  return { anchor, faces: stairsFaces(stairs, palette, anchor) };
}

/** What shows below the floor, through the hole in it: Piazza's pit, or the hall under the balcony. */
export function sunkenFaces(piazza: PiazzaModel, palette: FloorPalette): ColouredFace[] {
  const colours = piazzaColours(palette, piazza.fromAbove ? 2 : 1);
  return piazza.sunken.map(({ kind, corners, dark, low }) => {
    const colour = mixedColour(colours[kind], palette.woodDeep, low);
    return { corners, colours: dark.map((amount) => mixedColour(colour, "#000000", amount)) };
  });
}
