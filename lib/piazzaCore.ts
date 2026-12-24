/**
 * Piazza as it is built: a wooden floor with a stepped pit in it, a wooden
 * staircase on either side, and on floor 2 an opening with a balcony round
 * it. The map editor saves only plain outlines for these, so the rest is
 * worked out here from those outlines, and follows them if they are moved.
 *
 * What stands on the floor is extruded by the map. What lies below it, the pit
 * on floor 1 and the whole hall seen from floor 2, is a 3D model instead
 * (`glbCore`), as the map cannot extrude downwards. The model is drawn before
 * the floor and shows through a hole cut in it.
 *
 * The measures were read off photographs of the hall by their perspective,
 * scaled to the outlines on the map. Good to a few tens of centimetres.
 */

import type { Vec3 } from "./glbCore";
import type { LngLat } from "./mapShapeCore";
import {
  cornerTables,
  datanurkkaLockers,
  hallTables,
  lockerGroup,
  roundTables,
  sofas,
  type FurnitureKind,
  type FurniturePart,
} from "./piazzaFurnitureCore";

/**
 * The editor's records for the staircases and for the railings round the
 * opening. By id, as nothing saved with them says what they are. One drawn
 * again gets a new id, and is an ordinary staircase or wall until it is added
 * here.
 */
const WOODEN_STAIRS = new Set([
  "0af01843-2ac0-4701-a3fc-65e9db71c393",
  "bf0fb6fc-1ec1-40ce-b473-faaa269e15b4",
  "84ddd398-12e6-4c4d-9e39-8be4ffc88e5f",
  "40e170bc-057e-439e-958e-62b97b04af63",
]);
const RAILINGS = new Set([
  "37e43d39-e2c8-4d9d-8479-db97eba55b4b",
  "7d485ab2-eb1c-4b2b-be5c-80f58b77f769",
  "acfaf54e-93c9-48ef-91b5-7793413ecf9a",
]);

/** The wooden floor north of the pit, and the strips west and east of it. */
const DECK_NORTH_M = 5.3;
const DECK_SIDE_M = 1;
/** How far each step of the pit reaches in, how many drops there are, and how deep one is. */
const PIT_TREAD_M = 0.85;
const PIT_DROPS = 4;
const PIT_DROP_M = 0.24;
/** The dark gap at the foot of each step, as a share of its height. */
const PIT_GAP_SHARE = 0.3;
/** The front edge of a step, a shade darker: looking over it, its side is hidden. */
const PIT_LIP_M = 0.09;
const PIT_LIP_DARKNESS = 0.32;
/**
 * The building's grid, which its pillars stand on and the walls of its rooms
 * follow: a line every so many metres, four bays along the opening and three
 * across it. Measured from the railing's north-east corner in the editor.
 */
const BAY_M = 7.15;
const BAYS_EAST = 4;
const BAYS_SOUTH = 3;
const GRID_EAST_OF_RAIL_M = 0.36;
const GRID_NORTH_OF_RAIL_M = 0.47;
/** The round columns stand on the deck's edges: at its north corners, and a bay to the south. */
const COLUMN_RADIUS_M = 0.3;
/** The square pillars that carry the balcony and go on up through floor 2. */
const PILLAR_SIZE_M = 0.6;
/** Between a pillar and the glass: just room for the wooden rail. */
const PILLAR_BEHIND_GLASS_M = 0.05;
/** A crossing of the grid, counted in bays east and south of the north-west one. */
type Bay = [east: number, south: number];
/**
 * Where they stand, counted in bays from the north-west corner. A pillar goes
 * through both floors, so there is one list for the two. The photographs show
 * those in the north and east; the west and south are by the grid.
 */
const PILLARS: Bay[] = [
  [0, 0], [1, 0], [2, 0], [3, 0], [4, 0],
  [0, 1], [4, 1],
  [0, 2], [4, 2],
  [0, 3], [1, 3], [2, 3], [3, 3], [4, 3],
];
/** On floor 1 a wall closes the gap beside the western staircase, and glass those behind Piazza. */
const STAIR_WALL: [Bay, Bay] = [[0, 1], [0, 2]];
const GLASS_BEHIND: [Bay, Bay][] = [[[1, 3], [2, 3]], [[2, 3], [3, 3]]];
/** The pillars with round tables behind them. */
const BACK_ROW: Bay[] = [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]];
/** The pillars with two sofas between them: the north-west corner's, and the next one south. */
const SOFA_GAP: [Bay, Bay] = [[0, 0], [0, 1]];
/**
 * The pillars of floor 2 with a group of lockers behind them, which way that
 * is, and how wide the hallway is there from the glass to the rooms.
 */
