/**
 * Studio on floor 1: black inside, with a green screen that hangs in front of
 * the wall towards the staircase down. Farrukh described both. How wide the
 * screen is, and how far it hangs from the wall, are guesses.
 */

import { type LngLat, ringCentre } from "./mapShapeCore";
import { toMetres } from "./piazzaCore";
import type { TheatreWall } from "./theatreCore";
import { cut, cutter, type Place, without } from "./wallCutCore";

type MapRoom = { title?: unknown; floor?: unknown; geometry?: unknown };

export type StudioKind = "greenScreen" | "screenBar";

export type StudioShape = {
  type: "Feature";
  geometry: { type: "Polygon"; coordinates: LngLat[][] };
  properties: { kind: StudioKind; base: number; height: number };
};

const SCREEN_WIDTH_M = 5;
const SCREEN_M = 0.06;
/** From the middle of the wall, where the room's outline runs. */
const SCREEN_FROM_M = 0.45;
const SCREEN_UP_M = 0.06;
const SCREEN_TOP_M = 1.02;
/** What it hangs from is a little longer than the screen is wide. */
const BAR_M = 0.08;
const BAR_PAST_M = 0.2;

/** The room in metres along the wall that is nearest to `beside`, and in from it. */
function studioPlan(floor: number | null, rooms: MapRoom[], beside?: LngLat) {
  const room = rooms.find(
    (candidate) =>
      candidate.floor === floor && String(candidate.title ?? "").trim().toLowerCase() === "studio",
  );
  const ring = (room?.geometry as { coordinates?: LngLat[][] } | null | undefined)?.coordinates?.[0];
  if (ring?.length !== 5) return null;
  const corners = ring.slice(0, 4);
  const distance = (a: LngLat, b: LngLat) => Math.hypot(...toMetres(a, b));
  const middleOf = (i: number): LngLat => {
    const [from, to] = [corners[i], corners[(i + 1) % 4]];
    return [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  };
  const side = beside
    ? [0, 1, 2, 3].reduce((a, b) => (distance(beside, middleOf(b)) < distance(beside, middleOf(a)) ? b : a))
    : 0;
  const [a, b, c, d] = [0, 1, 2, 3].map((step) => corners[(side + step) % 4]);
  const [length, depth] = [distance(a, b), distance(a, d)];
  const place: Place = (along, into) => {
    const [u, v] = [along / length, into / depth];
    return [0, 1].map(
      (axis) => (a[axis] * (1 - u) + b[axis] * u) * (1 - v) + (d[axis] * (1 - u) + c[axis] * u) * v,
    ) as LngLat;
  };
  return { length, depth, place };
}

/**
 * Turns the inner half of the walls round the room black. The outer half stays
 * light, above all the one along the staircase, which is white in the photo.
 */
export function studioWalls(
  floor: number | null,
  rooms: MapRoom[],
): (wall: TheatreWall) => TheatreWall[] {
  const plan = studioPlan(floor, rooms);
  if (!plan) return (wall) => [wall];
  const room = cutter(plan.place, [0, plan.length], [0, plan.depth]);
  return (wall) => {
    const inside = wall.black ? [] : cut(wall.rings, [room.inside]);
    if (!inside.length) return [wall];
    return [
      ...without([wall.rings], room).map((rings) => ({ rings, black: false })),
      ...inside.map((rings) => ({ rings, black: true })),
    ];
  };
}

/** The green screen, along the wall nearest to the staircase whose `hole` is given. */
export function studioShapes(
  floor: number | null,
  rooms: MapRoom[],
  hole: LngLat[] | undefined,
): StudioShape[] {
  const beside = ringCentre(hole);
  const plan = beside && studioPlan(floor, rooms, beside);
  if (!plan || plan.length < SCREEN_WIDTH_M + 1) return [];
  const { place, length } = plan;
  const hang = (kind: StudioKind, width: number, thickness: number, base: number, height: number) => {
    const [x0, x1] = [(length - width) / 2, (length + width) / 2];
    const [y0, y1] = [SCREEN_FROM_M - thickness / 2, SCREEN_FROM_M + thickness / 2];
    const ring = [place(x0, y0), place(x1, y0), place(x1, y1), place(x0, y1)];
    return {
      type: "Feature" as const,
      geometry: { type: "Polygon" as const, coordinates: [[...ring, ring[0]]] },
      properties: { kind, base, height },
    };
  };
  return [
    hang("greenScreen", SCREEN_WIDTH_M, SCREEN_M, SCREEN_UP_M, SCREEN_TOP_M),
    hang("screenBar", SCREEN_WIDTH_M + 2 * BAR_PAST_M, BAR_M, SCREEN_TOP_M, SCREEN_TOP_M + BAR_M),
  ];
}
