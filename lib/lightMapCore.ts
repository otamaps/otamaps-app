/**
 * The lighter map, for slow phones: the same rooms, walls and large furniture,
 * without what is small and there is a lot of. On floor 1 the chairs, the
 * seats in Otasali and the round ends of the walls were most of what is drawn.
 *
 * Pure: compiled alone for `yarn test:light-map`, so it imports no more than a type.
 */

import type { LngLat } from "./mapShapeCore";

export type MapSettings = {
  /** Whether changing floor, opening a room and going to a place are animated. */
  isAnimated: boolean;
  isLight: boolean;
};
export const DEFAULT_MAP_SETTINGS: MapSettings = { isAnimated: true, isLight: false };

/** What is saved on the phone, or the defaults for whatever is missing from it or damaged. */
export function parseMapSettings(raw: string | null): MapSettings {
  let saved: Partial<Record<keyof MapSettings, unknown>> | null = null;
  try {
    saved = raw ? JSON.parse(raw) : null;
  } catch {
    // As if nothing was saved.
  }
  const read = (name: keyof MapSettings) => {
    const value = saved?.[name];
    return typeof value === "boolean" ? value : DEFAULT_MAP_SETTINGS[name];
  };
  return { isAnimated: read("isAnimated"), isLight: read("isLight") };
}

/** By the kinds of `piazzaFurnitureCore`, `theatreCore`, `libraryCore`, `entranceCore`, `stairsDownCore` and `floorFurnitureCore`. */
const SMALL_KINDS = new Set([
  "chairWhite",
  "chairRed",
  "chairOrange",
  "chairYellow",
  "chairGrey",
  "lockerEdge",
  "redLockerEdge",
  "seatBack",
  "doorHandle",
  "doorName",
  "libraryDoorHandle",
  "coatHook",
  "bookLight",
  "bookGrey",
  "bookRed",
  "bookPlum",
  "bookOrange",
  "bookYellow",
]);

const isDrawn = (kind: string) => !SMALL_KINDS.has(kind);

/** The pieces that the lighter map draws. */
export function lightParts<T extends { kind: string }>(parts: T[]): T[] {
  return parts.filter(({ kind }) => isDrawn(kind));
}

/** The same for shapes. */
export function lightShapes<T extends { properties: { kind: string } }>(shapes: T[]): T[] {
  return shapes.filter(({ properties }) => isDrawn(properties.kind));
}

/** How far a wall's outline may move: less than a pixel until you are as close as the map goes. */
const WALL_SLACK_M = 0.03;
const METRES_PER_DEGREE = 111_320;

/**
 * A wall's outline without the corners that do not show. The editor draws each
 * end of a wall as half a circle of sixteen corners, 10 cm in radius, so that a
 * straight wall is 96 triangles and not 16.
 */
export function fewerCorners(ring: LngLat[]): LngLat[] {
  const last = ring.length - 1;
  if (last < 6) return ring;
  const perLng = METRES_PER_DEGREE * Math.cos((ring[0][1] * Math.PI) / 180);
  const points = ring.map(([lng, lat]) => [
    (lng - ring[0][0]) * perLng,
    (lat - ring[0][1]) * METRES_PER_DEGREE,
  ]);
  const distance = (i: number, from: number, to: number) => {
    const [x, y] = [points[i][0] - points[from][0], points[i][1] - points[from][1]];
    const [u, v] = [points[to][0] - points[from][0], points[to][1] - points[from][1]];
    const length = Math.hypot(u, v);
    // A piece that comes back to where it started has no line to be off.
    return length < 1e-6 ? Math.hypot(x, y) : Math.abs(x * v - y * u) / length;
  };
  const kept = new Set([0, last]);
  const keepBetween = (from: number, to: number) => {
    let furthest = from;
    let most = WALL_SLACK_M;
    for (let i = from + 1; i < to; i++) {
      const off = distance(i, from, to);
      if (off > most) [furthest, most] = [i, off];
    }
    if (furthest === from) return;
    kept.add(furthest);
    keepBetween(from, furthest);
    keepBetween(furthest, to);
  };
  // In two halves, from the corner that is furthest from the first.
  let middle = 0;
  for (let i = 1; i < last; i++) {
    if (Math.hypot(...points[i]) > Math.hypot(...points[middle])) middle = i;
  }
  if (!middle) return ring;
  kept.add(middle);
  keepBetween(0, middle);
  keepBetween(middle, last);
  const fewer = ring.filter((_, i) => kept.has(i));
  // Too thin to be anything but a line.
  return fewer.length < 4 ? ring : fewer;
}