const LOCKER_PILLARS: { bay: Bay; out: [east: number, south: number]; hallwayM: number }[] = [
  { bay: [0, 1], out: [-1, 0], hallwayM: 5.1 },
  { bay: [1, 3], out: [0, 1], hallwayM: 4.5 },
  { bay: [2, 3], out: [0, 1], hallwayM: 4.5 },
  { bay: [3, 3], out: [0, 1], hallwayM: 4.5 },
];
/** How much of the hallway a pillar and its lockers block together. */
const LOCKERS_SHARE = 0.57;
/** On floor 1 these three stand inside rooms 1315 and 1318, where they are left out. */
const IN_ROOMS_ON_FLOOR_1 = new Set([PILLARS[4], PILLARS[6], PILLARS[8]]);
const PILLARS_1 = PILLARS.filter((bay) => !IN_ROOMS_ON_FLOOR_1.has(bay));
/** On floor 2 the editor's walls already have the two southern corners. */
const WALLED_ON_FLOOR_2 = new Set([PILLARS[9], PILLARS[13]]);
const PILLARS_2 = PILLARS.filter((bay) => !WALLED_ON_FLOOR_2.has(bay));

/**
 * From one floor to the next, on the map. Under half the real height, as the
 * walls are, so that a staircase does not hide the rooms behind it.
 */
export const STOREY_M = 1.8;
const COLUMN_HEIGHT_M = 1.8;
/** As tall as the walls from the editor (`WALL_HEIGHT_M` in the map screen), which it stands among. */
const STAIR_WALL_HEIGHT_M = 1.2;
const STAIR_WALL_THICKNESS_M = 0.3;
const RAILING_HEIGHT_M = 0.9;
const RAILING_THICKNESS_M = 0.12;
/**
 * A shadow is a sheet this thick on the floor, in the floor's own colour made
 * darker. It was a see-through layer at first, which the map drew on top of
 * the pillars, tables and staircases whenever its place among the layers was
 * lost. A solid sheet is hidden by whatever stands in front of it.
 */
const SHADOW_M = 0.02;
/** The wooden rail on the hallway's side of the glass, a little below its top. */
const HANDRAIL_THICKNESS_M = 0.04;
const HANDRAIL_BASE_M = 0.66;
const HANDRAIL_TOP_M = 0.82;
/**
 * A staircase hangs in the air from its foot up: the wood goes only this far
 * below each step, and its solid sides this far above.
 */
const STAIRS_BELOW_STEP_M = 0.25;
const STAIRS_ABOVE_STEP_M = 0.85;
/** The sides and the closed end at the top, as a share of the staircase's width. */
const SIDE_SHARE = 0.1;

/**
 * A staircase from its foot in the north to its top in the south, as shares
 * of its length: a flight, a landing, a flight, and a top landing you leave
 * sideways through the gap in the railing.
 */
const FIRST_FLIGHT_END = 0.29;
const LANDING_END = 0.48;
const SECOND_FLIGHT_END = 0.765;
/** Fewer than the real steps, which would be a blur at the opening zoom. */
const TREADS_PER_FLIGHT = 7;
/** From one floor to the next, with the landing and the top one. */
export const STAIR_STEPS = 2 * (TREADS_PER_FLIGHT + 1);
/** The dark front edge of a step, which is all that tells steps apart from straight above. */
const NOSING_SHARE = 0.016;

/** How far the hall goes on under the balcony, far enough to fill any view through the opening. */
const HALL_REACH_M = 6;
/** A staircase further than this from the railing is not the one it stands by. */
const RAILING_REACH_M = 1.5;

const METRES_PER_DEGREE = 111_320;

type Quad = { nw: LngLat; ne: LngLat; se: LngLat; sw: LngLat };
/** A staircase, and the side of it that you leave by at the top. */
type Stairs = { quad: Quad; exit: "west" | "east" };
type Shape<P> = {
  type: "Feature";
  geometry: { type: "Polygon"; coordinates: LngLat[][] };
  properties: P;
};

/** What lies flat on floor 1: Piazza's deck. */
export type FlatShape = Shape<{ kind: "wood" }>;

/** What stands up from the floor you are on, in metres on the map. */
export type RaisedShape = Shape<{
  kind: RaisedKind;
  base: number;
  height: number;
}>;

