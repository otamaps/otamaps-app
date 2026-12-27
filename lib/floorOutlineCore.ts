/**
 * The outside of the school, floor by floor, so that the map can lay a floor
 * under the corridors that nobody has drawn as rooms.
 *
 * Traced on 2026-12-24 from the walls and rooms in the map data: the area
 * they close in, squared to the building. The basemap has the building too,
 * but as one shape for every floor, joined to its neighbours: colouring that
 * put floor 2's carpet over half the campus.
 */

import type { LngLat } from "./mapShapeCore";

const OUTLINES: Partial<Record<number, LngLat[]>> = {
  // Square to the sports hall and to a centimetre, as the app squares the rooms
  // and walls here (`withHallInPlace`) and a leaning edge shows beside them.
  0: [
    [24.8179186, 60.1842556],
    [24.8179289, 60.1842252],
    [24.8184622, 60.1842698],
    [24.8185589, 60.1839838],
    [24.8181696, 60.1839513],
    [24.8181543, 60.1839964],
    // Past the sports hall, and round the bike storage (`addedRoomsCore.ts`).
    [24.8171094, 60.1839090],
    [24.8170214, 60.1841690],
    [24.8174080, 60.1842014],
    [24.8174042, 60.1842126],
  ],
  1: [
    [24.8181996, 60.1842802],
    [24.818214, 60.184235],
    [24.818261, 60.184239],
    [24.818273, 60.184202],
    [24.818598, 60.184228],
    [24.818575, 60.184297],
    [24.818807, 60.184316],
    [24.818870, 60.184125],
    [24.818955, 60.184131],
    [24.818958, 60.184123],
    [24.819044, 60.184130],
    [24.819054, 60.184098],
    [24.819175, 60.184107],
    [24.819165, 60.184139],
    [24.819432, 60.184161],
    [24.819411, 60.184225],
    [24.819675, 60.184246],
    [24.819818, 60.183812],
    // Ruokalinjasto, squared like its walls (`straightRoomsCore.ts`).
    [24.8197429, 60.1838068],
    [24.8197583, 60.1837578],
    [24.8194371, 60.1837317],
    [24.8194177, 60.1837907],
    [24.819297, 60.183782],
    [24.819304, 60.183759],
    [24.818991, 60.183734],
    [24.819002, 60.183700],
    [24.818866, 60.183689],
    [24.818793, 60.183911],
    [24.818579, 60.183893],
    [24.818556, 60.183964],
    [24.817016, 60.183839],
    [24.816984, 60.183937],
    [24.817094, 60.183946],
    [24.817021, 60.184169],
    [24.817409, 60.184201],
    [24.8174054, 60.1842137],
  ],
  2: [
    [24.818807, 60.184316],
    [24.818834, 60.184233],
    [24.818895, 60.184238],
    [24.818913, 60.184183],
    [24.818931, 60.184184],
    [24.818947, 60.184134],
    [24.819446, 60.184175],
    [24.819429, 60.184226],
    [24.819675, 60.184246],
    [24.819809, 60.183839],
    [24.819948, 60.183850],
    [24.819987, 60.183731],
    [24.819096, 60.183659],
    [24.819081, 60.183705],
    [24.818781, 60.183680],
    [24.818578, 60.184297],
  ],
  3: [
    [24.818807, 60.184316],
    [24.818829, 60.184247],
    [24.818908, 60.184253],
    [24.819051, 60.183817],
    [24.819814, 60.183879],
    [24.819828, 60.183836],
    [24.819950, 60.183846],
    [24.819987, 60.183731],
    [24.819092, 60.183658],
    [24.819078, 60.183703],
    [24.818785, 60.183679],
    [24.818582, 60.184298],
  ],
  4: [
    [24.818738, 60.183790],
    [24.819811, 60.183877],
    [24.819825, 60.183836],
    [24.819946, 60.183846],
    [24.819984, 60.183731],
    [24.819092, 60.183658],
    [24.819077, 60.183704],
    [24.818774, 60.183680],
  ],
};

/**
 * The hall round the lifts and the main stairs, inside its walls. The same on
 * every floor above the first, and floored in stone where the rest of the
 * floor has carpet.
 */
const LIFT_HALL: LngLat[] = [
  [24.818749, 60.183789],
  [24.818784, 60.183683],
  [24.819084, 60.183707],
  [24.819049, 60.183814],
];
const LIFT_HALL_FLOORS = [2, 3, 4];

/**
 * The orange carpet on floor 1, where the rest of the floor is stone. It starts
 * in the corridor where the women's WC by Temekäytävä does, covers the corridors
 * in the west, and comes round the large block there to the small room next to
 * Editointi. Its edges lie under the walls.
 */
const RED_CARPET: LngLat[] = [
  [24.818168, 60.183933],
  [24.817019, 60.183839],
  [24.817000, 60.183898],
  [24.817439, 60.183934],
  [24.817375, 60.184127],
  [24.817307, 60.184121],
  [24.8172994, 60.1841439],
  [24.8182067, 60.1842198],
  [24.818214, 60.184197],
  [24.818129, 60.184190],
  [24.818191, 60.184000],
  [24.818147, 60.183996],
];
const RED_CARPET_FLOOR = 1;

const closed = (corners: LngLat[]): LngLat[] => [...corners, corners[0]];

/** The floor's outline as a closed ring, or `null` for a floor that has none. */
export function floorOutline(floor: number): LngLat[] | null {
  const corners = OUTLINES[floor];
  return corners ? closed(corners) : null;
}

/** The stone floor round the lifts as a closed ring, or `null` where the floor beside it is stone too. */
export function liftHall(floor: number): LngLat[] | null {
  return LIFT_HALL_FLOORS.includes(floor) ? closed(LIFT_HALL) : null;
}

/** The orange carpet as a closed ring, or `null` on a floor that has none. */
export function orangeCarpet(floor: number): LngLat[] | null {
  return floor === RED_CARPET_FLOOR ? closed(RED_CARPET) : null;
}

/** Whether a place on a floor is on its orange carpet. */
export function isOnOrangeCarpet(floor: number, [x, y]: LngLat): boolean {
  const ring = orangeCarpet(floor);
  if (!ring) return false;
  // How many edges lie east of the place: an odd number means it is inside.
  return ring.slice(1).reduce((isInside, [x2, y2], i) => {
    const [x1, y1] = ring[i];
    const crosses = y1 > y !== y2 > y && x < x1 + ((x2 - x1) * (y - y1)) / (y2 - y1);
    return crosses ? !isInside : isInside;
  }, false);
}

/** Twice the area, positive when the ring runs anticlockwise. */
function turn(ring: LngLat[]): number {
  return ring.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = ring[(i + 1) % ring.length];
    return sum + x * nextY - nextX * y;
  }, 0);
}

/**
 * A polygon's rings, with holes cut in it. A hole has to run the other way
 * round, or the map fills it in.
 */
export function withHoles(outline: LngLat[], holes: LngLat[][] = []): LngLat[][] {
  const turned = holes.map((hole) =>
    turn(outline) > 0 === turn(hole) > 0 ? [...hole].reverse() : hole,
  );
  return [outline, ...turned];
}