/** An upright piece of the hall. `base` and `top` are metres above floor 1. */
type BlockKind = "tread" | "nosing" | "side" | "column";
type RaisedKind =
  | BlockKind
  | "railing"
  | "handrail"
  | "wall"
  | FurnitureKind
  | "stairShadow"
  | "tableShadow"
  | "deckShadow";
type Block = { kind: BlockKind; ring: LngLat[]; base: number; top: number };

/**
 * A four-cornered surface of the model below the floor, in metres from its
 * `anchor`. `dark` is how much of its colour is lost at each corner, and `low`
 * how far a `wood` surface has gone from the deck's colour to that of the
 * pit's bottom: both 0 to 1.
 */
export type SunkenFace = {
  kind: "wood" | "woodSide" | "gap";
  corners: Vec3[];
  dark: number[];
  low: number;
};

export type PiazzaModel = {
  /** Floor 2, where the hall is seen from the balcony. */
  fromAbove: boolean;
  /** Cut out of the floor, so that the model under it shows. */
  hole: LngLat[];
  /** Piazza's own outline, which is not quite the room's in the editor. */
  deck: LngLat[];
  /** On floor 2: the part of floor 1 that you can see through the hole. */
  under?: LngLat[];
  anchor: LngLat;
  sunken: SunkenFace[];
  flat: FlatShape[];
  raised: RaisedShape[];
};

function isId(value: unknown, ids: Set<string>): boolean {
  return typeof value === "string" && ids.has(value.trim().toLowerCase());
}

export function isWoodenStairs(featureId: unknown): boolean {
  return isId(featureId, WOODEN_STAIRS);
}

/** A railing round the opening, which the editor saves as a wall. */
export function isPiazzaRailing(featureId: unknown): boolean {
  return isId(featureId, RAILINGS);
}

export function isPiazza(title: unknown): boolean {
  return typeof title === "string" && title.trim().toLowerCase() === "piazza";
}

function cornersOf(ring: unknown): LngLat[] {
  if (!Array.isArray(ring)) return [];
  const corners = ring.filter(
    (corner): corner is LngLat =>
      Array.isArray(corner) && Number.isFinite(corner[0]) && Number.isFinite(corner[1]),
  );
  const [first] = corners;
  const last = corners[corners.length - 1];
  // A closed ring repeats its first corner at the end.
  if (corners.length > 1 && first[0] === last[0] && first[1] === last[1]) corners.pop();
  return corners;
}

/**
 * The outline's corners by compass. The building is only turned some nine
 * degrees, so the two northernmost corners are always the north side.
 */
function toQuad(ring: unknown): Quad | null {
  const corners = cornersOf(ring);
  if (corners.length !== 4) return null;
  const byNorth = [...corners].sort((a, b) => b[1] - a[1]);
  const [nw, ne] = byNorth.slice(0, 2).sort((a, b) => a[0] - b[0]);
  const [sw, se] = byNorth.slice(2).sort((a, b) => a[0] - b[0]);
  return { nw, ne, se, sw };
}

/** Metres east and north of `origin`. */
export function toMetres(origin: LngLat, [lng, lat]: LngLat): LngLat {
  const perLng = METRES_PER_DEGREE * Math.cos((origin[1] * Math.PI) / 180);
  return [(lng - origin[0]) * perLng, (lat - origin[1]) * METRES_PER_DEGREE];
}

function sizeOf({ nw, ne, sw }: Quad): { width: number; length: number } {
  return { width: Math.hypot(...toMetres(nw, ne)), length: Math.hypot(...toMetres(nw, sw)) };
}

/** The point `east` of the way across the outline and `south` of the way down it. */
function pointIn({ nw, ne, se, sw }: Quad, east: number, south: number): LngLat {
  const along = (i: 0 | 1) =>
    (nw[i] * (1 - east) + ne[i] * east) * (1 - south) +
    (sw[i] * (1 - east) + se[i] * east) * south;
  return [along(0), along(1)];
}

/** How far across and down the outline a point is: `pointIn` the other way round. */
function shareOf({ nw, ne, sw }: Quad, point: LngLat): { east: number; south: number } {
  const p = toMetres(nw, point);
  const along = (corner: LngLat) => {
    const side = toMetres(nw, corner);
    return (p[0] * side[0] + p[1] * side[1]) / (side[0] ** 2 + side[1] ** 2);
  };
  return { east: along(ne), south: along(sw) };
}

/** A box in the outline, as a closed ring. */
function box(quad: Quad, west: number, north: number, east: number, south: number): LngLat[] {
  const start = pointIn(quad, west, north);
  return [
    start,
    pointIn(quad, east, north),
    pointIn(quad, east, south),
    pointIn(quad, west, south),
    start,
  ];
}

function shape<P>(properties: P, ...rings: LngLat[][]): Shape<P> {
  return { type: "Feature", geometry: { type: "Polygon", coordinates: rings }, properties };
}

function closed({ nw, ne, se, sw }: Quad): LngLat[] {
  return [nw, sw, se, ne, nw];
}

/** The same outline with every side moved out by `metres`. */
function grown(quad: Quad, metres: number): Quad {
  const { width, length } = sizeOf(quad);
  const east = metres / width;
  const south = metres / length;
  return {
    nw: pointIn(quad, -east, -south),
    ne: pointIn(quad, 1 + east, -south),
    se: pointIn(quad, 1 + east, 1 + south),
    sw: pointIn(quad, -east, 1 + south),
  };
}

/** The pit's rim, or null when the outline is not the hall that was measured. */
function pitQuad(quad: Quad): Quad | null {
  const { width, length } = sizeOf(quad);
  const innermost = PIT_LIP_M + PIT_DROPS * PIT_TREAD_M;
  if (width <= 2 * (DECK_SIDE_M + innermost) || length <= DECK_NORTH_M + innermost) return null;
  const west = DECK_SIDE_M / width;
  const north = DECK_NORTH_M / length;
  return {
    nw: pointIn(quad, west, north),
    ne: pointIn(quad, 1 - west, north),
    se: pointIn(quad, 1 - west, 1),
    sw: pointIn(quad, west, 1),
  };
}

type Dark = number | number[];

/** Collects the surfaces of a model, measured from its anchor. */
function sunkenFaces(anchor: LngLat) {
  const faces: SunkenFace[] = [];
  const at = (point: LngLat, up: number): Vec3 => [...toMetres(anchor, point), up];
  const face = (kind: SunkenFace["kind"], corners: Vec3[], dark: Dark, low = 0) => {
    faces.push({ kind, corners, dark: Array.isArray(dark) ? dark : corners.map(() => dark), low });
  };
  return {
    faces,
    floor(kind: SunkenFace["kind"], { nw, ne, se, sw }: Quad, up: number, dark: Dark, low = 0) {
      face(kind, [nw, ne, se, sw].map((corner) => at(corner, up)), dark, low);
    },
    /** An upright surface between two points. `dark` is at its foot and at its top. */
    wall(
      kind: SunkenFace["kind"],
      from: LngLat,
      to: LngLat,
      base: number,
      top: number,
      [foot, head]: [number, number],
    ) {
      face(kind, [at(from, base), at(to, base), at(to, top), at(from, top)], [foot, foot, head, head]);
    },
  };
}

type Sunken = ReturnType<typeof sunkenFaces>;

/** Sides that face east or west catch less light than those facing north or south. */
const SIDE_SHADE = 0.1;

/**
 * The pit steps down from the north, west and east. No photograph shows its
 * south side, which is drawn as a straight wall.
 */
function addPit(model: Sunken, rim: Quad) {
  const { width, length } = sizeOf(rim);
  const inset = (metres: number): Quad => {
    const east = metres / width;
    const north = metres / length;
    return {
      nw: pointIn(rim, east, north),
      ne: pointIn(rim, 1 - east, north),
      se: pointIn(rim, 1 - east, 1),
      sw: pointIn(rim, east, 1),
    };
  };
  /** The part of a level that lies between two insets, open to the south. */
  const level = (
    kind: SunkenFace["kind"],
    from: Quad,
    to: Quad,
    up: number,
    shade: number,
    low = 0,
  ) => {
    model.floor(kind, { nw: from.nw, ne: from.ne, se: to.ne, sw: to.nw }, up, shade, low);
    model.floor(kind, { nw: from.nw, ne: to.nw, se: to.sw, sw: from.sw }, up, shade, low);
    model.floor(kind, { nw: to.ne, ne: from.ne, se: from.se, sw: to.se }, up, shade, low);
  };

  for (let step = 0; step < PIT_DROPS; step++) {
    const lip = inset(step * PIT_TREAD_M);
    const edge = inset(step * PIT_TREAD_M + PIT_LIP_M);
    const top = -step * PIT_DROP_M;
    const bottom = top - PIT_DROP_M;
    const gap = bottom + PIT_DROP_M * PIT_GAP_SHARE;
    const low = (step + 1) / PIT_DROPS;
    level("wood", lip, edge, top, PIT_LIP_DARKNESS, step / PIT_DROPS);

    const sides: [LngLat, LngLat, number][] = [
      [edge.nw, edge.ne, 0],
      [edge.sw, edge.nw, SIDE_SHADE],
      [edge.ne, edge.se, SIDE_SHADE],
    ];
    for (const [from, to, turned] of sides) {
      model.wall("woodSide", from, to, gap, top, [turned, turned]);
      model.wall("gap", from, to, bottom, gap, [0, 0]);
    }

    const south: [number, number] = [SIDE_SHADE, SIDE_SHADE];
    if (step === PIT_DROPS - 1) {
      model.floor("wood", edge, bottom, 0, low);
      model.wall("woodSide", edge.sw, edge.se, bottom, 0, south);
      continue;
    }
    const next = inset((step + 1) * PIT_TREAD_M);
    const beyond = inset((step + 1) * PIT_TREAD_M + PIT_LIP_M);
    level("wood", edge, next, bottom, 0, low);
    model.wall("woodSide", edge.sw, beyond.sw, bottom, 0, south);
    model.wall("woodSide", beyond.se, edge.se, bottom, 0, south);
  }
}

/**
 * The square pillars and what fills the gaps between them. They stand along
 * the opening by the grid, and across it right behind the glass, whichever
 * side they are on.
 */
function pillarLine({ outer, opening }: Balcony) {
  const line = grown(
    opening,
    RAILING_THICKNESS_M + PILLAR_BEHIND_GLASS_M + PILLAR_SIZE_M / 2,
  );
  const { width, length } = sizeOf(line);
  const east = PILLAR_SIZE_M / 2 / width;
  const south = PILLAR_SIZE_M / 2 / length;
  const middle = ([bayEast, baySouth]: Bay): [number, number] => {
    const place = shareOf(line, onGrid(outer, bayEast, baySouth));
    return [
      bayEast % BAYS_EAST ? place.east : bayEast / BAYS_EAST,
      baySouth % BAYS_SOUTH ? place.south : baySouth / BAYS_SOUTH,
    ];
  };
  return {
    middle: (bay: Bay) => pointIn(line, ...middle(bay)),
    pillar(bay: Bay) {
      const [x, y] = middle(bay);
      return box(line, x - east, y - south, x + east, y + south);
    },
    /** From the face of one pillar to that of the next, down the middle of both. */
    between([from, to]: [Bay, Bay], thickness: number) {
      const [x0, y0] = middle(from);
      const [x1, y1] = middle(to);
      const half = thickness / 2;
      return from[1] === to[1]
        ? box(line, x0 + east, y0 - half / length, x1 - east, y1 + half / length)
        : box(line, x0 - half / width, y0 + south, x1 + half / width, y1 - south);
    },
  };
}

const pillars = (balcony: Balcony, bays: Bay[]) => bays.map(pillarLine(balcony).pillar);

/**
 * The tables and chairs: in the hall, in its corner under the balcony, and by
 * the pillars of floor 2. And what else stands on floor 2: the sofas and the
 * lockers.
 */
function furniture(
  balcony: Balcony,
  piazza: Quad,
): Record<"hall" | "corner" | "round" | "sofas" | "lockers", FurniturePart[]> {
  const { width, length } = sizeOf(piazza);
  const { middle } = pillarLine(balcony);
  const place = (east: number, south: number) => pointIn(piazza, east / width, south / length);
  const toGlass = PILLAR_SIZE_M / 2 + PILLAR_BEHIND_GLASS_M;
  const pillarAt = (bay: Bay): [number, number] => {
    const { east, south } = shareOf(piazza, middle(bay));
    return [east * width, south * length];
  };
  return {
    hall: hallTables(place),
    corner: cornerTables(place),
    round: roundTables(place, BACK_ROW.map(pillarAt), toGlass),
    sofas: sofas(place, pillarAt(SOFA_GAP[0]), pillarAt(SOFA_GAP[1]), toGlass),
    lockers: [
      ...LOCKER_PILLARS.flatMap(({ bay, out, hallwayM }) => {
        const [east, south] = pillarAt(bay);
        const at = (metres: number): [number, number] => [
          east + out[0] * metres,
          south + out[1] * metres,
        ];
        return lockerGroup(
          place,
          at(PILLAR_SIZE_M / 2),
          at(LOCKERS_SHARE * hallwayM - toGlass),
        );
      }),
      ...datanurkkaLockers(place),
    ],
  };
}

/** The white columns along the deck's west and east edges. */
function piazzaColumns(quad: Quad | null): Block[] {
  if (!quad) return [];
  const { width, length } = sizeOf(quad);
  if (length <= BAY_M) return [];
  return [0, 1].flatMap((east) =>
    [0, BAY_M / length].map(
      (south): Block => ({
        kind: "column",
        ring: Array.from({ length: 13 }, (_, i) => {
          const angle = ((i % 12) * Math.PI) / 6;
          return pointIn(
            quad,
            east + (Math.cos(angle) * COLUMN_RADIUS_M) / width,
            south + (Math.sin(angle) * COLUMN_RADIUS_M) / length,
          );
        }),
        base: 0,
        top: STOREY_M,
      }),
    ),
  );
}

/** Every level of a staircase from the foot up: where it lies, and how high. */
function stairLevels(): { from: number; to: number; rise: number }[] {
  const flight = (start: number, end: number, below: number) =>
    Array.from({ length: TREADS_PER_FLIGHT }, (_, i) => ({
      from: start + ((end - start) * i) / TREADS_PER_FLIGHT,
      to: start + ((end - start) * (i + 1)) / TREADS_PER_FLIGHT,
      rise: (below + i + 1) / STAIR_STEPS,
    }));
  return [
    ...flight(0, FIRST_FLIGHT_END, 0),
    { from: FIRST_FLIGHT_END, to: LANDING_END, rise: 0.5 },
    ...flight(LANDING_END, SECOND_FLIGHT_END, TREADS_PER_FLIGHT + 1),
    { from: SECOND_FLIGHT_END, to: 1, rise: 1 },
  ];
}

function staircase({ quad, exit }: Stairs): Block[] {
  const { width, length } = sizeOf(quad);
  const end = 1 - (SIDE_SHARE * width) / length;
  return stairLevels().flatMap(({ from, to, rise }): Block[] => {
    const step = rise * STOREY_M;
    const base = Math.max(0, step - STAIRS_BELOW_STEP_M);
    const side = { kind: "side" as const, base, top: step + STAIRS_ABOVE_STEP_M };
    const front = from + NOSING_SHARE;
    const inner = 1 - SIDE_SHARE;
    return [
      { kind: "nosing", ring: box(quad, SIDE_SHARE, from, inner, front), base, top: step },
      { kind: "tread", ring: box(quad, SIDE_SHARE, front, inner, to), base, top: step },
      ...(["west", "east"] as const).map((edge): Block => {
        const ring =
          edge === "west" ? box(quad, 0, from, SIDE_SHARE, to) : box(quad, inner, from, 1, to);
        // You leave the top sideways, through the gap in the glass.
        return rise === 1 && edge === exit ? { kind: "tread", ring, base, top: step } : { ...side, ring };
      }),
      ...(rise === 1 ? [{ ...side, ring: box(quad, 0, end, 1, 1) }] : []),
    ];
  });
}

/**
 * The opening the railings stand round. Turned a little anticlockwise as the
 * building is, its corners are the points furthest west, north, east and
 * south.
 */
function openingQuad(railings: unknown[]): Quad | null {
  const points = railings.flatMap(cornersOf);
  if (points.length < 4) return null;
  const furthest = (score: (point: LngLat) => number) =>
    points.reduce((best, point) => (score(point) > score(best) ? point : best));
  return {
    nw: furthest(([lng]) => -lng),
    ne: furthest(([, lat]) => lat),
    se: furthest(([lng]) => lng),
    sw: furthest(([, lat]) => -lat),
  };
}

/** Where two lines of the grid cross, counted in bays from the north-west corner. */
function onGrid(outer: Quad, bayEast: number, baySouth: number): LngLat {
  const { width, length } = sizeOf(outer);
  return pointIn(
    outer,
    1 + (GRID_EAST_OF_RAIL_M - (BAYS_EAST - bayEast) * BAY_M) / width,
    (baySouth * BAY_M - GRID_NORTH_OF_RAIL_M) / length,
  );
}

/**
 * Piazza in its place: two bays wide with the middle pillars at its centre,
 * from the first line south of the opening's north side to the balcony's
 * edge. The photographs put it there to within some 15 cm, by the pillars
 * seen behind it. The editor's outline is two metres too far west, three too
 * far south, and goes on under the hallway of floor 2.
 */
function onPillars({ outer, opening }: Balcony): Quad {
  const nw = onGrid(outer, 1, 1);
  const ne = onGrid(outer, 3, 1);
  const from = shareOf(opening, nw).east;
  const to = shareOf(opening, ne).east;
  return { nw, ne, se: pointIn(opening, to, 1), sw: pointIn(opening, from, 1) };
}

/** The edge of floor 2 round the opening. */
type Balcony = {
  /** The railing as it is in the editor. */
  outer: Quad;
  opening: Quad;
  glass: LngLat[][];
  handrail: LngLat[][];
};

/**
 * The opening with its west and east sides brought in to the staircases, and
 * the railing round it. In the editor there is most of a metre of air between
 * the two; in the school you step from one through the other. The staircases
 * cannot give way instead: on floor 1 one of them stands against a wall.
 */
function balconyRound(outer: Quad, stairs: Quad[]): Balcony {
  const { width } = sizeOf(outer);
  const reach = RAILING_REACH_M / width;
  let west = 0;
  let east = 1;
  const gaps: { west?: [number, number]; east?: [number, number] } = {};
  for (const quad of stairs) {
    const { nw, ne, sw, se } = quad;
    const westSide = (shareOf(outer, nw).east + shareOf(outer, sw).east) / 2;
    const eastSide = (shareOf(outer, ne).east + shareOf(outer, se).east) / 2;
    const top = shareOf(outer, pointIn(quad, 0.5, SECOND_FLIGHT_END)).south;
    const gap: [number, number] = [top, shareOf(outer, pointIn(quad, 0.5, 1)).south];
    if (Math.abs(westSide) < reach) {
      west = westSide;
      gaps.west = gap;
    } else if (Math.abs(1 - eastSide) < reach) {
      east = eastSide;
      gaps.east = gap;
    }
  }

  const opening: Quad = {
    nw: pointIn(outer, west, 0),
    ne: pointIn(outer, east, 0),
    se: pointIn(outer, east, 1),
    sw: pointIn(outer, west, 1),
  };
  /** A band round the opening, from one distance to another, open at the staircases. */
  const band = (from: number, to: number) => {
    const { width: across, length: along } = sizeOf(opening);
    const [x0, x1] = [from / across, to / across];
    const [y0, y1] = [from / along, to / along];
    const side = (west: number, gap?: [number, number]) =>
      (gap ? [[-y0, gap[0]], [gap[1], 1 + y0]] : [[-y0, 1 + y0]]).map(([north, south]) =>
        box(opening, west, north, west + x1 - x0, south),
      );
    return [
      box(opening, -x1, -y1, 1 + x1, -y0),
      box(opening, -x1, 1 + y0, 1 + x1, 1 + y1),
      ...side(-x1, gaps.west),
      ...side(1 + x0, gaps.east),
    ];
  };
  return {
    outer,
    opening,
    glass: band(0, RAILING_THICKNESS_M),
    // Between the glass and the pillars, so it runs on behind them unbroken.
    handrail: band(RAILING_THICKNESS_M, RAILING_THICKNESS_M + HANDRAIL_THICKNESS_M),
  };
}

type MapRoom = { title?: unknown; floor?: unknown; geometry?: { coordinates?: unknown } | null };
type MapFeature = {
  id?: unknown;
  floor?: unknown;
  geometry?: { coordinates?: unknown } | null;
};

function outlineOf(item: MapRoom | MapFeature): unknown {
  const coordinates = item.geometry?.coordinates;
  return Array.isArray(coordinates) ? coordinates[0] : undefined;
}

/**
 * What there is of Piazza to draw on one floor: the hall itself on its own
 * floor, and on the floor above, the opening with the hall at the bottom of
 * it. `null` on any other floor, or when the map has no Piazza it recognises.
 */
export function piazzaModel(
  floor: number,
  rooms: MapRoom[],
  features: MapFeature[],
): PiazzaModel | null {
  const hall = rooms.find((room) => isPiazza(room.title) && typeof room.floor === "number");
  const hallFloor = hall?.floor;
  const drawn = hall ? toQuad(outlineOf(hall)) : null;
  if (!drawn || typeof hallFloor !== "number") return null;

  const outer = openingQuad(
    features
      .filter((feature) => feature.floor === hallFloor + 1 && isPiazzaRailing(feature.id))
      .map(outlineOf),
  );
  const stairsOn = (level: number) =>
    features
      .filter((feature) => feature.floor === level && isWoodenStairs(feature.id))
      .map((feature) => toQuad(outlineOf(feature)))
      .filter((quad): quad is Quad => quad !== null);
  // From floor 2's staircases on either floor, so that the pillars line up.
  const balcony = outer ? balconyRound(outer, stairsOn(hallFloor + 1)) : null;
  const piazza = balcony ? onPillars(balcony) : drawn;
  const middle = pointIn(piazza, 0.5, 0.5);
  const stairs = stairsOn(floor).map((quad): Stairs => {
    const isWest = shareOf(quad, middle).east > 0.5;
    return { quad, exit: isWest ? "west" : "east" };
  });
  const blocks = [...stairs.flatMap(staircase), ...piazzaColumns(piazza)];
  const raised = (kind: RaisedKind, ring: LngLat[], base: number, height: number) =>
    shape({ kind, base, height }, ring);
  /** In two colours, as the wooden deck and the floor beside it are. */
  const tableShadows = (tables: FurniturePart[]) =>
    tables
      .filter(({ part }) => part === "top")
      .map(({ ring }) => {
        const { east, south } = shareOf(piazza, ring[0]);
        const isOnDeck = east > 0 && east < 1 && south > 0 && south < 1;
        return raised(isOnDeck ? "deckShadow" : "tableShadow", ring, 0, SHADOW_M);
      });

  if (floor === hallFloor) {
    const pit = pitQuad(piazza);
    if (!pit) return null;
    const anchor = pointIn(pit, 0.5, 0.5);
    const model = sunkenFaces(anchor);
    addPit(model, pit);
    const line = balcony && pillarLine(balcony);
    const pieces = balcony && furniture(balcony, piazza);
    const tables = pieces ? [...pieces.hall, ...pieces.corner] : [];
    return {
      fromAbove: false,
      hole: closed(pit),
      deck: closed(piazza),
      anchor,
      sunken: model.faces,
      flat: [shape({ kind: "wood" as const }, closed(piazza), closed(pit).reverse())],
      raised: [
        ...blocks.map(({ kind, ring, base, top }) => raised(kind, ring, base, top)),
        ...(balcony ? pillars(balcony, PILLARS_1) : []).map((ring) =>
          raised("column", ring, 0, COLUMN_HEIGHT_M),
        ),
        ...(line
          ? [
              raised("wall", line.between(STAIR_WALL, STAIR_WALL_THICKNESS_M), 0, STAIR_WALL_HEIGHT_M),
              ...GLASS_BEHIND.map((gap) =>
                raised("railing", line.between(gap, RAILING_THICKNESS_M), 0, RAILING_HEIGHT_M),
              ),
            ]
          : []),
        ...stairs.map(({ quad }) => raised("stairShadow", closed(quad), 0, SHADOW_M)),
        ...tables.map(({ kind, ring, base, top }) => raised(kind, ring, base, top)),
        ...tableShadows(tables),
      ],
    };
  }

  if (floor !== hallFloor + 1 || !balcony) return null;
  const { round, sofas: sofaParts, lockers } = furniture(balcony, piazza);
  return {
    fromAbove: true,
    hole: closed(balcony.opening),
    deck: closed(piazza),
    under: closed(grown(balcony.opening, HALL_REACH_M)),
    anchor: pointIn(balcony.opening, 0.5, 0.5),
    sunken: [],
    flat: [],
    raised: [
      // The columns go on up to the ceiling. The staircases are floor 1's.
      ...piazzaColumns(piazza).map(({ kind, ring }) => raised(kind, ring, 0, COLUMN_HEIGHT_M)),
      ...pillars(balcony, PILLARS_2).map((ring) => raised("column", ring, 0, COLUMN_HEIGHT_M)),
      ...balcony.glass.map((ring) => raised("railing", ring, 0, RAILING_HEIGHT_M)),
      ...balcony.handrail.map((ring) =>
        raised("handrail", ring, HANDRAIL_BASE_M, HANDRAIL_TOP_M),
      ),
      ...[...round, ...sofaParts, ...lockers].map(({ kind, ring, base, top }) =>
        raised(kind, ring, base, top),
      ),
      ...tableShadows(round),
    ],
  };
}

/** Every floor that has some of Piazza to draw. */
export function piazzaModels(
  rooms: MapRoom[],
  features: MapFeature[],
): Partial<Record<number, PiazzaModel>> {
  const floors = rooms.flatMap(({ title, floor }) =>
    isPiazza(title) && typeof floor === "number" ? [floor, floor + 1] : [],
  );
  return Object.fromEntries(
    floors.flatMap((floor) => {
      const model = piazzaModel(floor, rooms, features);
      return model ? [[floor, model]] : [];
    }),
  );
}
